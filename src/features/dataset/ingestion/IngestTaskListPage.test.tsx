import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { IngestRuleResponse } from '@/api/ingest-rules'
import type { IngestPreviewResponse, IngestTaskSummary } from '@/api/ingestion'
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

const MOCK_TASKS: IngestTaskSummary[] = [
  {
    id: 1024,
    task_no: 'ING-20261229-1024',
    name: '场景包-20261229',
    project_id: 12,
    project_name: '城市道路数据项目',
    source_type: 'local_upload',
    status: 'verifying',
    progress_percent: 100,
    created_by: 7,
    created_by_name: '张三',
    started_at: '2026-12-29T10:30:05+08:00',
    finished_at: null,
    created_at: '2026-12-29T10:30:00+08:00',
    duration_seconds: 95,
  },
  {
    id: 1025,
    task_no: 'ING-20261229-1025',
    name: '桶内场景拉取',
    project_id: 12,
    project_name: '城市道路数据项目',
    source_type: 'object_storage',
    status: 'pending',
    progress_percent: 0,
    created_by: 8,
    created_by_name: '李四',
    started_at: null,
    finished_at: null,
    created_at: '2026-12-29T10:40:00+08:00',
    duration_seconds: null,
  },
  {
    id: 1026,
    task_no: 'ING-20261229-1026',
    name: '断点待上传包',
    project_id: 12,
    project_name: '城市道路数据项目',
    source_type: 'local_upload',
    status: 'pending_upload',
    progress_percent: 0,
    created_by: 7,
    created_by_name: '张三',
    started_at: null,
    finished_at: null,
    created_at: '2026-12-29T10:45:00+08:00',
    duration_seconds: null,
  },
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
  beforeEach(() => {
    vi.restoreAllMocks()
    mockNavigate.mockReset()
    useAppStore.setState({ currentProjectId: '' })
    useIngestUploadStore.setState({ sessions: {}, persistedMeta: {} })

    vi.spyOn(httpLib, 'getJson').mockImplementation(async (url) => {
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

  it('正确渲染接入任务列表，严格按状态展示操作按钮（无回滚/删除等未对接按钮）', async () => {
    renderPage()

    expect(await screen.findByText('场景包-20261229')).toBeInTheDocument()
    expect(screen.getByText('ING-20261229-1024')).toBeInTheDocument()
    expect(screen.getByText('桶内场景拉取')).toBeInTheDocument()
    expect(screen.getByText('核验中')).toBeInTheDocument()
    expect(screen.getByText('待处理')).toBeInTheDocument()
    expect(screen.getByText('待上传')).toBeInTheDocument()

    // 仅 pending_upload 本地任务显示「继续上传」；不出现回滚并清理/删除
    expect(screen.getAllByRole('button', { name: '继续上传' })).toHaveLength(1)
    expect(screen.queryByText('回滚并清理')).not.toBeInTheDocument()
    expect(screen.queryByText('批量回滚')).not.toBeInTheDocument()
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

    // 选择存储源
    const sourceSelect = screen.getByLabelText('平台存储源')
    await user.click(sourceSelect)
    await user.click(await screen.findByText('生产集群 OSS（默认桶：sim-data）'))

    // 点击「填入默认桶」
    await user.click(screen.getByRole('button', { name: '填入默认桶' }))
    expect(screen.getByPlaceholderText('例如 sim-data')).toHaveValue('sim-data')

    // 点击「预览文件」
    await user.click(screen.getByRole('button', { name: /预览文件/ }))

    expect(await screen.findByText(/仅预览前 200 个文件/)).toBeInTheDocument()
    expect(screen.getByText('1,350')).toBeInTheDocument()
    expect(screen.getByText('scene-a.zip')).toBeInTheDocument()
  })
})
