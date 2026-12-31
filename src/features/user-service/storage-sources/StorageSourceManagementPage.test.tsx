import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { HTTPError } from 'ky'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MyPermissions } from '@/api/auth'
import type * as StorageSourcesApi from '@/api/storage-sources'
import type {
  StorageConnectivityResult,
  StorageSourceCreateInput,
  StorageSourceListParams,
  StorageSourceRecord,
  StorageSourceTestDraftInput,
  StorageSourceUpdateInput,
} from '@/api/storage-sources'
import type { EnabledState } from '@/constants/enums'
import * as httpLib from '@/lib/http'
import { StorageSourceManagementPage } from './StorageSourceManagementPage'

const MOCK_SOURCES: StorageSourceRecord[] = [
  {
    id: 1001,
    name: '生产集群 OSS',
    type: 'object_storage',
    endpoint_url: 'https://oss-wm-prod.internal:9000',
    region: 'us-east-1',
    auth_type: 'ak_sk',
    access_key_id: 'AKIA_PROD_001',
    default_bucket: 'wmdata-raw',
    description: '生产环境主存储桶',
    is_default: true,
    state: 'enabled',
    connectivity_status: 'healthy',
    last_test_at: '2026-12-29T09:02:00+08:00',
    last_test_stage: null,
    last_test_message: null,
    has_secret_key: true,
    created_by: 1,
    updated_by: 1,
    created_at: '2026-12-01T10:00:00+08:00',
    updated_at: '2026-12-29T09:02:00+08:00',
  },
  {
    id: 1002,
    name: '历史归档 OSS',
    type: 'object_storage',
    endpoint_url: 'http://oss-archive.internal:9000',
    region: 'cn-shanghai',
    auth_type: 'anonymous',
    access_key_id: null,
    default_bucket: 'wmdata-archive',
    description: null,
    is_default: false,
    state: 'disabled',
    connectivity_status: 'unhealthy',
    last_test_at: '2026-12-28T16:20:00+08:00',
    last_test_stage: 'bucket',
    last_test_message: '默认存储桶不存在或无读取权限',
    has_secret_key: false,
    created_by: 1,
    updated_by: 2,
    created_at: '2026-12-02T10:00:00+08:00',
    updated_at: '2026-12-28T16:20:00+08:00',
  },
]

const listQuerySpy = vi.fn<(params: StorageSourceListParams) => void>()
const createMock = vi.fn<(input: StorageSourceCreateInput) => Promise<StorageSourceRecord>>()
const updateMock =
  vi.fn<(id: number, input: StorageSourceUpdateInput) => Promise<StorageSourceRecord>>()
const updateStateMock = vi.fn<(id: number, state: EnabledState) => Promise<StorageSourceRecord>>()
const testSavedMock = vi.fn<(id: number) => Promise<StorageSourceRecord>>()
const testDraftMock =
  vi.fn<(input: StorageSourceTestDraftInput) => Promise<StorageConnectivityResult>>()
const deleteMock = vi.fn<(id: number) => Promise<void>>()

const createHttpError = (status: number, body: unknown): HTTPError => {
  const response = new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
  const error = new HTTPError(response, new Request('http://localhost/api/v1/test'), {} as never)
  ;(error as unknown as { data: unknown }).data = body
  return error
}

let mockPerms: MyPermissions = {
  is_super_admin: true,
  role: null,
  permissions: [],
}

vi.mock('@/api/storage-sources', async (importOriginal) => {
  const actual = await importOriginal<typeof StorageSourcesApi>()
  return {
    ...actual,
    storageSourceListQueryOptions: (params: StorageSourceListParams) => ({
      queryKey: [...actual.STORAGE_SOURCES_QUERY_KEY, 'list', params],
      queryFn: async () => {
        listQuerySpy(params)
        const keyword = params.keyword?.trim()
        const items = keyword
          ? MOCK_SOURCES.filter((item) => item.name.includes(keyword))
          : MOCK_SOURCES
        return { items, total: items.length, page: params.page, size: params.pageSize }
      },
    }),
    storageSourceDetailQueryOptions: (id: number) => ({
      queryKey: [...actual.STORAGE_SOURCES_QUERY_KEY, 'detail', id],
      queryFn: async () => MOCK_SOURCES.find((item) => item.id === id) ?? MOCK_SOURCES[0],
    }),
    createStorageSource: (input: StorageSourceCreateInput) => createMock(input),
    updateStorageSource: (id: number, input: StorageSourceUpdateInput) => updateMock(id, input),
    updateStorageSourceState: (id: number, state: EnabledState) => updateStateMock(id, state),
    testStorageSource: (id: number) => testSavedMock(id),
    testStorageSourceDraft: (input: StorageSourceTestDraftInput) => testDraftMock(input),
    deleteStorageSource: (id: number) => deleteMock(id),
  }
})

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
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

