import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MyPermissions } from '@/api/auth'
import type {
  IngestAlertEventList,
  IngestFileList,
  IngestRecognitionResult,
  IngestTaskDetail,
  IngestTaskStorageUsage,
} from '@/api/ingestion'
import * as httpLib from '@/lib/http'
import { useIngestUploadStore } from '@/stores/ingest-upload-store'
import { IngestTaskDetailView } from './IngestTaskDetailPage'

const mockNavigate = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  getRouteApi: () => ({ useParams: () => ({ taskId: '1024' }) }),
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
  useNavigate: () => mockNavigate,
}))

const MOCK_DETAIL: IngestTaskDetail = {
  id: 1024,
  task_no: 'ING-20261229-1024',
  name: '场景包-20261229',
  project_id: 12,
  project_name: '示例项目',
  source_type: 'local_upload',
  status: 'verifying',
  progress_percent: 100,
  can_retry: false,
  created_by: 7,
  created_by_name: '张三',
  started_at: '2026-12-29T10:30:05+08:00',
  finished_at: null,
  created_at: '2026-12-29T10:30:00+08:00',
  updated_at: '2026-12-29T10:31:40+08:00',
  duration_seconds: 95,
  description: '第一批场景数据',
  source_storage_source_id: null,
  source_storage_source_name: null,
  source_bucket: null,
  source_prefix: null,
  file_filters: null,
  concurrency_channels: null,
  rule_version: 2,
  rule_snapshot: {
    package_max_bytes: 1073741824,
    file_max_bytes: 104857600,
    allowed_formats: ['mp4', 'pcd', 'zip'],
    name_charset: 'alnum_dot_hyphen_underscore',
    name_max_length: 64,
    verify_integrity: true,
    verify_dir_structure: true,
  },
  sched_job_id: null,
  directory_structure_status: 'pending',
  integrity_status: 'pending',
  transfer_stats: null,
  error_code: null,
  error_message: null,
}

const MOCK_FILES: IngestFileList = {
  items: [
    {
      id: 2048,
      task_id: 1024,
      parent_file_id: null,
      file_name: 'scene_pack_001.zip',
      original_path: 'scene_pack_001.zip',
      normalized_path: 'scene_pack_001.zip',
      resource_type: 'archive',
      format: 'zip',
      source_object_key: null,
      source_version_id: null,
      source_etag: null,
      final_storage_source_id: 1,
      final_bucket: 'ingest-default',
      final_object_key: 'ingest/tasks/1024/scene_pack_001.zip',
      final_version_id: null,
      final_etag: null,
      size_bytes: null,
      sha256: null,
      declared_size_bytes: 734003200,
      declared_sha256: null,
      transferred_size_bytes: 734003200,
      upload_id: 'uid',
      upload_part_size_bytes: 16777216,
      retry_count: 0,
      error_code: null,
      error_message: null,
      status: 'processing',
      created_at: '2026-12-29T10:30:00+08:00',
      updated_at: '2026-12-29T10:31:40+08:00',
    },
    {
      id: 2049,
      task_id: 1024,
      parent_file_id: 2048,
      file_name: 'cam_front.mp4',
      original_path: 'scene_pack_001/cam_front.mp4',
      normalized_path: 'scene_pack_001/cam_front.mp4',
      resource_type: 'video',
      format: 'mp4',
      source_object_key: null,
      source_version_id: null,
      source_etag: null,
      final_storage_source_id: 1,
      final_bucket: 'ingest-default',
      final_object_key: 'ingest/tasks/1024/cam_front.mp4',
      final_version_id: null,
      final_etag: null,
      size_bytes: 10485760,
      sha256: null,
      declared_size_bytes: 10485760,
      declared_sha256: null,
      transferred_size_bytes: 10485760,
      upload_id: null,
      upload_part_size_bytes: null,
      retry_count: 0,
      error_code: null,
      error_message: null,
      status: 'completed',
      created_at: '2026-12-29T10:31:00+08:00',
      updated_at: '2026-12-29T10:31:40+08:00',
    },
  ],
  total: 2,
  page: 1,
  size: 50,
  status_summary: {
    total: 2,
    pending: 0,
    transferring: 0,
    processing: 1,
    completed: 1,
    failed: 0,
  },
}

