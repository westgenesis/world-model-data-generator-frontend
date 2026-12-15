import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { useState } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Dataset } from '@/api/datasets'
import type { SeedControl, SeedScene } from '@/api/seeds'
import * as httpLib from '@/lib/http'
import { SeedPicker } from './SeedPicker'

const MOCK_DATASETS: Dataset[] = [
  {
    id: 101,
    project_id: 1,
    name: '城市道路种子集',
    type: 'seed',
    description: '城市主干道实车采集',
    state: 'enabled',
    member_count: 2,
    size_bytes: 2 * 1024 * 1024 * 1024,
    created_by: 10,
    created_at: '2026-09-01T10:00:00Z',
    updated_at: '2026-09-01T10:00:00Z',
  },
]

const MOCK_SCENE_SEEDS: SeedScene[] = [
  {
    data_type: 'scene',
    id: 801,
    name: '高速晴天段-01',
    project_name: '城市道路项目',
    modality: { 图像: 6, 点云: true },
    duration_sec: 15,
    frames: 450,
    status: 'registered',
    tags: ['高速', '晴天'],
    slice_count: 0,
    reference_count: 2,
    updated_at: '2026-09-10T10:00:00Z',
  },
  {
    data_type: 'scene',
    id: 802,
    name: '城市路口-傍晚-02',
    project_name: '城市道路项目',
    modality: { 图像: 6 },
    duration_sec: 20,
    frames: 600,
    status: 'registered',
    tags: ['路口', '傍晚'],
    slice_count: 1,
    reference_count: 5,
    updated_at: '2026-09-11T10:00:00Z',
  },
]

const MOCK_CONTROL_SEEDS: SeedControl[] = [
  {
    data_type: 'control',
    id: 901,
    name: '高速晴天段-01-control',
    source_seed_id: 801,
    source_seed_name: '高速晴天段-01',
    status: 'registered',
    tags: ['高速'],
    reference_count: 3,
    updated_at: '2026-09-12T10:00:00Z',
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
})

const mockSeedApis = () =>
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
      const items = searchParams?.data_type === 'control' ? MOCK_CONTROL_SEEDS : MOCK_SCENE_SEEDS
      return {
        items,
        total: items.length,
        page: Number(searchParams?.page ?? 1),
        size: Number(searchParams?.size ?? 10),
      }
    }
    throw new Error(`Unexpected url: ${url}`)
  })

const renderWithProviders = (ui: React.ReactNode) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <App>{ui}</App>
    </QueryClientProvider>,
  )
}

describe('SeedPicker', () => {
  it('单选模式支持锁定状态与 scene/control 双 Tab 切换，选中确认后回显并可清除', async () => {
    const getJsonSpy = mockSeedApis()
    const onChangeSpy = vi.fn()
    const user = userEvent.setup()

    const ControlledSingle = () => {
      const [val, setVal] = useState<number | null>(null)
      return (
        <SeedPicker
          mode="single"
          projectId={1}
          dataTypeFilter="scene"
          statusFilter="registered"
          lockStatusFilter
          value={val}
          onChange={(nextId, nextSeed) => {
            setVal(nextId)
            onChangeSpy(nextId, nextSeed)
          }}
        />
      )
    }

    renderWithProviders(<ControlledSingle />)

    await user.click(screen.getByRole('button', { name: /选择种子/ }))

    // 确认弹窗请求了当前项目、data_type=scene 且锁定 status=registered
    expect(await screen.findByText('高速晴天段-01')).toBeInTheDocument()
    expect(screen.getByText('仅显示处理完成种子')).toBeInTheDocument()
    expect(getJsonSpy).toHaveBeenCalledWith(
      'v1/seeds',
      expect.anything(),
      expect.objectContaining({
        project_id: 1,
        data_type: 'scene',
        status: 'registered',
      }),
    )

    // 切换至 control Tab 并选择 control 种子
    await user.click(screen.getByRole('tab', { name: /control 数据/ }))
    expect(await screen.findByText('高速晴天段-01-control')).toBeInTheDocument()
    await user.click(screen.getByText('高速晴天段-01-control'))
    await user.click(screen.getByRole('button', { name: /确定选择/ }))

    expect(onChangeSpy).toHaveBeenCalledWith(
      901,
      expect.objectContaining({ id: 901, data_type: 'control' }),
    )
    expect(await screen.findByText('高速晴天段-01-control')).toBeInTheDocument()
    expect(screen.getByText('901')).toBeInTheDocument()
    expect(screen.getByText(/来源 scene：高速晴天段-01/)).toBeInTheDocument()

    // 点击清除
    await user.click(screen.getByRole('button', { name: /清\s*除/ }))
    expect(onChangeSpy).toHaveBeenLastCalledWith(null, null)
  })

  it('多选模式支持锁定数据形态、按数据集筛选、勾选多条并逐条移除', async () => {
    const getJsonSpy = mockSeedApis()
    const onChangeSpy = vi.fn()
    const user = userEvent.setup()

    const ControlledMultiple = () => {
      const [vals, setVals] = useState<number[]>([])
      return (
        <SeedPicker
          mode="multiple"
          projectId={1}
          dataTypeFilter="scene"
          lockDataTypeFilter
          value={vals}
          onChange={(nextIds, nextSeeds) => {
            setVals(nextIds)
            onChangeSpy(nextIds, nextSeeds)
          }}
        />
      )
    }

    renderWithProviders(<ControlledMultiple />)

    expect(screen.getByText(/仅限 scene 数据/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /选择种子/ }))
    expect(await screen.findByText('高速晴天段-01')).toBeInTheDocument()
    // 锁定形态后不展示 control Tab
    expect(screen.queryByRole('tab', { name: /control 数据/ })).not.toBeInTheDocument()

    // 点击左侧数据集筛选
    await user.click(screen.getByRole('button', { name: /城市道路种子集/ }))
    await waitFor(() => {
      expect(getJsonSpy).toHaveBeenCalledWith(
        'v1/seeds',
        expect.anything(),
        expect.objectContaining({ dataset_id: 101, data_type: 'scene' }),
      )
    })

    // 勾选两条种子并确认
    await user.click(screen.getByText('高速晴天段-01'))
    await user.click(screen.getByText('城市路口-傍晚-02'))
    await user.click(screen.getByRole('button', { name: /确定选择/ }))

    expect(onChangeSpy).toHaveBeenCalledWith(
      [801, 802],
      expect.arrayContaining([
        expect.objectContaining({ id: 801 }),
        expect.objectContaining({ id: 802 }),
      ]),
    )

    // 移除其中一条
    await user.click(screen.getByRole('button', { name: '移除种子 801' }))
    expect(onChangeSpy).toHaveBeenLastCalledWith([802], [expect.objectContaining({ id: 802 })])
  })
})
