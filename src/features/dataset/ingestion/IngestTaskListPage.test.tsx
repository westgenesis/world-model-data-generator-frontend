import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { HTTPError } from 'ky'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MyPermissions } from '@/api/auth'
import type { IngestRuleResponse } from '@/api/ingest-rules'
import type {
  IngestPreviewResponse,
  IngestTaskDetail,
  IngestTaskStatistics,
  IngestTaskSummary,
} from '@/api/ingestion'
import type { ProjectOption } from '@/api/projects'
import type { StorageSource } from '@/api/storage-sources'
import * as httpLib from '@/lib/http'
import { useAppStore } from '@/stores/app-store'
import { useIngestUploadStore } from '@/stores/ingest-upload-store'
import { IngestTaskListPage } from './IngestTaskListPage'

const mockNavigate = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    params,
    children,
    className,
  }: {
    to: string
    params?: Record<string, string>
    children: ReactNode
    className?: string
  }) => {
    const href = params
      ? Object.entries(params).reduce((acc, [key, value]) => acc.replace(`$${key}`, value), to)
      : to
    return (
      <a href={href} className={className}>
        {children}
      </a>
    )
  },
  useNavigate: () => mockNavigate,
}))

const MOCK_PROJECTS: ProjectOption[] = [
  { id: 12, name: '城市道路数据项目', archived: false },
  { id: 13, name: '归档项目', archived: true },
]

const MOCK_STATS: IngestTaskStatistics = {
  total: 120,
  running: 3,
  completed: 102,
  failed: 15,
  completed_today: 8,
  completed_yesterday: 6,
  warning_count: 2,
  success_rate: null,
}

/** 构造测试用接入任务摘要记录 */
const makeTask = (
  overrides: Partial<IngestTaskSummary> & { id: number; name: string },
): IngestTaskSummary => ({
  task_no: `ING-20261229-${overrides.id}`,
  project_id: 12,
  project_name: '城市道路数据项目',
  source_type: 'local_upload',
  status: 'verifying',
  progress_percent: 100,
  check_status: 'pending',
  file_count: 1,
  declared_size_bytes: 1048576,
  transferred_size_bytes: 1048576,
  stored_size_bytes: 0,
  can_retry: false,
  created_by: 7,
  created_by_name: '张三',
  started_at: '2026-12-29T10:30:05+08:00',
  finished_at: null,
  created_at: '2026-12-29T10:30:00+08:00',
  duration_seconds: 95,
  ...overrides,
})

const MOCK_TASKS: IngestTaskSummary[] = [
  makeTask({ id: 1024, name: '场景包-20261229', status: 'verifying' }),
  makeTask({
    id: 1025,
    name: '桶内场景拉取',
    source_type: 'object_storage',
    status: 'pending',
    progress_percent: 0,
    file_count: 0,
    declared_size_bytes: 0,
    transferred_size_bytes: 0,
    created_by: 8,
    created_by_name: '李四',
    started_at: null,
    duration_seconds: null,
  }),
  makeTask({
    id: 1026,
    name: '断点待上传包',
    status: 'pending_upload',
    progress_percent: 0,
    declared_size_bytes: 2048,
    transferred_size_bytes: 0,
    started_at: null,
    duration_seconds: null,
  }),
  makeTask({
    id: 1027,
    name: '核验失败可重试任务',
    status: 'failed',
    check_status: 'failed',
    declared_size_bytes: 4096,
    transferred_size_bytes: 4096,
    can_retry: true,
    finished_at: '2026-12-29T10:05:00+08:00',
    duration_seconds: 300,
  }),
  makeTask({
    id: 1028,
    name: '核验失败不可重试任务',
    source_type: 'object_storage',
    status: 'failed',
    check_status: 'failed',
    file_count: 3,
    declared_size_bytes: 8192,
    transferred_size_bytes: 8192,
    can_retry: false,
    created_by: 8,
    created_by_name: '李四',
    finished_at: '2026-12-29T09:03:00+08:00',
  }),
  makeTask({
    id: 1029,
    name: '已完成对象任务',
    source_type: 'object_storage',
    status: 'completed',
    check_status: 'passed',
    file_count: 12,
    declared_size_bytes: 10485760,
    transferred_size_bytes: 10485760,
    stored_size_bytes: 10485760,
    created_by: 8,
    created_by_name: '李四',
    finished_at: '2026-12-29T08:10:00+08:00',
  }),
]