const MOCK_STORAGE_USAGE_UNCONFIGURED: IngestTaskStorageUsage = {
  task_id: 1024,
  status: 'verifying',
  file_count: 2,
  occupied_bytes: 536870912,
  target_storage_source_id: 3,
  target_storage_source_name: '平台默认 MinIO',
  target_bucket: 'wm-ingest',
  bucket_used_bytes: 7340032000,
  total_capacity_bytes: -1,
  remaining_capacity_bytes: null,
  usage_percent: null,
  measured_at: '2026-12-30T10:30:00+08:00',
}

const MOCK_RECOGNITION: IngestRecognitionResult = {
  task_id: 1024,
  total_file_count: 2,
  total_size_bytes: 6100,
  items: [
    {
      resource_type: 'archive',
      format: 'zip',
      recognition_status: 'recognized',
      file_count: 1,
      size_bytes: 6000,
    },
    {
      resource_type: 'unrecognized',
      format: 'xyz',
      recognition_status: 'unrecognized',
      file_count: 1,
      size_bytes: 100,
    },
  ],
}

const MOCK_ALERTS: IngestAlertEventList = {
  items: [
    {
      event_id: 88,
      type_code: 'ingest_task_finished',
      status: 'pending',
      payload: { state: 'failed', stage: 'verify' },
      occurred_at: '2026-12-30T10:30:00+08:00',
      processed_at: null,
    },
  ],
  total: 1,
  page: 1,
  size: 5,
}

const renderDetail = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <App>
        <IngestTaskDetailView taskId={1024} />
      </App>
    </QueryClientProvider>,
  )
}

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