beforeEach(() => {
  vi.restoreAllMocks()
  listQuerySpy.mockReset()
  createMock.mockReset()
  updateMock.mockReset()
  updateStateMock.mockReset()
  testSavedMock.mockReset()
  testDraftMock.mockReset()
  deleteMock.mockReset()
  mockPerms = {
    is_super_admin: true,
    role: null,
    permissions: [],
  }
  vi.spyOn(httpLib, 'getJson').mockImplementation(async (url) => {
    if (url === 'v1/users/me/permissions') return mockPerms as never
    throw new Error(`Unexpected GET ${url}`)
  })
})

/**
 * 渲染存储源管理页面
 */
const renderPage = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <App>
        <StorageSourceManagementPage />
      </App>
    </QueryClientProvider>,
  )
}

describe('StorageSourceManagementPage', () => {
  it('展示存储源列表、默认标识与连通状态，并支持按关键词筛选和查看详情', async () => {
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByText('生产集群 OSS')).toBeInTheDocument()
    expect(screen.getByText('历史归档 OSS')).toBeInTheDocument()
    expect(screen.getByText('默认')).toBeInTheDocument()
    expect(screen.getByText('连通正常')).toBeInTheDocument()
    expect(screen.getByText('连接异常')).toBeInTheDocument()

    // 打开详情抽屉，核对业务 ID 不带 # 前缀
    const firstRow = screen.getByText('生产集群 OSS').closest('tr')!
    await user.click(within(firstRow).getByRole('button', { name: '详情' }))
    const detailDrawer = await screen.findByRole('dialog')
    expect(within(detailDrawer).getByText('1001')).toBeInTheDocument()
    expect(within(detailDrawer).queryByText('#1001')).not.toBeInTheDocument()
    expect(within(detailDrawer).getByText('已保存 Secret Key')).toBeInTheDocument()

    await user.click(within(detailDrawer).getByRole('button', { name: 'Close' }))

    // 按关键词查询
    const keywordInput = screen.getByPlaceholderText('存储源名称')
    await user.type(keywordInput, '历史归档')
    await user.click(screen.getByRole('button', { name: /查\s*询/ }))

    await waitFor(() => {
      expect(listQuerySpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ keyword: '历史归档' }),
      )
    })
  })

  it('新建存储源支持测试未保存配置并提交创建', async () => {
    const user = userEvent.setup()
    testDraftMock.mockResolvedValue({ healthy: true, stage: null, message: null })
    createMock.mockResolvedValue({ ...MOCK_SOURCES[0], id: 1003, name: '新测试 OSS' })

    renderPage()
    await screen.findByText('生产集群 OSS')

    await user.click(screen.getByRole('button', { name: /新建存储源/ }))
    const drawer = await screen.findByRole('dialog')

    await user.type(within(drawer).getByLabelText('存储源名称'), '新测试 OSS')
    await user.type(within(drawer).getByLabelText('接入地址'), 'https://oss-new.internal:9000')
    await user.type(within(drawer).getByLabelText('默认存储桶'), 'bucket-new')
    await user.type(within(drawer).getByLabelText('Access Key ID'), 'AK_NEW')
    await user.type(within(drawer).getByLabelText('Secret Access Key'), 'SK_NEW')

    await user.click(within(drawer).getByRole('button', { name: /测试连接/ }))

    await waitFor(() => {
      expect(testDraftMock).toHaveBeenCalledWith({
        endpoint_url: 'https://oss-new.internal:9000',
        auth_type: 'ak_sk',
        access_key_id: 'AK_NEW',
        secret_access_key: 'SK_NEW',
        default_bucket: 'bucket-new',
        source_id: null,
      })
    })
    expect(await within(drawer).findByText('连接测试通过')).toBeInTheDocument()

    await user.click(within(drawer).getByRole('button', { name: /创\s*建/ }))

    await waitFor(() => {
      expect(createMock).toHaveBeenCalledWith({
        name: '新测试 OSS',
        type: 'object_storage',
        endpoint_url: 'https://oss-new.internal:9000',
        auth_type: 'ak_sk',
        access_key_id: 'AK_NEW',
        secret_access_key: 'SK_NEW',
        default_bucket: 'bucket-new',
        description: null,
        is_default: false,
      })
    })
  })

  it('编辑存储源时留空密钥沿用原密钥（传 source_id 测试、保存传 null）', async () => {
    const user = userEvent.setup()
    testDraftMock.mockResolvedValue({
      healthy: false,
      stage: 'auth',
      message: '鉴权签名不匹配',
    })
    updateMock.mockResolvedValue(MOCK_SOURCES[0])

    renderPage()
    const firstRow = (await screen.findByText('生产集群 OSS')).closest('tr')!
    await user.click(within(firstRow).getByRole('button', { name: '编辑' }))

    const drawer = await screen.findByRole('dialog')
    await user.click(within(drawer).getByRole('button', { name: /测试连接/ }))

    await waitFor(() => {
      expect(testDraftMock).toHaveBeenCalledWith({
        endpoint_url: 'https://oss-wm-prod.internal:9000',
        region: 'us-east-1',
        auth_type: 'ak_sk',
        access_key_id: 'AKIA_PROD_001',
        secret_access_key: null,
        default_bucket: 'wmdata-raw',
        source_id: 1001,
      })
    })
    expect(await within(drawer).findByText(/失败环节：鉴权校验/)).toBeInTheDocument()

    await user.click(within(drawer).getByRole('button', { name: /保\s*存/ }))
    await waitFor(() => {
      expect(updateMock).toHaveBeenCalledWith(1001, {
        name: '生产集群 OSS',
        endpoint_url: 'https://oss-wm-prod.internal:9000',
        region: 'us-east-1',
        auth_type: 'ak_sk',
        access_key_id: 'AKIA_PROD_001',
        secret_access_key: null,
        default_bucket: 'wmdata-raw',
        description: '生产环境主存储桶',
        is_default: true,
      })
    })
  })

  it('支持测试已保存存储源以及启停状态切换', async () => {
    const user = userEvent.setup()
    testSavedMock.mockResolvedValue(MOCK_SOURCES[0])
    updateStateMock.mockImplementation(async (id, state) => ({
      ...(MOCK_SOURCES.find((item) => item.id === id) ?? MOCK_SOURCES[0]),
      state,
    }))

    renderPage()
    const firstRow = (await screen.findByText('生产集群 OSS')).closest('tr')!
    const secondRow = screen.getByText('历史归档 OSS').closest('tr')!

    // 行内测试连接
    await user.click(within(firstRow).getByRole('button', { name: '测试连接' }))
    await waitFor(() => {
      expect(testSavedMock).toHaveBeenCalledWith(1001)
    })

    // 启用已停用存储源（直接生效）
    await user.click(within(secondRow).getByRole('button', { name: '启用' }))
    await waitFor(() => {
      expect(updateStateMock).toHaveBeenCalledWith(1002, 'enabled')
    })

    // 停用启用中存储源（需二次确认）
    await user.click(within(firstRow).getByRole('button', { name: '停用' }))
    const confirmDialog = await screen.findByRole('dialog')
    await user.click(within(confirmDialog).getByRole('button', { name: /停\s*用/ }))
    await waitFor(() => {
      expect(updateStateMock).toHaveBeenCalledWith(1001, 'disabled')
    })
  })

  it('有 storage:source:delete 权限时：默认源禁用删除，非默认已停用源可确认删除并处理 409 引用错误', async () => {
    const user = userEvent.setup()
    deleteMock
      .mockRejectedValueOnce(
        createHttpError(409, {
          error: {
            code: 'storage_source_in_use',
            message: '存储源仍被引用',
            details: { task_references: 2, file_references: 5 },
          },
        }),
      )
      .mockResolvedValueOnce(undefined)

    renderPage()
    const defaultRow = (await screen.findByText('生产集群 OSS')).closest('tr')!
    const disabledRow = screen.getByText('历史归档 OSS').closest('tr')!

    // 默认源删除按钮置灰禁用
    expect(within(defaultRow).getByRole('button', { name: '删除' })).toBeDisabled()

    // 非默认且已停用存储源可点击删除
    const deleteBtn = within(disabledRow).getByRole('button', { name: '删除' })
    expect(deleteBtn).toBeEnabled()
    await user.click(deleteBtn)

    const confirmDialog = await screen.findByRole('dialog')
    expect(within(confirmDialog).getByText(/绝不会删除对象存储桶中的业务数据/)).toBeInTheDocument()
    await user.click(within(confirmDialog).getByRole('button', { name: /确认删除/ }))

    await waitFor(() => {
      expect(deleteMock).toHaveBeenCalledWith(1002)
    })
    expect(
      await screen.findByText('该存储源仍被引用（接入任务 2 条、文件记录 5 条），暂不可删除'),
    ).toBeInTheDocument()

    // 再次点击删除成功（取最新打开的确认框）
    await user.click(within(disabledRow).getByRole('button', { name: '删除' }))
    const dialogs = await screen.findAllByRole('dialog')
    const secondDialog = dialogs[dialogs.length - 1]!
    await user.click(within(secondDialog).getByRole('button', { name: /确认删除/ }))

    await waitFor(() => {
      expect(deleteMock).toHaveBeenCalledTimes(2)
    })
  })

  it('无 storage:source:delete 权限时隐藏删除按钮', async () => {
    mockPerms = {
      is_super_admin: false,
      role: null,
      permissions: [],
    }

    renderPage()
    await screen.findByText('生产集群 OSS')
    expect(screen.queryByRole('button', { name: '删除' })).not.toBeInTheDocument()
  })
})
