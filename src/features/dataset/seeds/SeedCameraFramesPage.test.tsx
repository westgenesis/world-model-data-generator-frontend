import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SeedFrameList, SeedOverview, SeedPreview } from '@/api/seeds'
import * as seedsApi from '@/api/seeds'
import * as httpLib from '@/lib/http'
import { SeedCameraFramesView } from './SeedCameraFramesPage'

const navigateMock = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  getRouteApi: () => ({
    useParams: () => ({ seedId: '1001' }),
    useSearch: () => ({ camera: undefined }),
  }),
  useNavigate: () => navigateMock,
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}))

const MOCK_OVERVIEW: SeedOverview = {
  seed_id: 1001,
  name: 'seed_20260812_cityrain_0047',
  data_type: 'scene',
  status: 'registered',
  project_name: '城市道路数据生产',
  created_by: '李工',
  created_at: '2026-08-12T14:22:00Z',
  basic: {
    dataset: { id: 10, name: '城市道路-雨天' },
    ingest_task: null,
    sensor_config: '6 路相机',
    calibration: null,
  },
  composition: {
    modality: { 图像: 6, fps: 10 },
    duration_sec: 10,
    frames: 100,
    fps: 10,
    resolution: '1920×1080',
    point_scale_per_frame: null,
    size_bytes: 1_048_576_000,
  },
  scene_tags: ['雨天'],
  preview: [],
  lidar_preview: null,
  call_stats: {
    reference_count: 0,
    gen_task_count: 0,
    gen_scene_count: 0,
    last_called_at: null,
  },
  lineage: { upstream: [], downstream: [] },
}

const MOCK_PREVIEWS: SeedPreview[] = [
  {
    camera: 'front_wide_120fov',
    first_ts: 1700000000000,
    first_key: 'seeds/1001/camera_front_wide_120fov/1700000000000.jpg',
  },
  {
    camera: 'cross_left_120fov',
    first_ts: 1700000000100,
    first_key: 'seeds/1001/camera_cross_left_120fov/1700000000100.jpg',
  },
]

const MOCK_FRONT_FRAMES: SeedFrameList = {
  seed_id: 1001,
  camera: 'front_wide_120fov',
  prefix: 'seeds/1001/camera_front_wide_120fov/',
  count: 2,
  frames: [
    {
      ts: 1700000000000,
      key: 'seeds/1001/camera_front_wide_120fov/1700000000000.jpg',
      size: 204_800,
    },
    {
      ts: 1700000000100,
      key: 'seeds/1001/camera_front_wide_120fov/1700000000100.jpg',
      size: 215_040,
    },
  ],
}

const MOCK_LEFT_FRAMES: SeedFrameList = {
  seed_id: 1001,
  camera: 'cross_left_120fov',
  prefix: 'seeds/1001/camera_cross_left_120fov/',
  count: 1,
  frames: [
    {
      ts: 1700000000100,
      key: 'seeds/1001/camera_cross_left_120fov/1700000000100.jpg',
      size: 198_656,
    },
  ],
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

  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: vi.fn(() => 'blob:mock-frame'),
    revokeObjectURL: vi.fn(),
  })
})

beforeEach(() => {
  vi.restoreAllMocks()
  navigateMock.mockReset()
})

const renderView = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <App>
        <SeedCameraFramesView seedId={1001} />
      </App>
    </QueryClientProvider>,
  )
}

describe('SeedCameraFramesView', () => {
  it('展示相机切换、首帧预览、帧索引控制条与完整帧清单表格，并支持切换相机与帧搜索', async () => {
    const getJsonSpy = vi.spyOn(httpLib, 'getJson').mockImplementation(async (url) => {
      if (url === 'v1/seeds/1001/overview') return MOCK_OVERVIEW
      if (url === 'v1/seeds/1001/preview') return MOCK_PREVIEWS
      if (url === 'v1/seeds/1001/scene/front_wide_120fov/frames') return MOCK_FRONT_FRAMES
      if (url === 'v1/seeds/1001/scene/cross_left_120fov/frames') return MOCK_LEFT_FRAMES
      throw new Error(`Unexpected url: ${url}`)
    })
    vi.spyOn(seedsApi, 'fetchSeedPreviewBlob').mockResolvedValue(
      new Blob(['mock-img'], { type: 'image/jpeg' }),
    )

    const user = userEvent.setup()
    renderView()

    expect(
      await screen.findByRole('heading', { name: /相机帧清单 · seed_20260812_cityrain_0047/ }),
    ).toBeInTheDocument()

    // 默认命中第一个相机并展示帧索引 1 / 2
    expect(await screen.findByText('1 / 2')).toBeInTheDocument()
    expect(screen.getByText('seeds/1001/camera_front_wide_120fov/')).toBeInTheDocument()

    // 点击「下一帧」切换到 2 / 2
    await user.click(screen.getByRole('button', { name: /下一帧/ }))
    expect(screen.getByText('2 / 2')).toBeInTheDocument()

    // 在下方帧清单表格按时间戳搜索
    const searchInput = screen.getByPlaceholderText('搜索帧序号 / 时间戳 / 对象 Key')
    await user.type(searchInput, '1700000000100')
    expect(
      screen.queryByText('seeds/1001/camera_front_wide_120fov/1700000000000.jpg'),
    ).not.toBeInTheDocument()

    // 切换相机视角为左前侧视
    await user.click(screen.getByRole('tab', { name: /左前侧视 120°/ }))
    await waitFor(() => {
      expect(getJsonSpy).toHaveBeenCalledWith(
        'v1/seeds/1001/scene/cross_left_120fov/frames',
        expect.anything(),
      )
    })
    expect(await screen.findByText('1 / 1')).toBeInTheDocument()
  })
})
