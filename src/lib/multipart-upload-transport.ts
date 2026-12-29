import type {
  IngestTransferStats,
  IngestUploadProgressResponse,
  IngestUploadUrlsResponse,
} from '@/api/ingestion'

/** 单次向后端换取预签名分片地址的上限（对接文档 5.2：最多 50 个） */
export const MAX_UPLOAD_URL_BATCH = 50

/** 上传阶段状态 */
export type MultipartUploadPhase =
  | 'idle'
  | 'uploading'
  | 'paused'
  | 'completing'
  | 'verifying'
  | 'error'
  | 'complete_failed'
  | 'fatal_failed'

/** 分片上传实时快照（推送给 Zustand store 与 UI） */
export interface MultipartUploadSnapshot {
  phase: MultipartUploadPhase
  /** 百分比 0..100（verifying 时为 100） */
  percent: number
  /** 已成功完成且去重的累计字节数（与上报后端口径一致） */
  confirmedBytes: number
  /** 实时已传输字节数（已完成分片 + 传输中分片字节，用于平滑 UI 进度条） */
  loadedBytes: number
  /** 文件总字节数 */
  totalBytes: number
  /** 已完成分片数 */
  completedPartsCount: number
  /** 总分片数 */
  partCount: number
  /** 客户端滑动窗口实时速率（字节/秒） */
  speedBytesPerSec: number | null
  /** 预计剩余时间（秒） */
  remainingSeconds: number | null
  /** 服务端最近返回的传输统计（可能为 null） */
  serverTransferStats: IngestTransferStats | null
  /** 错误码 */
  errorCode: string | null
  /** 可读错误提示 */
  errorMessage: string | null
}

/** 直传分片错误 */
export class PartPutError extends Error {
  status: number
  isNetworkError: boolean
  isAborted: boolean

  constructor(
    message: string,
    options: { status?: number; isNetworkError?: boolean; isAborted?: boolean } = {},
  ) {
    super(message)
    this.name = 'PartPutError'
    this.status = options.status ?? 0
    this.isNetworkError = options.isNetworkError ?? false
    this.isAborted = options.isAborted ?? false
  }
}

/** 单分片直传传输层参数 */
export interface PartTransportParams {
  url: string
  blob: Blob
  signal: AbortSignal
  onProgress: (loadedBytes: number) => void
}

/** 可注入的分片直传函数（默认使用 XHR PUT，单测可替换为 mock） */
export type PartTransport = (params: PartTransportParams) => Promise<void>

/** 分片上传控制器配置 */
export interface MultipartUploadOptions {
  file: File
  taskId: number
  fileId: number
  partSizeBytes: number
  partCount: number
  firstPartUrl?: string | null
  firstPartUrlExpiresAt?: string | null
  /** 并发上传分片数，默认 3 */
  concurrency?: number
  /** 单分片失败最大重试次数，默认 3 */
  maxPartRetries?: number
  /** 退避基准延迟（毫秒），默认 1000（测试可传 0） */
  retryBaseDelayMs?: number
  /** 后端进度上报节流间隔（毫秒），默认 1500 */
  progressReportIntervalMs?: number
  /** 批量获取分片预签名 URL */
  fetchPartUrls: (partNumbers: number[]) => Promise<IngestUploadUrlsResponse>
  /** 上报已确认累计字节进度 */
  reportProgress: (uploadedBytes: number) => Promise<IngestUploadProgressResponse>
  /** 全部完成后调用完成上传接口 */
  completeUpload: () => Promise<IngestUploadProgressResponse>
  /** 直传传输实现（默认 XHR PUT） */
  transport?: PartTransport
  /** 快照变更回调 */
  onSnapshot?: (snapshot: MultipartUploadSnapshot) => void
}

/**
 * 基于 XMLHttpRequest 的对象存储分片直传实现：
 * - 直接 PUT 到预签名 URL，绝不附带平台 Authorization 头
 * - 实时监听 upload.onprogress 提供平滑进度
 * - 支持 AbortSignal 及时中止
 * @param params - 分片 URL、Blob、中止信号与进度回调
 */
