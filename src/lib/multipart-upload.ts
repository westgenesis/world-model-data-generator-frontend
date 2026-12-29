import type { IngestTransferStats } from '@/api/ingestion'
import { formatIngestError } from '@/features/dataset/ingestion/ingest-error'
import { parseApiError } from '@/lib/http'
import type {
  MultipartUploadOptions,
  MultipartUploadPhase,
  MultipartUploadSnapshot,
  PartTransport,
} from './multipart-upload-transport'
import {
  abortableSleep,
  extractMissingParts,
  isRetryablePutError,
  PartPutError,
  PartUrlPool,
  UploadSpeedTracker,
  xhrPartTransport,
} from './multipart-upload-transport'

export * from './multipart-upload-transport'

/** 默认分片并发数 */
const DEFAULT_CONCURRENCY = 3
/** 单分片网络/5xx 失败最大重试次数 */
const DEFAULT_MAX_PART_RETRIES = 3
/** 单分片 403 签名过期最大刷新 URL 次数 */
const MAX_URL_REFRESH_PER_PART = 2
/** 进度上报最小节流间隔（毫秒） */
const DEFAULT_PROGRESS_REPORT_INTERVAL_MS = 1_500

/**
 * 大文件分片上传控制器：
 * - 严格按服务端 `partSizeBytes` / `partCount` 切分（含 `partCount=1` 小文件）
 * - 支持并发上传、批量换取预签名 URL（≤50）、403 自动续期、退避重试、暂停/继续
 * - 严格区分“本地平滑进度”与“后端已确认去重字节进度”
 * - 全部完成后自动调用 `complete-upload` 并处理 409 缺失/大小不符/终止分支
 */
export class MultipartUploadController {
  private readonly options: MultipartUploadOptions
  private readonly concurrency: number
  private readonly maxPartRetries: number
  private readonly retryBaseDelayMs: number
  private readonly progressReportIntervalMs: number
  private readonly transport: PartTransport
  private readonly urlPool: PartUrlPool
  private readonly speedTracker = new UploadSpeedTracker()

  private phase: MultipartUploadPhase = 'idle'
  private readonly completedParts = new Map<number, number>()
  private readonly inFlightLoaded = new Map<number, number>()
  private pendingQueue: number[] = []
  private readonly inFlightParts = new Set<number>()

  private runAbortController: AbortController | null = null
  private activeRunPromise: Promise<MultipartUploadSnapshot> | null = null

  private hasReportedFirstProgress = false
  private lastReportedBytes = 0
  private lastReportTimeMs = 0
  private progressReportingDisabled = false
  private serverTransferStats: IngestTransferStats | null = null

  private errorCode: string | null = null
  private errorMessage: string | null = null
  private autoRecoveryCount = 0

  constructor(options: MultipartUploadOptions) {
    this.options = options
    this.concurrency = Math.max(1, options.concurrency ?? DEFAULT_CONCURRENCY)
    this.maxPartRetries = Math.max(0, options.maxPartRetries ?? DEFAULT_MAX_PART_RETRIES)
    this.retryBaseDelayMs = options.retryBaseDelayMs ?? 1_000
    this.progressReportIntervalMs =
      options.progressReportIntervalMs ?? DEFAULT_PROGRESS_REPORT_INTERVAL_MS
    this.transport = options.transport ?? xhrPartTransport
    this.urlPool = new PartUrlPool(
      options.fetchPartUrls,
      options.firstPartUrl,
      options.firstPartUrlExpiresAt,
    )
    this.pendingQueue = Array.from({ length: options.partCount }, (_, idx) => idx + 1)
  }

