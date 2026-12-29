import { HTTPError } from 'ky'
import { describe, expect, it, vi } from 'vitest'
import type { IngestUploadProgressResponse, IngestUploadUrlsResponse } from '@/api/ingestion'
import type { PartTransport } from './multipart-upload'
import { MAX_UPLOAD_URL_BATCH, MultipartUploadController, PartPutError } from './multipart-upload'

/** 构造模拟的 ky HTTPError（携带解析后的 JSON 错误体） */
const createApiHttpError = (
  status: number,
  code: string,
  message: string,
  details?: unknown,
): HTTPError => {
  const response = new Response(JSON.stringify({ error: { code, message, details } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
  const request = new Request('https://example.test/api/v1/ingest-tasks')
  const err = new HTTPError(response, request, {} as never)
  ;(err as unknown as { data: unknown }).data = { error: { code, message, details } }
  return err
}

/** 构造指定大小的模拟 File 对象（无需分配巨量内存） */
const createMockFile = (size: number, name = 'scene_pack_001.zip'): File => {
  const file = new File(['x'], name, { type: 'application/zip' })
  Object.defineProperty(file, 'size', { value: size })
  vi.spyOn(file, 'slice').mockImplementation((start = 0, end = size) => {
    const length = Math.max(0, Math.min(end, size) - Math.max(0, start))
    const blob = new Blob(['a'])
    Object.defineProperty(blob, 'size', { value: length })
    return blob
  })
  return file
}

const makeProgressResponse = (
  overrides: Partial<IngestUploadProgressResponse> = {},
): IngestUploadProgressResponse => ({
  task_id: 1024,
  file_id: 2048,
  task_status: 'transferring',
  file_status: 'transferring',
  transferred_size_bytes: 0,
  declared_size_bytes: 1000,
  file_progress_percent: 50,
  task_progress_percent: 50,
  transfer_stats: null,
  ...overrides,
})

describe('MultipartUploadController', () => {
  it('小文件（part_count=1）同样走分片直传并调用完成接口进入 verifying', async () => {
    const file = createMockFile(5 * 1024 * 1024, 'small.zip')
    const uploadedUrls: string[] = []
    const fetchPartUrls = vi.fn<() => Promise<IngestUploadUrlsResponse>>()
    const reportProgress = vi.fn(async (bytes: number) =>
      makeProgressResponse({ transferred_size_bytes: bytes, declared_size_bytes: file.size }),
    )
    const completeUpload = vi.fn(async () =>
      makeProgressResponse({
        task_status: 'verifying',
        file_status: 'processing',
        transferred_size_bytes: file.size,
        declared_size_bytes: file.size,
        file_progress_percent: 100,
        task_progress_percent: 100,
      }),
    )

    const transport: PartTransport = async ({ url, blob, onProgress }) => {
      uploadedUrls.push(url)
      onProgress(blob.size)
    }

    const controller = new MultipartUploadController({
      file,
      taskId: 1024,
      fileId: 2048,
      partSizeBytes: 16 * 1024 * 1024,
      partCount: 1,
      firstPartUrl: 'https://oss.example.test/part-1?sig=abc',
      firstPartUrlExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      retryBaseDelayMs: 0,
      progressReportIntervalMs: 0,
      fetchPartUrls,
      reportProgress,
      completeUpload,
      transport,
    })

    const final = await controller.start()

    expect(uploadedUrls).toEqual(['https://oss.example.test/part-1?sig=abc'])
    expect(fetchPartUrls).not.toHaveBeenCalled()
    expect(reportProgress).toHaveBeenCalledWith(file.size)
    expect(completeUpload).toHaveBeenCalledTimes(1)
    expect(final.phase).toBe('verifying')
    expect(final.percent).toBe(100)
    expect(final.completedPartsCount).toBe(1)
  })

  it('超过 50 片的大文件每次最多请求 50 个分片地址，且上报字节严格去重且不超过声明大小', async () => {
    const partSize = 100
    const partCount = 55
    const totalSize = 5450
    const file = createMockFile(totalSize, 'huge.zip')
    const requestedBatches: number[][] = []
    const reportedBytes: number[] = []

    const fetchPartUrls = vi.fn(async (partNumbers: number[]) => {
      requestedBatches.push(partNumbers)
      return {
        file_id: 2048,
        upload_id: 'uid',
        part_size_bytes: partSize,
        url_expires_in_seconds: 3600,
        url_expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        items: partNumbers.map((n) => ({
          part_number: n,
          upload_url: `https://oss.example.test/part-${n}`,
        })),
      }
    })

    const reportProgress = vi.fn(async (bytes: number) => {
      reportedBytes.push(bytes)
      return makeProgressResponse({ transferred_size_bytes: bytes, declared_size_bytes: totalSize })
    })

    const completeUpload = vi.fn(async () =>
      makeProgressResponse({
        task_status: 'verifying',
        file_status: 'processing',
        transferred_size_bytes: totalSize,
        declared_size_bytes: totalSize,
      }),
    )

    const transport: PartTransport = async ({ blob, onProgress }) => {
      onProgress(blob.size)
    }

    const controller = new MultipartUploadController({
      file,
      taskId: 1024,
      fileId: 2048,
      partSizeBytes: partSize,
      partCount,
      firstPartUrl: 'https://oss.example.test/part-1',
      firstPartUrlExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      concurrency: 3,
      retryBaseDelayMs: 0,
      progressReportIntervalMs: 0,
      fetchPartUrls,
      reportProgress,
      completeUpload,
      transport,
    })

    const final = await controller.start()

    expect(final.phase).toBe('verifying')
    expect(final.completedPartsCount).toBe(partCount)
    expect(requestedBatches.length).toBeGreaterThanOrEqual(2)
    for (const batch of requestedBatches) {
      expect(batch.length).toBeLessThanOrEqual(MAX_UPLOAD_URL_BATCH)
    }
    for (const bytes of reportedBytes) {
      expect(bytes).toBeLessThanOrEqual(totalSize)
    }
    expect(reportedBytes.at(-1)).toBe(totalSize)
  })

  it('分片直传遇到 403 签名过期时自动刷新该分片 URL，遇到 5xx 时退避重试，且进度上报失败不阻塞上传', async () => {
    const file = createMockFile(300)
    let part1Attempts = 0
    let part2Attempts = 0

    const fetchPartUrls = vi.fn(async (partNumbers: number[]) => ({
      file_id: 2048,
      upload_id: 'uid',
      part_size_bytes: 150,
      url_expires_in_seconds: 3600,
      url_expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      items: partNumbers.map((n) => ({
        part_number: n,
        upload_url: `https://oss.example.test/refreshed-part-${n}`,
      })),
    }))

    const reportProgress = vi.fn(async () => {
      throw new Error('网络抖动')
    })

    const completeUpload = vi.fn(async () =>
      makeProgressResponse({ task_status: 'verifying', file_status: 'processing' }),
    )

    const transport: PartTransport = async ({ url, blob, onProgress }) => {
      if (url.includes('part-1')) {
        part1Attempts += 1
        if (part1Attempts === 1) {
          throw new PartPutError('Signature expired', { status: 403 })
        }
      }
      if (url.includes('part-2')) {
        part2Attempts += 1
        if (part2Attempts === 1) {
          throw new PartPutError('Temporary error', { status: 503 })
        }
      }
      onProgress(blob.size)
    }

    const controller = new MultipartUploadController({
      file,
      taskId: 1024,
      fileId: 2048,
      partSizeBytes: 150,
      partCount: 2,
      firstPartUrl: 'https://oss.example.test/old-part-1',
      firstPartUrlExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      concurrency: 1,
      retryBaseDelayMs: 0,
      progressReportIntervalMs: 0,
      fetchPartUrls,
      reportProgress,
      completeUpload,
      transport,
    })

    const final = await controller.start()

    expect(part1Attempts).toBe(2)
    expect(part2Attempts).toBe(2)
    expect(fetchPartUrls).toHaveBeenCalledWith([1])
    expect(final.phase).toBe('verifying')
  })

  it('暂停后继续上传不会重复上传已完成的分片', async () => {
    const file = createMockFile(300)
    const uploadedParts: number[] = []
    let releasePart2: (() => void) | null = null

    const fetchPartUrls = vi.fn(async (partNumbers: number[]) => ({
      file_id: 2048,
      upload_id: 'uid',
      part_size_bytes: 100,
      url_expires_in_seconds: 3600,
      url_expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      items: partNumbers.map((n) => ({
        part_number: n,
        upload_url: `https://oss.example.test/part-${n}`,
      })),
    }))

    const transport: PartTransport = ({ url, blob, signal, onProgress }) =>
      new Promise((resolve, reject) => {
        const partNo = Number(url.split('part-')[1])
        if (partNo === 2 && !releasePart2) {
          signal.addEventListener('abort', () => {
            reject(new PartPutError('aborted', { isAborted: true }))
          })
          releasePart2 = () => resolve()
          return
        }
        uploadedParts.push(partNo)
        onProgress(blob.size)
        resolve()
      })

    const controller = new MultipartUploadController({
      file,
      taskId: 1024,
      fileId: 2048,
      partSizeBytes: 100,
      partCount: 3,
      firstPartUrl: 'https://oss.example.test/part-1',
      firstPartUrlExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      concurrency: 1,
      retryBaseDelayMs: 0,
      fetchPartUrls,
      reportProgress: vi.fn(async () => makeProgressResponse()),
      completeUpload: vi.fn(async () =>
        makeProgressResponse({ task_status: 'verifying', file_status: 'processing' }),
      ),
      transport,
    })

    const firstRun = controller.start()
    await vi.waitFor(() => {
      expect(uploadedParts).toEqual([1])
      expect(releasePart2).not.toBeNull()
    })

    controller.pause()
    const pausedSnapshot = await firstRun
    expect(pausedSnapshot.phase).toBe('paused')
    expect(pausedSnapshot.completedPartsCount).toBe(1)

    const resumed = await controller.resume()
    expect(resumed.phase).toBe('verifying')
    expect(uploadedParts).toEqual([1, 2, 3])
  })

  it('完成接口返回 409 ingest_upload_incomplete 时自动补传缺失分片并再次完成', async () => {
    const file = createMockFile(200)
    const uploadedParts: number[] = []
    let completeCalls = 0

    const fetchPartUrls = vi.fn(async (partNumbers: number[]) => ({
      file_id: 2048,
      upload_id: 'uid',
      part_size_bytes: 100,
      url_expires_in_seconds: 3600,
      url_expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      items: partNumbers.map((n) => ({
        part_number: n,
        upload_url: `https://oss.example.test/part-${n}`,
      })),
    }))

    const completeUpload = vi.fn(async () => {
      completeCalls += 1
      if (completeCalls === 1) {
        throw createApiHttpError(409, 'ingest_upload_incomplete', '分片未传完', {
          expected_parts: [1, 2],
          received_parts: [1],
        })
      }
      return makeProgressResponse({ task_status: 'verifying', file_status: 'processing' })
    })

    const controller = new MultipartUploadController({
      file,
      taskId: 1024,
      fileId: 2048,
      partSizeBytes: 100,
      partCount: 2,
      firstPartUrl: 'https://oss.example.test/part-1',
      firstPartUrlExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      concurrency: 1,
      retryBaseDelayMs: 0,
      fetchPartUrls,
      reportProgress: vi.fn(async () => makeProgressResponse()),
      completeUpload,
      transport: async ({ url, blob, onProgress }) => {
        uploadedParts.push(Number(url.split('part-')[1]))
        onProgress(blob.size)
      },
    })

    const final = await controller.start()

    expect(completeCalls).toBe(2)
    expect(uploadedParts).toEqual([1, 2, 2])
    expect(final.phase).toBe('verifying')
  })

  it('完成接口返回 409 ingest_file_size_mismatch 时进入不可恢复失败态且禁止重试', async () => {
    const file = createMockFile(100)
    const completeUpload = vi.fn(async () => {
      throw createApiHttpError(409, 'ingest_file_size_mismatch', '合并大小不一致')
    })

    const controller = new MultipartUploadController({
      file,
      taskId: 1024,
      fileId: 2048,
      partSizeBytes: 100,
      partCount: 1,
      firstPartUrl: 'https://oss.example.test/part-1',
      firstPartUrlExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      retryBaseDelayMs: 0,
      fetchPartUrls: vi.fn(),
      reportProgress: vi.fn(async () => makeProgressResponse()),
      completeUpload,
      transport: async ({ blob, onProgress }) => onProgress(blob.size),
    })

    const final = await controller.start()
    expect(final.phase).toBe('fatal_failed')
    expect(final.errorCode).toBe('ingest_file_size_mismatch')

    // 尝试重试不会再调用完成接口
    const retrySnapshot = await controller.retry()
    expect(retrySnapshot.phase).toBe('fatal_failed')
    expect(completeUpload).toHaveBeenCalledTimes(1)
  })
})