export const xhrPartTransport: PartTransport = ({ url, blob, signal, onProgress }) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new PartPutError('上传已暂停', { isAborted: true }))
      return
    }

    const xhr = new XMLHttpRequest()
    let settled = false

    const cleanup = () => {
      signal.removeEventListener('abort', handleAbort)
    }

    const finishReject = (err: PartPutError) => {
      if (settled) return
      settled = true
      cleanup()
      reject(err)
    }

    const handleAbort = () => {
      xhr.abort()
      finishReject(new PartPutError('上传已暂停', { isAborted: true }))
    }

    signal.addEventListener('abort', handleAbort, { once: true })

    xhr.open('PUT', url, true)
    xhr.withCredentials = false
    xhr.setRequestHeader('Content-Type', 'application/octet-stream')

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.min(event.loaded, blob.size))
      }
    }

    xhr.onload = () => {
      if (settled) return
      settled = true
      cleanup()
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(blob.size)
        resolve()
      } else {
        reject(
          new PartPutError(`对象存储返回异常状态码（${xhr.status}）`, {
            status: xhr.status,
          }),
        )
      }
    }

    xhr.onerror = () => {
      finishReject(
        new PartPutError('分片直传网络异常，请检查网络连接或对象存储跨域配置', {
          status: 0,
          isNetworkError: true,
        }),
      )
    }

    xhr.ontimeout = () => {
      finishReject(new PartPutError('分片直传超时', { status: 0, isNetworkError: true }))
    }

    xhr.onabort = () => {
      finishReject(new PartPutError('上传已暂停', { isAborted: true }))
    }

    xhr.send(blob)
  })

/**
 * 解析 ISO 时间戳为毫秒数；解析失败时兜底为当前时间 + 1 小时
 * @param iso - ISO 时间字符串
 * @returns 毫秒时间戳
 */
export const parseExpiresAtMs = (iso?: string | null): number => {
  if (!iso) return Date.now() + 3_600_000
  const parsed = Date.parse(iso)
  return Number.isNaN(parsed) ? Date.now() + 3_600_000 : parsed
}

/**
 * 支持 AbortSignal 的延时函数
 * @param ms - 等待毫秒数
 * @param signal - 中止信号
 */
export const abortableSleep = (ms: number, signal: AbortSignal): Promise<void> => {
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new PartPutError('上传已暂停', { isAborted: true }))
      return
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(new PartPutError('上传已暂停', { isAborted: true }))
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

/**
 * 判断对象存储 PUT 错误是否可退避重试（网络错误 / 429 / 5xx）
 * @param err - 捕获到的错误
 * @returns 是否允许重试
 */
export const isRetryablePutError = (err: PartPutError): boolean =>
  !err.isAborted &&
  (err.isNetworkError || err.status === 0 || err.status === 429 || err.status >= 500)

/**
 * 从 409 `ingest_upload_incomplete` 的 details 提取缺失分片编号列表
 * @param details - 后端返回的 details
 * @param partCount - 总分片数
 * @returns 需要补传的分片编号列表
 */
export const extractMissingParts = (details: unknown, partCount: number): number[] => {
  if (typeof details === 'object' && details !== null) {
    const record = details as Record<string, unknown>
    if (Array.isArray(record.missing_parts)) {
      const parsed = record.missing_parts.filter(
        (n): n is number =>
          typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= partCount,
      )
      if (parsed.length > 0) return Array.from(new Set(parsed)).sort((a, b) => a - b)
    }
    if (Array.isArray(record.received_parts)) {
      const received = new Set(
        record.received_parts.filter(
          (n): n is number => typeof n === 'number' && Number.isInteger(n),
        ),
      )
      const missing: number[] = []
      for (let i = 1; i <= partCount; i += 1) {
        if (!received.has(i)) missing.push(i)
      }
      if (missing.length > 0) return missing
    }
  }
  return Array.from({ length: partCount }, (_, idx) => idx + 1)
}

/** 滑动窗口实时速率与预计剩余时间追踪器 */
export class UploadSpeedTracker {
  private readonly windowMs: number
  private samples: { timeMs: number; bytes: number }[] = []
  public speedBytesPerSec: number | null = null
  public remainingSeconds: number | null = null

  constructor(windowMs = 4_000) {
    this.windowMs = windowMs
  }

  /** 清空历史采样（暂停/重新开始时调用） */
  public reset(): void {
    this.samples = []
    this.speedBytesPerSec = null
    this.remainingSeconds = null
  }