  /**
   * 获取当前分片上传快照
   * @returns 上传快照
   */
  public getSnapshot(): MultipartUploadSnapshot {
    const confirmedBytes = this.getConfirmedBytes()
    const totalBytes = this.options.file.size
    let inFlightBytes = 0
    for (const loaded of this.inFlightLoaded.values()) {
      inFlightBytes += loaded
    }
    const loadedBytes =
      this.phase === 'verifying' || this.phase === 'completing'
        ? totalBytes
        : Math.min(totalBytes, confirmedBytes + inFlightBytes)

    const percent =
      this.phase === 'verifying'
        ? 100
        : this.phase === 'completing'
          ? 99
          : totalBytes > 0
            ? Math.min(99, Math.floor((loadedBytes / totalBytes) * 100))
            : 0

    return {
      phase: this.phase,
      percent,
      confirmedBytes,
      loadedBytes,
      totalBytes,
      completedPartsCount: this.completedParts.size,
      partCount: this.options.partCount,
      speedBytesPerSec: this.phase === 'uploading' ? this.speedTracker.speedBytesPerSec : null,
      remainingSeconds: this.phase === 'uploading' ? this.speedTracker.remainingSeconds : null,
      serverTransferStats: this.serverTransferStats,
      errorCode: this.errorCode,
      errorMessage: this.errorMessage,
    }
  }

  /**
   * 启动分片上传（幂等：进行中时复用当前 Promise）
   * @returns 上传结束（完成核验、暂停或失败）时的最终快照
   */
  public start(): Promise<MultipartUploadSnapshot> {
    if (this.activeRunPromise) return this.activeRunPromise
    if (this.phase === 'verifying' || this.phase === 'fatal_failed') {
      return Promise.resolve(this.getSnapshot())
    }
    this.errorCode = null
    this.errorMessage = null
    this.speedTracker.reset()
    this.phase = 'uploading'
    this.emitSnapshot()

    const runPromise = this.executePipeline().finally(() => {
      if (this.activeRunPromise === runPromise) {
        this.activeRunPromise = null
      }
    })
    this.activeRunPromise = runPromise
    return runPromise
  }

  /**
   * 暂停当前上传：中止进行中的分片传输，保留已完成分片记录
   */
  public pause(): void {
    if (this.phase !== 'uploading') return
    this.phase = 'paused'
    this.runAbortController?.abort()
    this.requeueInFlightParts()
    this.inFlightLoaded.clear()
    this.speedTracker.reset()
    this.emitSnapshot()
  }

  /**
   * 从暂停状态继续上传剩余分片
   * @returns 上传结束时的快照
   */
  public resume(): Promise<MultipartUploadSnapshot> {
    if (this.phase !== 'paused') return Promise.resolve(this.getSnapshot())
    return this.start()
  }

  /**
   * 重试失败的上传（仅上传缺失/未完成分片，不可恢复失败不执行）
   * @returns 上传结束时的快照
   */
  public retry(): Promise<MultipartUploadSnapshot> {
    if (this.phase === 'fatal_failed' || this.phase === 'verifying') {
      return Promise.resolve(this.getSnapshot())
    }
    if (this.phase === 'complete_failed' && this.completedParts.size === this.options.partCount) {
      return this.retryComplete()
    }
    this.autoRecoveryCount = 0
    this.rebuildPendingQueue()
    return this.start()
  }

  /**
   * 在全部分片已成功但完成接口报错时，直接重试幂等的 `complete-upload`
   * @returns 完成接口执行后的快照
   */
  public retryComplete(): Promise<MultipartUploadSnapshot> {
    if (this.activeRunPromise) return this.activeRunPromise
    if (this.phase === 'fatal_failed' || this.phase === 'verifying') {
      return Promise.resolve(this.getSnapshot())
    }
    if (this.completedParts.size < this.options.partCount) {
      return this.retry()
    }
    this.errorCode = null
    this.errorMessage = null
    this.autoRecoveryCount = 0

    const runPromise = this.executeCompletePhase().finally(() => {
      if (this.activeRunPromise === runPromise) {
        this.activeRunPromise = null
      }
    })
    this.activeRunPromise = runPromise
    return runPromise
  }

  private partLength(partNumber: number): number {
    const start = (partNumber - 1) * this.options.partSizeBytes
    const end = Math.min(start + this.options.partSizeBytes, this.options.file.size)
    return Math.max(0, end - start)
  }

