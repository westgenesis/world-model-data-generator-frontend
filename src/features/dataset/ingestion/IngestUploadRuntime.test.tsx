import { render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UploadSessionView } from '@/stores/ingest-upload-store'
import { useIngestUploadStore } from '@/stores/ingest-upload-store'
import { IngestUploadRuntime } from './components/IngestUploadRuntime'

const mockNavigate = vi.fn()
const mockToastCustom = vi.fn()
const mockToastDismiss = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => mockNavigate,
}))

vi.mock('sonner', () => ({
  toast: {
    custom: (...args: unknown[]) => mockToastCustom(...args),
    dismiss: (...args: unknown[]) => mockToastDismiss(...args),
  },
}))

const makeSession = (overrides: Partial<UploadSessionView> = {}): UploadSessionView => ({
  taskId: 1024,
  taskNo: 'ING-20261229-1024',
  taskName: '场景包-20261229',
  projectId: 12,
  fileId: 2048,
  fileName: 'scene_pack_001.zip',
  declaredSizeBytes: 100_000,
  partSizeBytes: 50_000,
  partCount: 2,
  phase: 'uploading',
  percent: 45,
  confirmedBytes: 50_000,
  loadedBytes: 45_000,
  totalBytes: 100_000,
  completedPartsCount: 1,
  speedBytesPerSec: 10_000,
  remainingSeconds: 6,
  serverTransferStats: null,
  errorCode: null,
  errorMessage: null,
  updatedAt: Date.now(),
  ...overrides,
})

describe('IngestUploadRuntime', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useIngestUploadStore.setState({ sessions: {}, persistedMeta: {} })
  })

  afterEach(() => {
    useIngestUploadStore.setState({ sessions: {}, persistedMeta: {} })
  })

  it('存在传输中任务时渲染右下角 Sonner 进度卡片并阻止关闭页面', async () => {
    useIngestUploadStore.setState({
      sessions: { 1024: makeSession({ phase: 'uploading' }) },
    })

    render(<IngestUploadRuntime />)

    await waitFor(() => {
      expect(mockToastCustom).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({
          id: 'ingest-upload-1024',
          duration: Infinity,
          dismissible: false,
        }),
      )
    })

    const unloadEvent = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent
    window.dispatchEvent(unloadEvent)
    expect(unloadEvent.defaultPrevented).toBe(true)
  })

  it('上传完成进入 verifying 后自动解除关闭页面拦截', async () => {
    useIngestUploadStore.setState({
      sessions: { 1024: makeSession({ phase: 'verifying', percent: 100 }) },
    })

    render(<IngestUploadRuntime />)

    await waitFor(() => {
      expect(mockToastCustom).toHaveBeenCalled()
    })

    const unloadEvent = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent
    window.dispatchEvent(unloadEvent)
    expect(unloadEvent.defaultPrevented).toBe(false)
  })
})