const MOCK_RULE_RES: IngestRuleResponse = {
  rule: {
    project_id: 12,
    package_max_bytes: 1024,
    file_max_bytes: 512,
    allowed_formats: ['zip', 'pcd'],
    name_charset: 'alnum_dot_hyphen_underscore',
    name_max_length: 64,
    verify_integrity: true,
    verify_dir_structure: true,
    rule_version: 1,
    updated_by: 1,
    updated_at: '2026-12-29T09:00:00+08:00',
  },
  defaults: {
    package_max_bytes: 8 * 1024 ** 4,
    file_max_bytes: 512 * 1024 ** 3,
    allowed_formats: ['mp4', 'avi', 'pcd', 'ply', 'csv', 'xlsx', 'json', 'zip'],
    name_charset: 'alnum_dot_hyphen_underscore',
    name_max_length: 128,
    verify_integrity: true,
    verify_dir_structure: true,
  },
}

const MOCK_STORAGE_SOURCES: StorageSource[] = [
  {
    id: 1,
    name: '生产集群 OSS',
    default_bucket: 'sim-data',
    is_default: true,
    state: 'enabled',
    connectivity_status: 'healthy',
  },
]

const MOCK_PREVIEW: IngestPreviewResponse = {
  storage_source_id: 1,
  bucket: 'sim-data',
  path_prefix: 'raw/2026/',
  file_filters: ['*.zip'],
  items: [
    {
      object_key: 'raw/2026/scene-a.zip',
      file_name: 'scene-a.zip',
      format: 'zip',
      resource_type: 'archive',
      size_bytes: 1048576,
      last_modified: '2026-12-29T09:00:00+08:00',
    },
  ],
  hit_count: 1350,
  total_size_bytes: 7340032000,
  returned_count: 1,
  max_items: 200,
  truncated: true,
}

const MOCK_RETRIED_DETAIL: IngestTaskDetail = {
  id: 1027,
  task_no: 'ING-20261229-1027',
  name: '核验失败可重试任务',
  project_id: 12,
  project_name: '城市道路数据项目',
  source_type: 'local_upload',
  status: 'verifying',
  progress_percent: 100,
  can_retry: false,
  created_by: 7,
  created_by_name: '张三',
  started_at: '2026-12-29T11:00:00+08:00',
  finished_at: null,
  created_at: '2026-12-29T10:00:00+08:00',
  updated_at: '2026-12-29T11:00:00+08:00',
  duration_seconds: 1,
  description: null,
  source_storage_source_id: null,
  source_storage_source_name: null,
  source_bucket: null,
  source_prefix: null,
  file_filters: null,
  concurrency_channels: null,
  rule_version: 1,
  rule_snapshot: MOCK_RULE_RES.defaults,
  sched_job_id: 88,
  directory_structure_status: 'pending',
  integrity_status: 'pending',
  transfer_stats: null,
  error_code: null,
  error_message: null,
}

const createHttpError = (status: number, body: unknown): HTTPError => {
  const response = new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
  const error = new HTTPError(response, new Request('http://localhost/api/v1/test'), {} as never)
  ;(error as unknown as { data: unknown }).data = body
  return error
}

const renderPage = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <App>
        <IngestTaskListPage />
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

