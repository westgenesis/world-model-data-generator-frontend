import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { envelope, pagedSchema } from '@/api/common'
import type { Dataset } from '@/api/datasets'
import type { Seed } from '@/api/seeds'
import { seedSchema } from '@/api/seeds'
import * as httpLib from '@/lib/http'
import { useAppStore } from '@/stores/app-store'
import { SeedListPage } from './SeedListPage'

const MOCK_DATASETS: Dataset[] = [
  {
    id: 10,
    project_id: 1,
    name: '城市道路-雨天',
    type: 'seed',
    description: '雨天城市场景种子集',
    state: 'enabled',
    member_count: 312,
    size_bytes: 1_073_741_824,
    created_by: 1,
    created_at: '2026-09-01T08:00:00Z',
    updated_at: '2026-09-03T08:00:00Z',
  },
  {
    id: 11,
    project_id: 1,
    name: '夜间长尾集',
    type: 'seed',
    description: '夜间复杂路口与长尾场景',
    state: 'disabled',
    member_count: 188,
    size_bytes: 536_870_912,
    created_by: 1,
    created_at: '2026-09-02T08:00:00Z',
    updated_at: '2026-09-03T10:00:00Z',
  },
]

const MOCK_SEEDS: Seed[] = [
  {
    id: 1001,
    name: 'seed_20260812_cityrain_0047',
    project_id: 1,
    source_ref: '{"entry_scene":"minio://bucket/cityrain_0047/entry.json"}',
    size_bytes: 2_576_980_378,
    duration_sec: 167,
    frames: 1670,
    tags: ['雨天', '城市道路', '长尾-行人横穿', '晚高峰'],
    lineage: null,
    pose_ts_check: { max_ms: 12.4, over_limit_frames: 0, limit_ms: 50, checked_frames: 1670 },
    task_id: null,
    status: 'registered',
    data_type: 'real_vehicle',
    created_at: '2026-09-03T08:00:00Z',
    updated_at: '2026-09-03T16:42:00Z',
  },
  {
    id: 1002,
    name: null,
    project_id: 1,
    source_ref: null,
    size_bytes: null,
    duration_sec: 58,
    frames: 580,
    tags: [{ value: '雾天' }],
    lineage: null,
    pose_ts_check: null,
    task_id: 'job-002',
    status: 'processing',
    data_type: 'control',
    created_at: '2026-09-03T09:00:00Z',
    updated_at: '2026-09-03T18:55:00Z',
  },
]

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

beforeEach(() => {
  vi.restoreAllMocks()
  useAppStore.setState({ currentProjectId: '1' })
})

const mockApis = () =>
  vi.spyOn(httpLib, 'getJson').mockImplementation(async (url, _schema, searchParams) => {
    if (url === 'v1/datasets') {
      return {
        items: MOCK_DATASETS,
        total: MOCK_DATASETS.length,
        page: 1,
        size: 200,
      }
    }
    if (url === 'v1/seeds') {
      const datasetId = searchParams?.dataset_id
      const items = datasetId === 10 ? [MOCK_SEEDS[0]!] : MOCK_SEEDS
      return {
        items,
        total: items.length,
        page: Number(searchParams?.page ?? 1),
        size: Number(searchParams?.size ?? 20),
      }
    }
    throw new Error(`Unexpected url: ${url}`)
  })

const renderPage = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <App>
        <SeedListPage />
      </App>
    </QueryClientProvider>,
  )
}