  private getConfirmedBytes(): number {
    let total = 0
    for (const bytes of this.completedParts.values()) {
      total += bytes
    }
    return Math.min(total, this.options.file.size)
  }

  private rebuildPendingQueue(): void {
    const pending: number[] = []
    for (let i = 1; i <= this.options.partCount; i += 1) {
      if (!this.completedParts.has(i)) pending.push(i)
    }
    this.pendingQueue = pending
  }

  private requeueInFlightParts(): void {
    if (this.inFlightParts.size === 0) return
    const merged = new Set([...this.inFlightParts, ...this.pendingQueue])
    this.inFlightParts.clear()
    this.pendingQueue = Array.from(merged)
      .filter((part) => !this.completedParts.has(part))
      .sort((a, b) => a - b)
  }

  private emitSnapshot(): void {
    this.options.onSnapshot?.(this.getSnapshot())
  }

  private async executePipeline(): Promise<MultipartUploadSnapshot> {
    this.runAbortController = new AbortController()
    const signal = this.runAbortController.signal

    try {
      await this.uploadPendingParts(signal)
      if (this.phase === 'paused' || signal.aborted) return this.getSnapshot()
      return await this.executeCompletePhase()
    } catch (error) {
      if (this.phase === 'paused' || (error instanceof PartPutError && error.isAborted)) {
        return this.getSnapshot()
      }
      this.requeueInFlightParts()
      this.inFlightLoaded.clear()
      const parsed = parseApiError(error)
      this.errorCode = parsed.code
      this.errorMessage = formatIngestError(error, '分片上传失败，请重试')
      this.phase =
        parsed.code === 'ingest_file_upload_not_active' ||
        parsed.code === 'ingest_file_upload_failed' ||
        parsed.code === 'ingest_file_size_mismatch'
          ? 'fatal_failed'
          : 'error'
      this.emitSnapshot()
      return this.getSnapshot()
    }
  }

  private async uploadPendingParts(signal: AbortSignal): Promise<void> {
    if (this.pendingQueue.length === 0) return

    let fatalError: unknown = null
    const workerCount = Math.min(this.concurrency, this.pendingQueue.length)

    const runWorker = async () => {
      while (!signal.aborted && !fatalError) {
        const partNumber = this.pendingQueue.shift()
        if (partNumber === undefined) return
        if (this.completedParts.has(partNumber)) continue

        this.inFlightParts.add(partNumber)
        try {
          await this.uploadSinglePart(partNumber, signal)
          this.inFlightParts.delete(partNumber)
          this.inFlightLoaded.delete(partNumber)
          this.completedParts.set(partNumber, this.partLength(partNumber))
          this.speedTracker.record(this.getSnapshot().loadedBytes, this.options.file.size)
          this.emitSnapshot()
          void this.maybeReportProgress(false)
        } catch (err) {
          this.inFlightParts.delete(partNumber)
          this.inFlightLoaded.delete(partNumber)
          this.pendingQueue.unshift(partNumber)
          if (signal.aborted || (err instanceof PartPutError && err.isAborted)) return
          fatalError = err
          this.runAbortController?.abort()
          return
        }
      }
    }

    await Promise.all(Array.from({ length: workerCount }, () => runWorker()))
    if (fatalError && this.phase !== 'paused') throw fatalError
  }

  private async uploadSinglePart(partNumber: number, signal: AbortSignal): Promise<void> {
    const start = (partNumber - 1) * this.options.partSizeBytes
    const end = Math.min(start + this.options.partSizeBytes, this.options.file.size)
    const blob = this.options.file.slice(start, end)

    let retryAttempt = 0
    let refreshAttempt = 0

    while (true) {
      const url = await this.urlPool.getUrl(partNumber, this.pendingQueue, false)
      try {
        await this.transport({
          url,
          blob,
          signal,
          onProgress: (loaded) => {
            this.inFlightLoaded.set(partNumber, loaded)
            this.speedTracker.record(this.getSnapshot().loadedBytes, this.options.file.size)
            this.emitSnapshot()
          },
        })
        return
      } catch (err) {
        if (signal.aborted || (err instanceof PartPutError && err.isAborted)) throw err

        if (
          err instanceof PartPutError &&
          err.status === 403 &&
          refreshAttempt < MAX_URL_REFRESH_PER_PART
        ) {
          refreshAttempt += 1
          this.urlPool.invalidate(partNumber)
          await this.urlPool.getUrl(partNumber, this.pendingQueue, true)
          continue
        }

        if (
          err instanceof PartPutError &&
          isRetryablePutError(err) &&
          retryAttempt < this.maxPartRetries
        ) {
          retryAttempt += 1
          await abortableSleep(this.retryBaseDelayMs * 2 ** (retryAttempt - 1), signal)
          continue
        }

        throw err
      }
    }
  }