describe('IngestTaskListPage', () => {
  let mockPerms: MyPermissions
  let getJsonSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.restoreAllMocks()
    mockNavigate.mockReset()
    useAppStore.setState({ currentProjectId: '' })
    useIngestUploadStore.setState({ sessions: {}, persistedMeta: {} })
    mockPerms = {
      is_super_admin: true,
      role: null,
      permissions: [],
    }

    getJsonSpy = vi.spyOn(httpLib, 'getJson').mockImplementation(async (url) => {
      if (url === 'v1/users/me/permissions') return mockPerms as never
      if (url === 'v1/ingest-tasks/statistics') return MOCK_STATS as never
      if (url === 'v1/ingest-tasks') {
        return { items: MOCK_TASKS, total: MOCK_TASKS.length, page: 1, size: 20 } as never
      }
      if (url === 'v1/projects/options') {
        return MOCK_PROJECTS as never
      }
      if (url === 'v1/users/options') {
        return { items: [], total: 0, page: 1, size: 50 } as never
      }
      if (url === 'v1/projects/12/ingest-rule') {
        return MOCK_RULE_RES as never
      }
      if (url === 'v1/storage-sources') {
        return {
          items: MOCK_STORAGE_SOURCES,
          total: MOCK_STORAGE_SOURCES.length,
          page: 1,
          size: 100,
        } as never
      }
      throw new Error(`Unexpected GET ${url}`)
    })
  })

  it('正确渲染统计栏、文件数/大小与核验结果列，严格按 can_retry 与终态控制重试和删除按钮', async () => {
    renderPage()

    expect(await screen.findByText('场景包-20261229')).toBeInTheDocument()
    expect(screen.getByText('ING-20261229-1024')).toBeInTheDocument()
    expect(screen.getByText('今日暂无终态任务')).toBeInTheDocument()
    expect(screen.getByText('昨日 6（+2）')).toBeInTheDocument()
    expect(screen.getByText('10 MB')).toBeInTheDocument()

    // 仅 pending_upload 本地任务显示「继续上传」
    expect(screen.getAllByRole('button', { name: '继续上传' })).toHaveLength(1)

    // 仅 status=failed && can_retry=true 显示「重试检测」
    const retryableRow = screen.getByText('核验失败可重试任务').closest('tr')!
    expect(within(retryableRow).getByRole('button', { name: '重试检测' })).toBeInTheDocument()
    const nonRetryableRow = screen.getByText('核验失败不可重试任务').closest('tr')!
    expect(
      within(nonRetryableRow).queryByRole('button', { name: '重试检测' }),
    ).not.toBeInTheDocument()

    // 仅终态任务（completed / failed）显示「删除」，非终态不显示
    const completedRow = screen.getByText('已完成对象任务').closest('tr')!
    expect(within(completedRow).getByRole('button', { name: '删除' })).toBeInTheDocument()
    const verifyingRow = screen.getByText('场景包-20261229').closest('tr')!
    expect(within(verifyingRow).queryByRole('button', { name: '删除' })).not.toBeInTheDocument()

    // 无未对接的回滚按钮
    expect(screen.queryByText('回滚并清理')).not.toBeInTheDocument()
    expect(screen.queryByText('批量回滚')).not.toBeInTheDocument()
  })

  it('支持按核验结果 check_status 筛选，并支持点击重试检测调用 POST /retry', async () => {
    const user = userEvent.setup()
    const sendSpy = vi.spyOn(httpLib, 'sendJson').mockResolvedValue(MOCK_RETRIED_DETAIL as never)

    renderPage()
    await screen.findByText('核验失败可重试任务')

    // 筛选核验结果=不通过
    const checkSelect = screen.getByLabelText('核验结果')
    await user.click(checkSelect)
    const options = await screen.findAllByText('不通过')
    await user.click(options[options.length - 1]!)
    await user.click(screen.getByRole('button', { name: /查\s*询/ }))

    await waitFor(() => {
      expect(getJsonSpy).toHaveBeenCalledWith(
        'v1/ingest-tasks',
        expect.anything(),
        expect.objectContaining({ check_status: 'failed' }),
      )
    })

    // 点击重试检测
    const retryableRow = screen.getByText('核验失败可重试任务').closest('tr')!
    await user.click(within(retryableRow).getByRole('button', { name: '重试检测' }))

    await waitFor(() => {
      expect(sendSpy).toHaveBeenCalledWith(
        'post',
        'v1/ingest-tasks/1027/retry',
        undefined,
        expect.anything(),
      )
    })
  })

  it('本地终态任务删除弹窗默认不勾选清理原始数据，勾选后传 delete_objects=true，503 时保留弹窗重试', async () => {
    const user = userEvent.setup()
    const sendSpy = vi
      .spyOn(httpLib, 'sendJson')
      .mockRejectedValueOnce(
        createHttpError(503, {
          error: {
            code: 'ingest_task_delete_storage_failed',
            message: '对象存储暂不可用，任务未删除',
          },
        }),
      )
      .mockResolvedValueOnce(undefined as never)

    renderPage()
    const failedLocalRow = (await screen.findByText('核验失败可重试任务')).closest('tr')!
    await user.click(within(failedLocalRow).getByRole('button', { name: '删除' }))

    const dialog = await screen.findByRole('dialog')
    const checkbox = within(dialog).getByRole('checkbox', {
      name: /同时删除已上传的原始数据/,
    })
    expect(checkbox).not.toBeChecked()

    await user.click(checkbox)
    expect(checkbox).toBeChecked()

    // 首次提交返回 503：弹窗保持打开并提示重试
    await user.click(within(dialog).getByRole('button', { name: /确认删除/ }))

    await waitFor(() => {
      expect(sendSpy).toHaveBeenCalledWith('delete', 'v1/ingest-tasks/1027?delete_objects=true')
    })
    expect(await within(dialog).findByText('对象存储暂不可用，任务未删除')).toBeInTheDocument()

    // 点击重试删除成功关闭弹窗
    await user.click(within(dialog).getByRole('button', { name: /重试删除/ }))
    await waitFor(() => {
      expect(sendSpy).toHaveBeenCalledTimes(2)
    })
  })

  it('新建本地上传抽屉不显示存储源，选择超出项目规则上限的文件时立即拦截提示', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('场景包-20261229')
    await user.click(screen.getByRole('button', { name: /新建接入任务/ }))

    expect(await screen.findByText('选择数据包文件')).toBeInTheDocument()
    expect(screen.queryByText('平台存储源')).not.toBeInTheDocument()

    const fileInput = screen.getByLabelText('选择本地数据包文件')
    const hugeFile = new File(['x'.repeat(2048)], 'oversized.zip', { type: 'application/zip' })
    await user.upload(fileInput, hugeFile)

    await waitFor(() => {
      expect(screen.getByText(/超过当前项目单包上限/)).toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: '开始上传' })).toBeDisabled()
  })

  it('新建对象存储抽屉支持填入默认桶并预览文件（含 200 条截断提示）', async () => {
    const user = userEvent.setup()
    vi.spyOn(httpLib, 'sendJson').mockImplementation(async (_method, url) => {
      if (url === 'v1/ingest-tasks/preview-files') {
        return MOCK_PREVIEW as never
      }
      throw new Error(`Unexpected POST ${url}`)
    })

    renderPage()
    await screen.findByText('场景包-20261229')
    await user.click(screen.getByRole('button', { name: /新建接入任务/ }))

    await user.click(screen.getByRole('radio', { name: /^对象存储/ }))
    expect(await screen.findByText('平台存储源')).toBeInTheDocument()

    const sourceSelect = screen.getByLabelText('平台存储源')
    await user.click(sourceSelect)
    await user.click(await screen.findByText('生产集群 OSS（默认桶：sim-data）'))

    await user.click(screen.getByRole('button', { name: '填入默认桶' }))
    expect(screen.getByPlaceholderText('例如 sim-data')).toHaveValue('sim-data')

    await user.click(screen.getByRole('button', { name: /预览文件/ }))

    expect(await screen.findByText(/仅预览前 200 个文件/)).toBeInTheDocument()
    expect(screen.getByText('1,350')).toBeInTheDocument()
    expect(screen.getByText('scene-a.zip')).toBeInTheDocument()
  })
})
