import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { envelope, pagedSchema } from '@/api/common'
import type { Dataset } from '@/api/datasets'
import type { SeedControl, SeedScene, SeedStats } from '@/api/seeds'
import { seedListItemSchema, seedStatsSchema } from '@/api/seeds'
import type { TagLabel, TagSet } from '@/api/tag-sets'
import * as httpLib from '@/lib/http'
import { useAppStore } from '@/stores/app-store'
import { SeedListPage } from './SeedListPage'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}))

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

const MOCK_STATS: SeedStats = {
  total: 1284,
  scene_count: 1188,
  control_count: 96,
  completed: 1240,
  processing: 44,
  size_bytes_total: 42_441_255_813_120,
}

const MOCK_SCENE_SEEDS: SeedScene[] = [
  {
    data_type: 'scene',
    id: 1001,
    name: 'seed_20260812_cityrain_0047',
    project_name: '城市道路数据生产',
    modality: { 图像: 6, 点云: true, GNSS: true, 标定: true, fps: 10 },
    duration_sec: 167,
    frames: 1670,
    status: 'registered',
    tags: ['雨天', '城市道路', '长尾-行人横穿', '晚高峰'],
    slice_count: 3,
    reference_count: 18,
    updated_at: '2026-09-03T16:42:00Z',
  },
  {
    data_type: 'scene',
    id: 1002,
    name: null,
    project_name: null,
    modality: null,
    duration_sec: 58,
    frames: 580,
    status: 'processing',
    tags: [{ value: '雾天' }],
    slice_count: 0,
    reference_count: 0,
    updated_at: '2026-09-03T18:55:00Z',
  },
]

const MOCK_CONTROL_SEEDS: SeedControl[] = [
  {
    data_type: 'control',
    id: 2001,
    name: 'seed_20260812_cityrain_0047-control',
    source_seed_id: 1001,
    source_seed_name: 'seed_20260812_cityrain_0047',
    status: 'registered',
    tags: ['雨天', '增强泛化'],
    reference_count: 7,
    updated_at: '2026-09-04T09:15:00Z',
  },
]

const MOCK_TAG_SETS: TagSet[] = [
  {
    id: 50,
    name: '天气',
    description: '天气场景标签',
    tag_way: 'auto_rule_manual',
    scope: 'global',
    tag_source: null,
    state: 'enabled',
    hit_count: 100,
    label_count: 2,
    created_by: 1,
    created_at: '2026-09-01T00:00:00Z',
    updated_at: '2026-09-01T00:00:00Z',
  },
]