  private async maybeReportProgress(force: boolean): Promise<void> {
    if (this.progressReportingDisabled) return
    const confirmedBytes = this.getConfirmedBytes()
    if (confirmedBytes <= 0 || confirmedBytes <= this.lastReportedBytes) return

    const now = Date.now()
    const shouldReport =
      force ||
      !this.hasReportedFirstProgress ||
      now - this.lastReportTimeMs >= this.progressReportIntervalMs

    if (!shouldReport) return

    this.hasReportedFirstProgress = true
    this.lastReportedBytes = confirmedBytes
    this.lastReportTimeMs = now

    try {
      const res = await this.options.reportProgress(confirmedBytes)
      this.serverTransferStats = res.transfer_stats
      this.emitSnapshot()
    } catch (error) {
      if (parseApiError(error).code === 'ingest_upload_progress_exceeds_declared') {
        this.progressReportingDisabled = true
      }
    }
  }

  private async executeCompletePhase(): Promise<MultipartUploadSnapshot> {
    await this.maybeReportProgress(true)

    this.phase = 'completing'
    this.inFlightLoaded.clear()
    this.emitSnapshot()

    try {
      const res = await this.options.completeUpload()
      this.serverTransferStats = res.transfer_stats
      this.phase = 'verifying'
      this.errorCode = null
      this.errorMessage = null
      this.emitSnapshot()
      return this.getSnapshot()
    } catch (error) {
      return this.handleCompleteError(error)
    }
  }

  private handleCompleteError(error: unknown): Promise<MultipartUploadSnapshot> {
    const parsed = parseApiError(error)
    this.errorCode = parsed.code
    this.errorMessage = formatIngestError(error, '完成上传失败，请重试')

    if (parsed.code === 'ingest_upload_incomplete') {
      const missingParts = extractMissingParts(parsed.details, this.options.partCount)
      for (const part of missingParts) this.completedParts.delete(part)
      this.pendingQueue = missingParts
      return this.tryRecoverOrFail()
    }

    if (parsed.code === 'ingest_upload_part_size_mismatch') {
      const details = parsed.details as Record<string, unknown> | null
      const badPart =
        details && typeof details.part_number === 'number' && details.part_number >= 1
          ? details.part_number
          : null
      if (badPart) {
        this.completedParts.delete(badPart)
        this.pendingQueue = [badPart]
      } else {
        this.completedParts.clear()
        this.rebuildPendingQueue()
      }
      return this.tryRecoverOrFail()
    }

    if (
      parsed.code === 'ingest_file_size_mismatch' ||
      parsed.code === 'ingest_file_upload_failed' ||
      parsed.code === 'ingest_file_upload_not_active'
    ) {
      this.phase = 'fatal_failed'
      this.emitSnapshot()
      return Promise.resolve(this.getSnapshot())
    }

    this.phase = 'complete_failed'
    this.emitSnapshot()
    return Promise.resolve(this.getSnapshot())
  }

  private tryRecoverOrFail(): Promise<MultipartUploadSnapshot> {
    if (this.autoRecoveryCount < 1) {
      this.autoRecoveryCount += 1
      this.phase = 'uploading'
      this.emitSnapshot()
      return this.executePipeline()
    }
    this.phase = 'error'
    this.emitSnapshot()
    return Promise.resolve(this.getSnapshot())
  }
}