describe('SeedListPage', () => {
  it('可正确解析后端 GET /api/v1/seeds 分页响应结构', () => {
    const response = {
      data: {
        items: MOCK_SEEDS,
        total: 2,
        page: 1,
        size: 20,
      },
      request_id: 'req-seeds-1',
    }
    expect(envelope(pagedSchema(seedSchema)).parse(response)).toEqual(response.data)
  })

  it('渲染左侧数据集筛选面板与种子列表，支持按数据集筛选及重置回全部片段', async () => {
    const getJsonSpy = mockApis()
    const user = userEvent.setup()

    renderPage()

    expect(screen.getByRole('heading', { name: '种子数据' })).toBeInTheDocument()

    // 左侧数据集面板加载种子数据集（type=seed）
    const aside = screen.getByRole('complementary', { name: '数据集筛选' })
    expect(await within(aside).findByText('城市道路-雨天')).toBeInTheDocument()
    expect(within(aside).getByText('夜间长尾集')).toBeInTheDocument()

    // 右侧种子列表渲染字段（含未命名兜底、时长/帧数、体积、状态、标签与折叠计数）
    expect(await screen.findByText('seed_20260812_cityrain_0047')).toBeInTheDocument()
    expect(screen.getByText('#1001')).toBeInTheDocument()
    expect(screen.getByText('未命名片段')).toBeInTheDocument()
    expect(screen.getByText('02:47 · 1,670 帧')).toBeInTheDocument()
    expect(screen.getByText('2.4 GB')).toBeInTheDocument()
    expect(screen.getByText('实车采集')).toBeInTheDocument()
    expect(screen.getByText('世界模型生成')).toBeInTheDocument()
    expect(screen.getByText('已注册')).toBeInTheDocument()
    expect(screen.getByText('处理中')).toBeInTheDocument()
    expect(screen.getByText('+1')).toBeInTheDocument()
    expect(screen.getByText('雾天')).toBeInTheDocument()

    // 初始调用包含 project_id=1，且 datasets 接口带 type='seed'
    expect(getJsonSpy).toHaveBeenCalledWith(
      'v1/datasets',
      expect.anything(),
      expect.objectContaining({ project_id: 1, type: 'seed' }),
    )
    expect(getJsonSpy).toHaveBeenCalledWith(
      'v1/seeds',
      expect.anything(),
      expect.objectContaining({ project_id: 1, dataset_id: undefined, page: 1, size: 20 }),
    )

    // 点击左侧数据集筛选
    await user.click(within(aside).getByRole('button', { name: /城市道路-雨天/ }))

    await waitFor(() => {
      expect(getJsonSpy).toHaveBeenCalledWith(
        'v1/seeds',
        expect.anything(),
        expect.objectContaining({ project_id: 1, dataset_id: 10, page: 1, size: 20 }),
      )
    })

    // 列表标题切换为所选数据集，且仅展示该数据集下的种子
    expect(screen.getByRole('heading', { name: /城市道路-雨天/ })).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.queryByText('未命名片段')).not.toBeInTheDocument()
    })

    // 点击「查看全部片段」清除数据集筛选
    await user.click(screen.getByRole('button', { name: /查看全部片段/ }))

    await waitFor(() => {
      expect(screen.getByText('未命名片段')).toBeInTheDocument()
    })
  })

  it('支持按状态、模态、关键词筛选与重置，以及左侧数据集本地搜索', async () => {
    const getJsonSpy = mockApis()
    const user = userEvent.setup()

    renderPage()
    const aside = screen.getByRole('complementary', { name: '数据集筛选' })
    expect(await within(aside).findByText('城市道路-雨天')).toBeInTheDocument()

    // 左侧本地搜索数据集
    const datasetSearch = within(aside).getByPlaceholderText('搜索数据集')
    await user.type(datasetSearch, '夜间')
    expect(within(aside).queryByText('城市道路-雨天')).not.toBeInTheDocument()
    expect(within(aside).getByText('夜间长尾集')).toBeInTheDocument()

    // 筛选栏选择状态、模态并输入关键词
    const statusSelect = screen.getByRole('combobox', { name: '状态' })
    await user.click(statusSelect)
    await user.click(await screen.findByTitle('已注册'))

    const modalitySelect = screen.getByRole('combobox', { name: '模态' })
    await user.click(modalitySelect)
    await user.click(await screen.findByTitle('6 路视频'))
    await user.click(await screen.findByTitle('点云'))

    const keywordInput = screen.getByPlaceholderText('ID / 产物路径 / 标签')
    await user.type(keywordInput, 'cityrain')

    await user.click(screen.getByRole('button', { name: /查\s*询/ }))

    await waitFor(() => {
      expect(getJsonSpy).toHaveBeenCalledWith(
        'v1/seeds',
        expect.anything(),
        expect.objectContaining({
          project_id: 1,
          status: 'registered',
          modality: 'video6,lidar',
          keyword: 'cityrain',
          page: 1,
          size: 20,
        }),
      )
    })

    // 重置筛选条件
    await user.click(screen.getByRole('button', { name: /重\s*置/ }))

    await waitFor(() => {
      const seedCalls = getJsonSpy.mock.calls.filter(([url]) => url === 'v1/seeds')
      const lastCallParams = seedCalls[seedCalls.length - 1]?.[2]
      expect(lastCallParams).toMatchObject({
        project_id: 1,
        status: undefined,
        modality: undefined,
        keyword: undefined,
        page: 1,
        size: 20,
      })
    })
  })
})