const MOCK_TAG_LABELS: TagLabel[] = [
  {
    id: 501,
    tag_set_id: 50,
    name: '暴雨',
    description: '强降雨天气',
    state: 'enabled',
    hit_count: 12,
    created_by: 1,
    created_at: '2026-09-01T00:00:00Z',
    updated_at: '2026-09-01T00:00:00Z',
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

const mockApis = () => {
  const getJsonSpy = vi
    .spyOn(httpLib, 'getJson')
    .mockImplementation(async (url, _schema, searchParams) => {
      if (url === 'v1/datasets') {
        return {
          items: MOCK_DATASETS,
          total: MOCK_DATASETS.length,
          page: 1,
          size: 200,
        }
      }
      if (url === 'v1/seeds/stats') {
        return MOCK_STATS
      }
      if (url === 'v1/seeds') {
        if (searchParams?.data_type === 'control') {
          return {
            items: MOCK_CONTROL_SEEDS,
            total: MOCK_CONTROL_SEEDS.length,
            page: Number(searchParams?.page ?? 1),
            size: Number(searchParams?.size ?? 20),
          }
        }
        const datasetId = searchParams?.dataset_id
        const items = datasetId === 10 ? [MOCK_SCENE_SEEDS[0]!] : MOCK_SCENE_SEEDS
        return {
          items,
          total: items.length,
          page: Number(searchParams?.page ?? 1),
          size: Number(searchParams?.size ?? 20),
        }
      }
      if (url === 'v1/cls/tag-sets') {
        return {
          items: MOCK_TAG_SETS,
          total: MOCK_TAG_SETS.length,
          page: 1,
          size: 200,
        }
      }
      if (url === 'v1/cls/tag-sets/50/tags') {
        return MOCK_TAG_LABELS
      }
      throw new Error(`Unexpected url: ${url}`)
    })

  const sendJsonSpy = vi.spyOn(httpLib, 'sendJson').mockImplementation(async (method, url) => {
    if (method === 'post' && url === 'v1/cls/tags/batch') {
      return { tag_set_id: 50, clipped: 1, updated: 1 }
    }
    throw new Error(`Unexpected ${method} url: ${url}`)
  })

  return { getJsonSpy, sendJsonSpy }
}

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
  it('可正确解析后端 GET /api/v1/seeds 与 /api/v1/seeds/stats 响应结构', () => {
    const listResponse = {
      data: {
        items: [...MOCK_SCENE_SEEDS, ...MOCK_CONTROL_SEEDS],
        total: 3,
        page: 1,
        size: 20,
      },
      request_id: 'req-seeds-1',
    }
    expect(envelope(pagedSchema(seedListItemSchema)).parse(listResponse)).toEqual(listResponse.data)

    const statsResponse = {
      data: MOCK_STATS,
      request_id: 'req-stats-1',
    }
    expect(envelope(seedStatsSchema).parse(statsResponse)).toEqual(MOCK_STATS)
  })

  it('渲染顶部六卡统计、左侧数据集筛选与 scene/control 双 Tab，支持切换与数据集收敛', async () => {
    const { getJsonSpy } = mockApis()
    const user = userEvent.setup()

    renderPage()

    expect(screen.getByRole('heading', { name: '种子数据' })).toBeInTheDocument()

    // 顶部统计卡加载
    expect(await screen.findByText('1,284')).toBeInTheDocument()
    expect(screen.getByText('片段总数')).toBeInTheDocument()
    expect(screen.getByText('总容量')).toBeInTheDocument()

    // 左侧数据集面板加载种子数据集
    const aside = screen.getByRole('complementary', { name: '数据集筛选' })
    expect(await within(aside).findByText('城市道路-雨天')).toBeInTheDocument()

    // 默认 scene Tab 展示 scene 行字段
    expect(await screen.findByText('seed_20260812_cityrain_0047')).toBeInTheDocument()
    expect(screen.getByText('1001')).toBeInTheDocument()
    expect(screen.getByText('城市道路数据生产')).toBeInTheDocument()
    expect(screen.getByText('6 路图像')).toBeInTheDocument()
    expect(screen.getByText('02:47 · 1,670 帧')).toBeInTheDocument()
    expect(screen.getByText('3 段')).toBeInTheDocument()
    expect(screen.getByText('18 次')).toBeInTheDocument()

    // 点击左侧数据集筛选，同步收敛统计与列表
    await user.click(within(aside).getByRole('button', { name: /城市道路-雨天/ }))
    await waitFor(() => {
      expect(getJsonSpy).toHaveBeenCalledWith(
        'v1/seeds/stats',
        expect.anything(),
        expect.objectContaining({ project_id: 1, dataset_id: 10 }),
      )
      expect(getJsonSpy).toHaveBeenCalledWith(
        'v1/seeds',
        expect.anything(),
        expect.objectContaining({
          project_id: 1,
          dataset_id: 10,
          data_type: 'scene',
        }),
      )
    })

    // 切换至 control 数据 Tab
    await user.click(screen.getByRole('tab', { name: /control 数据/ }))
    expect(await screen.findByText('seed_20260812_cityrain_0047-control')).toBeInTheDocument()
    expect(screen.getByText('7 次')).toBeInTheDocument()
    expect(getJsonSpy).toHaveBeenCalledWith(
      'v1/seeds',
      expect.anything(),
      expect.objectContaining({
        data_type: 'control',
      }),
    )
  })

  it('支持多维筛选、重置以及单条打标签提交 POST /api/v1/cls/tags/batch', async () => {
    const { getJsonSpy, sendJsonSpy } = mockApis()
    const user = userEvent.setup()

    renderPage()
    expect(await screen.findByText('seed_20260812_cityrain_0047')).toBeInTheDocument()

    // 选择处理状态、模态、天气、切片并输入关键词
    await user.click(screen.getByRole('combobox', { name: '处理状态' }))
    await user.click(await screen.findByTitle('处理完成'))

    await user.click(screen.getByRole('combobox', { name: '模态' }))
    await user.click(await screen.findByTitle('6 路图像'))

    await user.click(screen.getByRole('combobox', { name: '天气' }))
    await user.click(await screen.findByTitle('雨天'))

    await user.click(screen.getByRole('combobox', { name: '切片' }))
    await user.click(await screen.findByTitle('有子切片'))

    await user.type(screen.getByPlaceholderText('ID / 产物路径 / 标签'), 'cityrain')
    await user.click(screen.getByRole('button', { name: /查\s*询/ }))

    await waitFor(() => {
      expect(getJsonSpy).toHaveBeenCalledWith(
        'v1/seeds',
        expect.anything(),
        expect.objectContaining({
          data_type: 'scene',
          status: 'registered',
          modality: 'video6',
          weather: 'rainy',
          has_slice: true,
          keyword: 'cityrain',
        }),
      )
    })

    // 打开第一行「打标」弹窗并提交
    const tagButtons = screen.getAllByRole('button', { name: /打标/ })
    await user.click(tagButtons[0]!)

    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('combobox', { name: '标签集' }))
    await user.click(await screen.findByTitle('天气'))

    await user.click(within(dialog).getByRole('combobox', { name: '标签' }))
    await user.click(await screen.findByTitle('暴雨'))

    await user.click(within(dialog).getByRole('button', { name: /确认打标/ }))

    await waitFor(() => {
      expect(sendJsonSpy).toHaveBeenCalledWith(
        'post',
        'v1/cls/tags/batch',
        {
          tag_set_id: 50,
          label_id: 501,
          seed_ids: [1001],
        },
        expect.anything(),
      )
    })
  })
})
