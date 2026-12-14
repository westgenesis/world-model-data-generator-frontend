import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { useState } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Dataset } from '@/api/datasets'
import type { Seed } from '@/api/seeds'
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

const MOCK_SEEDS: Seed[] = [
  {
    id: 801,
    name: '高速晴天段-01',
    project_id: 1,
    source_ref: '{"entry_scene":"minio://seeds/801/entry.json"}',
    size_bytes: 512 * 1024 * 1024,
    duration_sec: 15,
    frames: 450,
    tags: ['高速', '晴天'],
    lineage: null,
    pose_ts_check: null,
    task_id: null,
    status: 'registered',
    data_type: 'real_vehicle',
    created_at: '2026-09-10T10:00:00Z',
    updated_at: '2026-09-10T10:00:00Z',
  },
  {
    id: 802,
    name: '城市路口-傍晚-02',
    project_id: 1,
    source_ref: '{"entry_scene":"minio://seeds/802/entry.json"}',
    size_bytes: 640 * 1024 * 1024,
    duration_sec: 20,
    frames: 600,
    tags: ['路口', '傍晚'],
    lineage: null,
    pose_ts_check: null,
    task_id: null,
    status: 'registered',
    data_type: 'real_vehicle',
    created_at: '2026-09-11T10:00:00Z',
    updated_at: '2026-09-11T10:00:00Z',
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
      return {
        items: MOCK_SEEDS,
        total: MOCK_SEEDS.length,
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
  it('单选模式支持按项目与已注册状态筛选种子，选中确认后回显并可清除', async () => {
    const getJsonSpy = mockSeedApis()
    const onChangeSpy = vi.fn()
    const user = userEvent.setup()

    const ControlledSingle = () => {
      const [val, setVal] = useState<number | null>(null)
      return (
        <SeedPicker
          mode="single"
          projectId={1}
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

    // 确认弹窗请求了当前项目且锁定 status = registered
    expect(await screen.findByText('高速晴天段-01')).toBeInTheDocument()
    expect(screen.getByText('仅显示已注册种子')).toBeInTheDocument()
    expect(getJsonSpy).toHaveBeenCalledWith(
      'v1/seeds',
      expect.anything(),
      expect.objectContaining({
        project_id: 1,
        status: 'registered',
      }),
    )

    // 单选第一条并确认
    await user.click(screen.getByText('高速晴天段-01'))
    await user.click(screen.getByRole('button', { name: /确定选择/ }))

    expect(onChangeSpy).toHaveBeenCalledWith(801, expect.objectContaining({ id: 801 }))
    expect(await screen.findByText('高速晴天段-01')).toBeInTheDocument()
    expect(screen.getByText('801')).toBeInTheDocument()

    // 点击清除
    await user.click(screen.getByRole('button', { name: /清\s*除/ }))
    expect(onChangeSpy).toHaveBeenLastCalledWith(null, null)
  })

  it('多选模式支持勾选多条种子、按数据集筛选并逐条移除', async () => {
    const getJsonSpy = mockSeedApis()
    const onChangeSpy = vi.fn()
    const user = userEvent.setup()

    const ControlledMultiple = () => {
      const [vals, setVals] = useState<number[]>([])
      return (
        <SeedPicker
          mode="multiple"
          projectId={1}
          value={vals}
          onChange={(nextIds, nextSeeds) => {
            setVals(nextIds)
            onChangeSpy(nextIds, nextSeeds)
          }}
        />
      )
    }

    renderWithProviders(<ControlledMultiple />)

    await user.click(screen.getByRole('button', { name: /选择种子/ }))
    expect(await screen.findByText('高速晴天段-01')).toBeInTheDocument()

    // 点击左侧数据集筛选
    await user.click(screen.getByRole('button', { name: /城市道路种子集/ }))
    await waitFor(() => {
      expect(getJsonSpy).toHaveBeenCalledWith(
        'v1/seeds',
        expect.anything(),
        expect.objectContaining({ dataset_id: 101 }),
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