describe('IngestTaskDetailView', () => {
  let mockDetail: IngestTaskDetail
  let mockStorageUsage: IngestTaskStorageUsage
  let mockPerms: MyPermissions

  beforeEach(() => {
    vi.restoreAllMocks()
    mockNavigate.mockReset()
    useIngestUploadStore.setState({ sessions: {}, persistedMeta: {} })
    mockDetail = { ...MOCK_DETAIL }
    mockStorageUsage = { ...MOCK_STORAGE_USAGE_UNCONFIGURED }
    mockPerms = {
      is_super_admin: true,
      role: null,
      permissions: [],
    }

    vi.spyOn(httpLib, 'getJson').mockImplementation(async (url) => {
      if (url === 'v1/users/me/permissions') return mockPerms as never
      if (url === 'v1/ingest-tasks/1024') return mockDetail as never
      if (url === 'v1/ingest-tasks/1024/files') return MOCK_FILES as never
      if (url === 'v1/ingest-tasks/1024/storage-usage') return mockStorageUsage as never
      if (url === 'v1/ingest-tasks/1024/recognition-result') return MOCK_RECOGNITION as never
      if (url === 'v1/ingest-tasks/1024/alert-events') return MOCK_ALERTS as never
      if (url === 'v1/ingest-tasks/1024/files/2049/download-url') {
        return {
          file_id: 2049,
          download_url: 'https://oss.example.test/download/cam_front.mp4',
          expires_in_seconds: 300,
          expires_at: '2026-12-29T10:36:40+08:00',
          format: 'mp4',
        } as never
      }
      throw new Error(`Unexpected GET ${url}`)
    })
  })

  it('verifying 状态正确提示等待核验处理，并渲染存储容量（未配置容量 -1）、识别结果与只读风险提示', async () => {
    renderDetail()

    expect(await screen.findByText('场景包-20261229')).toBeInTheDocument()
    expect(screen.getByText('分片已合并完成，正在等待后端核验与处理')).toBeInTheDocument()
    expect(screen.getByText('接入规则快照（只读）')).toBeInTheDocument()
    expect(screen.getAllByText('待核验')).toHaveLength(2)

    // 存储容量卡片：total_capacity_bytes = -1 时显示未配置，且不展示 -1 B
    expect(await screen.findByText('平台默认 MinIO')).toBeInTheDocument()
    expect(screen.getByText('未配置')).toBeInTheDocument()
    expect(screen.queryByText('-1 B')).not.toBeInTheDocument()

    // 结构化识别结果卡片
    expect(await screen.findByText('数据构成识别结果')).toBeInTheDocument()
    expect(screen.getByText('已识别')).toBeInTheDocument()
    expect(screen.getByText('xyz')).toBeInTheDocument()

    // 风险提示（告警事件）卡片：event_id 不加 # 前缀，type_code 原样展示，无规则配置入口
    expect(await screen.findByText('ingest_task_finished')).toBeInTheDocument()
    expect(screen.getByText('事件 ID 88')).toBeInTheDocument()
    expect(screen.queryByText('#88')).not.toBeInTheDocument()
  })

  it('失败且 can_retry=true 时展示重试检测按钮并可触发重试，终态可删除并返回列表', async () => {
    const user = userEvent.setup()
    mockDetail = {
      ...MOCK_DETAIL,
      status: 'failed',
      can_retry: true,
      error_code: 'ingest_zip_corrupted',
      error_message: '压缩包损坏',
    }

    const sendSpy = vi.spyOn(httpLib, 'sendJson').mockImplementation(async (method, url) => {
      if (method === 'post' && url === 'v1/ingest-tasks/1024/retry') {
        return {
          ...MOCK_DETAIL,
          status: 'verifying',
          progress_percent: 100,
          can_retry: false,
          error_code: null,
          error_message: null,
        } as never
      }
      if (method === 'delete' && url === 'v1/ingest-tasks/1024?delete_objects=false') {
        return undefined as never
      }
      throw new Error(`Unexpected ${method} ${url}`)
    })

    renderDetail()
    expect(await screen.findByText('压缩包损坏')).toBeInTheDocument()

    const retryButtons = screen.getAllByRole('button', { name: /重试检测/ })
    expect(retryButtons.length).toBeGreaterThanOrEqual(1)

    // 先测试删除流程（打开确认框再取消）
    await user.click(screen.getByRole('button', { name: /删除任务/ }))
    const deleteDialog = await screen.findByRole('dialog')
    await user.click(within(deleteDialog).getByRole('button', { name: /确认删除/ }))

    await waitFor(() => {
      expect(sendSpy).toHaveBeenCalledWith('delete', 'v1/ingest-tasks/1024?delete_objects=false')
      expect(mockNavigate).toHaveBeenCalledWith({ to: '/dataset/ingestion' })
    })
  })

  it('点击重试检测后调用 POST /retry 并立即切换为核验中状态', async () => {
    const user = userEvent.setup()
    mockDetail = {
      ...MOCK_DETAIL,
      status: 'failed',
      can_retry: true,
      error_message: 'ZIP 校验失败',
    }

    const retriedDetail: IngestTaskDetail = {
      ...MOCK_DETAIL,
      status: 'verifying',
      progress_percent: 100,
      can_retry: false,
      error_code: null,
      error_message: null,
    }

    const sendSpy = vi.spyOn(httpLib, 'sendJson').mockImplementation(async () => {
      mockDetail = retriedDetail
      return retriedDetail as never
    })

    renderDetail()
    expect(await screen.findByText('ZIP 校验失败')).toBeInTheDocument()

    const retryButtons = screen.getAllByRole('button', { name: /重试检测/ })
    await user.click(retryButtons[0]!)

    await waitFor(() => {
      expect(sendSpy).toHaveBeenCalledWith(
        'post',
        'v1/ingest-tasks/1024/retry',
        undefined,
        expect.anything(),
      )
    })

    expect(await screen.findByText('分片已合并完成，正在等待后端核验与处理')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /重试检测/ })).not.toBeInTheDocument()
  })

  it('文件清单展示 status_summary、按 parent_file_id 区分原始/子文件，且仅 completed 文件可点击下载', async () => {
    const user = userEvent.setup()
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    renderDetail()
    await screen.findByText('场景包-20261229')

    await user.click(screen.getByRole('tab', { name: /文件清单/ }))

    expect(await screen.findByTestId('file-status-summary')).toBeInTheDocument()
    expect(screen.getAllByText('scene_pack_001.zip').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('原始文件')).toBeInTheDocument()
    expect(screen.getByText('cam_front.mp4')).toBeInTheDocument()
    expect(screen.getByText('解析子文件')).toBeInTheDocument()

    const downloadButtons = screen.getAllByRole('button', { name: /下载/ })
    expect(downloadButtons).toHaveLength(2)
    expect(downloadButtons[0]).toBeDisabled()
    expect(downloadButtons[1]).toBeEnabled()

    await user.click(downloadButtons[1]!)
    await waitFor(() => {
      expect(httpLib.getJson).toHaveBeenCalledWith(
        'v1/ingest-tasks/1024/files/2049/download-url',
        expect.anything(),
        { expires_in: 300 },
      )
      expect(clickSpy).toHaveBeenCalledTimes(1)
    })
  })
})
