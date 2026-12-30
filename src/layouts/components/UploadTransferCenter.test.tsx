import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import type { ReactNode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UploadSessionView } from '@/stores/ingest-upload-store'
import { useIngestUploadStore } from '@/stores/ingest-upload-store'
import { UploadTransferCenter } from './UploadTransferCenter'

const mockNavigate = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => mockNavigate,
  Link: ({
    children,
    to,
    onClick,
    className,
  }: {
    children: ReactNode
    to: string
    onClick?: () => void
    className?: string
  }) => (
    <a href={to} onClick={onClick} className={className}>
      {children}
    </a>
  ),
}))

const makeSession = (
  taskId: number,
  overrides: Partial<UploadSessionView> = {},
): UploadSessionView => ({
  taskId,
  taskNo: `ING-20261230-${String(taskId).padStart(3, '0')}`,
  taskName: `数据${taskId}`,
  projectId: 12,
  fileId: 2000 + taskId,
  fileName: `scene_pack_${taskId}.zip`,
  declaredSizeBytes: 100_000,
  partSizeBytes: 50_000,
  partCount: 2,
  phase: 'uploading',
  percent: 50,
  confirmedBytes: 50_000,
  loadedBytes: 50_000,
  totalBytes: 100_000,
  completedPartsCount: 1,
  speedBytesPerSec: 10_000,
  remainingSeconds: 5,
  serverTransferStats: null,
  errorCode: null,
  errorMessage: null,
  updatedAt: Date.now(),
  ...overrides,
})

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })

  globalThis.ResizeObserver = class ResizeObserver {
    observe = vi.fn()
    unobserve = vi.fn()
    disconnect = vi.fn()
  }
})

const renderCenter = () =>
  render(
    <App>
      <UploadTransferCenter />
    </App>,
  )

describe('UploadTransferCenter', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useIngestUploadStore.setState({ sessions: {}, persistedMeta: {} })
  })

  afterEach(() => {
    useIngestUploadStore.setState({ sessions: {}, persistedMeta: {} })
  })

  it('无活跃上传会话时不渲染顶栏入口图标', () => {
    renderCenter()
    expect(screen.queryByTestId('upload-transfer-trigger')).not.toBeInTheDocument()
  })

  it('存在多个上传任务时展示顶栏图标，点击弹出面板展示全部进度卡片并支持跳转详情', async () => {
    const user = userEvent.setup()
    useIngestUploadStore.setState({
      sessions: {
        7: makeSession(7, { percent: 20, loadedBytes: 20_000 }),
        8: makeSession(8, { percent: 80, loadedBytes: 80_000 }),
      },
    })

    renderCenter()

    const trigger = screen.getByTestId('upload-transfer-trigger')
    expect(trigger).toHaveAttribute('aria-label', '上传任务：2 个传输中（总进度 50%）')

    await user.click(trigger)

    await waitFor(() => {
      expect(screen.getByTestId('upload-toast-8')).toBeInTheDocument()
      expect(screen.getByTestId('upload-toast-7')).toBeInTheDocument()
    })

    const detailButtons = screen.getAllByRole('button', { name: /查看详情/ })
    await user.click(detailButtons[0]!)

    expect(mockNavigate).toHaveBeenCalledWith({
      to: '/dataset/ingestion/$taskId',
      params: { taskId: '8' },
    })
  })

  it('点击「清除已结束」仅清除已结束会话，保留传输中与已暂停任务', async () => {
    const user = userEvent.setup()
    useIngestUploadStore.setState({
      sessions: {
        1: makeSession(1, { phase: 'uploading', percent: 40 }),
        2: makeSession(2, { phase: 'paused', percent: 60 }),
        3: makeSession(3, { phase: 'verifying', percent: 100, loadedBytes: 100_000 }),
      },
    })

    renderCenter()

    await user.click(screen.getByTestId('upload-transfer-trigger'))
    const clearButton = await screen.findByRole('button', { name: /清除已结束/ })
    await user.click(clearButton)

    const remainingIds = Object.keys(useIngestUploadStore.getState().sessions).map(Number)
    expect(remainingIds).toEqual([1, 2])
  })
})
