import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as DatasetsApi from '@/api/datasets'
import type { Dataset, DatasetListParams, DatasetUpdateInput } from '@/api/datasets'
import type * as ProjectsApi from '@/api/projects'
import { useAppStore } from '@/stores/app-store'
import { DataCategoriesPage } from './DataCategoriesPage'

const SEED_DATASETS: Dataset[] = [
  {
    id: 1,
    project_id: 10,
    name: '城市道路-雨天',
    type: 'seed',
    description: '雨天城市主干道采集片段',
    state: 'enabled',
    member_count: 128,
    size_bytes: 1024 * 1024 * 512,
    created_by: 1,
    created_at: '2026-11-26T10:00:00Z',
    updated_at: '2026-11-26T12:00:00Z',
  },
]

const SYNTHETIC_DATASETS: Dataset[] = [
  {
    id: 2,
    project_id: 10,
    name: '夜间高速-泛化',
    type: 'synthetic',
    description: '夜间高速场景合成数据',
    state: 'disabled',
    member_count: 64,
    size_bytes: 1024 * 1024 * 256,
    created_by: 1,
    created_at: '2026-11-27T08:00:00Z',
    updated_at: '2026-11-27T09:00:00Z',
  },
]

const updateDatasetMock = vi.fn<(id: number, input: DatasetUpdateInput) => Promise<Dataset>>()

vi.mock('@/api/datasets', async (importOriginal) => {
  const actual = await importOriginal<typeof DatasetsApi>()
  return {
    ...actual,
    datasetListQueryOptions: (params: DatasetListParams) => ({
      queryKey: [...actual.DATASETS_QUERY_KEY, 'list', params],
      queryFn: async () => {
        const items = params.type === 'synthetic' ? SYNTHETIC_DATASETS : SEED_DATASETS
        return { items, total: items.length, page: params.page, size: params.pageSize }
      },
    }),
    updateDataset: (id: number, input: DatasetUpdateInput) => updateDatasetMock(id, input),
  }
})

vi.mock('@/api/projects', async (importOriginal) => {
  const actual = await importOriginal<typeof ProjectsApi>()
  return {
    ...actual,
    projectOptionsQueryOptions: {
      queryKey: ['projects', 'options'],
      queryFn: async () => [{ id: 10, name: '城市场景项目' }],
    },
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
  updateDatasetMock.mockReset()
  useAppStore.setState({ currentProjectId: '10' })
})

const renderPage = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <App>
        <DataCategoriesPage />
      </App>
    </QueryClientProvider>,
  )
}

describe('DataCategoriesPage', () => {
  it('通过 Tab 切换种子数据集与合成数据集，仅展示单张表格并联动新建默认类型', async () => {
    const user = userEvent.setup()
    updateDatasetMock.mockResolvedValue({ ...SEED_DATASETS[0], state: 'disabled' })

    renderPage()

    // 默认在「种子数据集」页签，仅展示 1 张表格
    expect(await screen.findByText('城市道路-雨天')).toBeInTheDocument()
    expect(screen.queryByText('夜间高速-泛化')).not.toBeInTheDocument()
    expect(screen.getAllByRole('table')).toHaveLength(1)

    // 停用种子数据集
    await user.click(screen.getByRole('button', { name: '停用' }))
    await waitFor(() => {
      expect(updateDatasetMock).toHaveBeenCalledWith(1, { state: 'disabled' })
    })

    // 切换到「合成数据集」页签，展示合成数据集且仍只有 1 张表格
    await user.click(screen.getByRole('tab', { name: '合成数据集' }))
    expect(await screen.findByText('夜间高速-泛化')).toBeInTheDocument()
    expect(screen.queryByText('城市道路-雨天')).not.toBeInTheDocument()
    expect(screen.getAllByRole('table')).toHaveLength(1)

    // 在「合成数据集」页签点击新建，抽屉默认预选合成数据集
    await user.click(screen.getByRole('button', { name: /新建合成数据集/ }))
    const drawer = await screen.findByRole('dialog')
    expect(within(drawer).getByRole('radio', { name: '合成数据集' })).toBeChecked()
  })
})
