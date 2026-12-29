import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { App } from 'antd'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { envelope } from '@/api/common'
import type { SeedDetail, SeedOverview } from '@/api/seeds'
import { seedOverviewSchema } from '@/api/seeds'
import * as httpLib from '@/lib/http'
import { SeedDetailView } from './SeedDetailPage'

vi.mock('@tanstack/react-router', () => ({
  getRouteApi: () => ({ useParams: () => ({ seedId: '1001' }) }),
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}))

const MOCK_SCENE_OVERVIEW: SeedOverview = {
  seed_id: 1001,
  name: 'seed_20260812_cityrain_0047',
  data_type: 'scene',
  status: 'registered',
  project_name: '城市道路数据生产',
  created_by: '李工',
  created_at: '2026-08-12T14:22:00Z',
  basic: {
    dataset: { id: 10, name: '城市道路-雨天' },
    ingest_task: {
      job_id: 'ING-20260812-0031',
      name: '雨天城区采集包',
      status: 'succeeded',
      source_ref: 'raw/nuscenes_shanghai_0312.zip',
    },
    sensor_config: '6 路相机 + 128 线激光雷达 + GNSS/IMU',
    calibration: { camera_intrinsics: 6, camera_to_vehicle: 6, total: 12 },
  },
  composition: {
    modality: { 图像: 6, 点云: true, GNSS: true, 标定: true, fps: 10, pointScale: 184000 },
    duration_sec: 167,
    frames: 1670,
    fps: 10,
    resolution: '1920×1080',
    point_scale_per_frame: '约 18.4 万点/帧',
    size_bytes: 33_715_493_274,
  },
  scene_tags: ['雨天', '城市道路', '长尾-行人横穿'],
  preview: [
    {
      camera: 'front_wide_120fov',
      first_ts: 1700000000000,
      first_url: 'https://minio.example.com/seeds/1001/camera_front_wide_120fov/1700000000000.jpg',
    },
    {
      camera: 'cross_left_120fov',
      first_ts: null,
      first_url: null,
    },
  ],
  lidar_preview: {
    camera: 'lidar',
    first_ts: 1700000000000,
    first_url: 'https://minio.example.com/seeds/1001/lidar/1700000000000.pcd',
  },
  call_stats: {
    reference_count: 23,
    gen_task_count: 18,
    gen_scene_count: 5,
    last_called_at: '2026-09-03T10:00:00Z',
  },
  lineage: {
    upstream: ['raw/nuscenes_shanghai_0312.zip', 'ING-20260812-0031'],
    downstream: ['3 条切片产物', '18 个生成任务'],
  },
}

const MOCK_CONTROL_OVERVIEW: SeedOverview = {
  ...MOCK_SCENE_OVERVIEW,
  seed_id: 2001,
  name: 'seed_20260812_cityrain_0047-control',
  data_type: 'control',
  preview: [],
  lidar_preview: null,
}

const MOCK_CONTROL_DETAIL: SeedDetail = {
  data_type: 'control',
  id: 2001,
  name: 'seed_20260812_cityrain_0047-control',
  project_id: 1,
  dataset_id: 10,
  source_ref: null,
  modality: null,
  size_bytes: null,
  duration_sec: null,
  frames: null,
  tags: ['雨天'],
  lineage: { source_seed_id: 1001 },
  parent_seed_id: null,
  task_id: null,
  status: 'registered',
  updated_at: '2026-09-04T09:15:00Z',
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
    createObjectURL: vi.fn(() => 'blob:mock-preview'),
    revokeObjectURL: vi.fn(),
  })
})

beforeEach(() => {
  vi.restoreAllMocks()
})

const renderView = (seedId: number) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <App>
        <SeedDetailView seedId={seedId} />
      </App>
    </QueryClientProvider>,
  )
}