  /**
   * 写入最新已传输字节采样并重算速率与剩余时间
   * @param loadedBytes - 当前累计已传输字节
   * @param totalBytes - 文件总字节数
   */
  public record(loadedBytes: number, totalBytes: number): void {
    const now = Date.now()
    this.samples.push({ timeMs: now, bytes: loadedBytes })
    const cutoff = now - this.windowMs
    while (this.samples.length > 2 && this.samples[0]!.timeMs < cutoff) {
      this.samples.shift()
    }
    if (this.samples.length < 2) return
    const oldest = this.samples[0]!
    const newest = this.samples[this.samples.length - 1]!
    const dtSec = (newest.timeMs - oldest.timeMs) / 1000
    const dBytes = newest.bytes - oldest.bytes
    if (dtSec >= 0.2 && dBytes >= 0) {
      const speed = dBytes / dtSec
      this.speedBytesPerSec = speed
      const remainingBytes = Math.max(0, totalBytes - newest.bytes)
      this.remainingSeconds = speed > 0 ? Math.ceil(remainingBytes / speed) : null
    }
  }
}

/** 分片预签名 URL 缓存与批量申请池（单批 ≤ 50，自动处理临近过期与 403 强刷） */
export class PartUrlPool {
  private readonly cache = new Map<number, { url: string; expiresAtMs: number }>()
  private readonly fetchPartUrls: (partNumbers: number[]) => Promise<IngestUploadUrlsResponse>
  private readonly expiryBufferMs: number
  private pendingFetch: Promise<void> | null = null

  constructor(
    fetchPartUrls: (partNumbers: number[]) => Promise<IngestUploadUrlsResponse>,
    firstPartUrl?: string | null,
    firstPartUrlExpiresAt?: string | null,
    expiryBufferMs = 60_000,
  ) {
    this.fetchPartUrls = fetchPartUrls
    this.expiryBufferMs = expiryBufferMs
    if (firstPartUrl) {
      this.cache.set(1, {
        url: firstPartUrl,
        expiresAtMs: parseExpiresAtMs(firstPartUrlExpiresAt),
      })
    }
  }

  /** 失效指定分片缓存（403 签名过期时调用） */
  public invalidate(partNumber: number): void {
    this.cache.delete(partNumber)
  }

  /**
   * 获取指定分片的有效上传地址；缺失或即将过期时自动合并队列中的分片批量申请（≤50）
   * @param partNumber - 目标分片号
   * @param pendingQueue - 当前待传队列（用于批量预取）
   * @param forceRefresh - 是否强制单点刷新
   */
  public async getUrl(
    partNumber: number,
    pendingQueue: readonly number[],
    forceRefresh: boolean,
  ): Promise<string> {
    const now = Date.now()
    const cached = this.cache.get(partNumber)
    if (!forceRefresh && cached && cached.expiresAtMs - now > this.expiryBufferMs) {
      return cached.url
    }

    if (forceRefresh) {
      await this.requestBatch([partNumber])
      const refreshed = this.cache.get(partNumber)
      if (!refreshed) throw new Error(`未获取到第 ${partNumber} 分片的上传地址`)
      return refreshed.url
    }

    if (this.pendingFetch) {
      await this.pendingFetch
      const afterWait = this.cache.get(partNumber)
      if (afterWait && afterWait.expiresAtMs - Date.now() > this.expiryBufferMs) {
        return afterWait.url
      }
    }

    const batchSet = new Set<number>([partNumber])
    for (const candidate of pendingQueue) {
      if (batchSet.size >= MAX_UPLOAD_URL_BATCH) break
      const item = this.cache.get(candidate)
      if (!item || item.expiresAtMs - now <= this.expiryBufferMs) batchSet.add(candidate)
    }

    const fetchTask = this.requestBatch(Array.from(batchSet).sort((a, b) => a - b)).finally(() => {
      this.pendingFetch = null
    })
    this.pendingFetch = fetchTask
    await fetchTask

    const resolved = this.cache.get(partNumber)
    if (!resolved) throw new Error(`未获取到第 ${partNumber} 分片的上传地址`)
    return resolved.url
  }

  private async requestBatch(partNumbers: number[]): Promise<void> {
    const res = await this.fetchPartUrls(partNumbers)
    const expiresAtMs = parseExpiresAtMs(res.url_expires_at)
    for (const item of res.items) {
      this.cache.set(item.part_number, { url: item.upload_url, expiresAtMs })
    }
  }
}