describe('SeedDetailView', () => {
  it('渲染 scene 种子详情六卡（基础信息、数据构成、场景标签、首帧预览、调用统计、血缘追踪）', async () => {
    vi.spyOn(httpLib, 'getJson').mockImplementation(async (url) => {
      if (url === 'v1/seeds/1001/overview') return MOCK_SCENE_OVERVIEW
      throw new Error(`Unexpected url: ${url}`)
    })

    renderView(1001)

    expect(
      await screen.findByRole('heading', { name: 'seed_20260812_cityrain_0047' }),
    ).toBeInTheDocument()
    expect(screen.getByText('1001')).toBeInTheDocument()
    expect(screen.getByText('雨天城区采集包')).toBeInTheDocument()
    expect(screen.getByText('ING-20260812-0031')).toBeInTheDocument()
    expect(screen.getByText('12 份（相机内参 6 份 · 相机外参 6 份）')).toBeInTheDocument()
    expect(screen.getByText('1,670 帧 @ 10 fps')).toBeInTheDocument()
    expect(screen.getByText('约 18.4 万点/帧')).toBeInTheDocument()
    expect(screen.queryByText(/pointScale/)).not.toBeInTheDocument()
    expect(screen.getByText('长尾-行人横穿')).toBeInTheDocument()
    expect(screen.getByText('正前广角 120°')).toBeInTheDocument()
    expect(screen.getByText('点云首帧（BEV 预览源）')).toBeInTheDocument()
    expect(screen.getByText('23')).toBeInTheDocument()
    expect(screen.getByText('18')).toBeInTheDocument()
    expect(screen.getByText(/3 条切片产物/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /查看相机帧清单/ })).toBeInTheDocument()
  })

  it('seedOverviewSchema 正确解析后端新版 first_url 与可选字段响应', () => {
    const parsed = envelope(seedOverviewSchema).parse({
      data: {
        seed_id: 33,
        name: null,
        data_type: 'scene',
        status: 'registered',
        project_name: '测试项目',
        created_by: 'admin',
        created_at: '2026-12-29T07:08:31',
        basic: {
          dataset: { id: 39, name: '夜间道路测试' },
          ingest_task: {
            job_id: 'seed-92f6a50a',
            name: null,
            status: 'failed',
            source_ref: 'minio://wm-ds-dev/ingest/scene_per_20260917150703_28_3_new.zip',
          },
          sensor_config: '6 路相机 + 激光雷达 + 真值标注',
          calibration: null,
        },
        composition: {
          modality: {
            标签: 1,
            fps: 10.0,
            标定: 1,
            点云: 1,
            图像: 6,
            GNSS: 0,
            道路线: 1,
            pointScale: 251668,
          },
          duration_sec: 9.9,
          frames: 100,
          fps: 10.0,
          resolution: null,
          point_scale_per_frame: '约25.2万点/帧',
          size_bytes: null,
        },
        scene_tags: [],
        preview: [{ camera: 'front_wide_120fov', first_ts: null, first_url: null }],
        lidar_preview: null,
        call_stats: {
          reference_count: 0,
          gen_task_count: 0,
          gen_scene_count: 0,
          last_called_at: null,
        },
        lineage: {
          upstream: ['源原始资产：wm-ds-dev/ingest/scene_per_20260917150703_28_3_new.zip'],
          downstream: [],
        },
      },
      request_id: '0a1b9d994e894cc5a562d9d4e46e2a29',
    })

    expect(parsed.seed_id).toBe(33)
    expect(parsed.preview[0]?.first_url).toBeNull()
    expect(parsed.basic.ingest_task?.name).toBeNull()
  })

  it('control 种子在详情页高亮展示来源 scene 片段跳转并优雅降级首帧预览', async () => {
    vi.spyOn(httpLib, 'getJson').mockImplementation(async (url) => {
      if (url === 'v1/seeds/2001/overview') return MOCK_CONTROL_OVERVIEW
      if (url === 'v1/seeds/2001') return MOCK_CONTROL_DETAIL
      throw new Error(`Unexpected url: ${url}`)
    })

    renderView(2001)

    expect(
      await screen.findByRole('heading', { name: 'seed_20260812_cityrain_0047-control' }),
    ).toBeInTheDocument()
    expect(screen.getByText('当前为 control 数据片段')).toBeInTheDocument()
    expect(await screen.findByText(/查看来源 scene 片段（ID 1001）/)).toBeInTheDocument()
    expect(screen.getByText('control 片段暂无图像首帧预览')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /查看相机帧清单/ })).not.toBeInTheDocument()
  })
})
