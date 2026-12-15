import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Dataset } from '@/api/datasets'
import type { ProjectOption } from '@/api/projects'
import type { SeedOverview, SeedScene } from '@/api/seeds'
import * as httpLib from '@/lib/http'
import { useAppStore } from '@/stores/app-store'
import { TaskCreatePage } from './TaskCreatePage'

const navigateMock = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
  useNavigate: () => navigateMock,
}))

const MOCK_PROJECTS: ProjectOption[] = [
  { id: 1, name: '城市道路数据项目', archived: false },
  { id: 2, name: '高速场景数据项目', archived: false },
  { id: 3, name: '历史归档项目', archived: true },
]

const MOCK_SYNTHETIC_DATASETS: Dataset[] = [
  {
    id: 47,
    project_id: 1,
    name: '城市道路-泛化合成集',
    type: 'synthetic',
    description: '泛化产出入库目标集',
    state: 'enabled',
    member_count: 120,
    size_bytes: 1024 * 1024 * 512,
    created_by: 10,
    created_at: '2026-09-01T10:00:00Z',
    updated_at: '2026-09-01T10:00:00Z',
  },
]

const MOCK_SEED_DATASETS: Dataset[] = [
  {
    id: 101,
    project_id: 1,
    name: '城市道路种子集',
    type: 'seed',
    description: '实车采集种子集',
    state: 'enabled',
    member_count: 1,
    size_bytes: 1024 * 1024 * 1024,
    created_by: 10,
    created_at: '2026-09-01T10:00:00Z',
    updated_at: '2026-09-01T10:00:00Z',
  },
]

const MOCK_SEEDS: SeedScene[] = [
  {
    data_type: 'scene',
    id: 809,
    name: '高速晴天段-v1',
    project_name: '城市道路数据项目',
    modality: { 图像: 6, 点云: true, fps: 30 },
    duration_sec: 18,
    frames: 540,
    status: 'registered',
    tags: ['高速', '晴天'],
    slice_count: 0,
    reference_count: 4,
    updated_at: '2026-09-10T10:00:00Z',
  },
]

const MOCK_OVERVIEW: SeedOverview = {
  seed_id: 809,
  name: '高速晴天段-v1',
  data_type: 'scene',
  status: 'registered',
  project_name: '城市道路数据项目',
  created_by: '李工',
  created_at: '2026-09-10T09:00:00Z',
  basic: {
    dataset: { id: 101, name: '城市道路种子集' },
    ingest_task: { job_id: 'ING-001', status: 'succeeded', source_ref: 'minio://raw/809.zip' },
    sensor_config: '6 路相机 + 激光雷达 + GNSS/IMU',
    calibration: { camera_intrinsics: 6, camera_to_vehicle: 6, total: 12 },
  },
  composition: {
    modality: { 图像: 6, 点云: true, fps: 30 },
    duration_sec: 18,
    frames: 540,
    fps: 30,
    resolution: '1920×1080',
    point_scale_per_frame: '约 18.4 万点/帧',
    size_bytes: 800 * 1024 * 1024,
  },
  scene_tags: ['高速', '晴天'],
  preview: [],
  lidar_preview: null,
  call_stats: {
    reference_count: 4,
    gen_task_count: 3,
    gen_scene_count: 1,
    last_called_at: '2026-09-11T10:00:00Z',
  },
  lineage: {
    upstream: ['raw/809.zip'],
    downstream: ['3 个生成任务'],
  },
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

beforeEach(() => {
  vi.restoreAllMocks()
  navigateMock.mockReset()
  useAppStore.setState({ currentProjectId: '1' })
})

const mockApis = () => {
  const getJsonSpy = vi
    .spyOn(httpLib, 'getJson')
    .mockImplementation(async (url, _schema, searchParams) => {
      if (url === 'v1/projects/options') return MOCK_PROJECTS
      if (url === 'v1/datasets') {
        const list =
          searchParams?.type === 'synthetic' ? MOCK_SYNTHETIC_DATASETS : MOCK_SEED_DATASETS
        return { items: list, total: list.length, page: 1, size: 200 }
      }
      if (url === 'v1/seeds') {
        return { items: MOCK_SEEDS, total: MOCK_SEEDS.length, page: 1, size: 10 }
      }
      if (url === 'v1/seeds/809/overview') {
        return MOCK_OVERVIEW
      }
      throw new Error(`Unexpected GET url: ${url}`)
    })

  const sendJsonSpy = vi.spyOn(httpLib, 'sendJson').mockImplementation(async (method, url) => {
    if (method === 'post' && url === 'v1/tasks') {
      return { task_id: 5008, status: 'queued' }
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
        <TaskCreatePage />
      </App>
    </QueryClientProvider>,
  )
}

describe('TaskCreatePage', () => {
  it('完成 4 步引导式增强泛化任务创建：选类型 → 基础信息 → 种子概览与配置行 → 确认提交并跳转详情页', async () => {
    const { getJsonSpy, sendJsonSpy } = mockApis()
    const user = userEvent.setup()

    renderPage()

    // Step 1：同时展示「增强泛化」（可选）与「场景生成」（置灰禁用）
    expect(screen.getByRole('heading', { name: '新建任务' })).toBeInTheDocument()
    const genCard = screen.getByRole('radio', { name: /增强泛化/ })
    expect(genCard).toHaveAttribute('aria-checked', 'true')
    const sceneGenCard = screen.getByRole('radio', { name: /场景生成/ })
    expect(sceneGenCard).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByText('暂未开放')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /下一步：基础信息/ }))

    // Step 2：基础信息，目标数据集限定 project_id + synthetic + enabled
    expect(await screen.findByRole('heading', { name: '配置基础信息' })).toBeInTheDocument()
    await waitFor(() => {
      expect(getJsonSpy).toHaveBeenCalledWith(
        'v1/datasets',
        expect.anything(),
        expect.objectContaining({
          project_id: 1,
          type: 'synthetic',
          state: 'enabled',
        }),
      )
    })

    await user.type(screen.getByLabelText('任务名称'), '高速晴天段-雨夜泛化-01')

    // 选择高优先级
    await user.click(screen.getByText('高优先级'))

    // 选择目标数据集
    const datasetSelect = screen.getByRole('combobox', { name: '目标数据集' })
    await user.click(datasetSelect)
    await user.click(await screen.findByText(/城市道路-泛化合成集/))

    await user.type(screen.getByLabelText('任务描述'), '雨夜场景增强泛化测试')

    await user.click(screen.getByRole('button', { name: /下一步：泛化配置/ }))

    // Step 3：增强泛化配置 —— 未选种子时拦截并提示
    expect(await screen.findByRole('heading', { name: '增强泛化配置' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /下一步：确认与提交/ }))
    expect(
      await screen.findByText('请先选择 1 个已处理完成的种子片段作为泛化输入'),
    ).toBeInTheDocument()

    // 通过 SeedPicker 选择已处理完成种子
    await user.click(screen.getByRole('button', { name: '选择种子' }))
    expect(await screen.findByText('高速晴天段-v1')).toBeInTheDocument()
    await user.click(screen.getByText('高速晴天段-v1'))
    await user.click(screen.getByRole('button', { name: /确定选择/ }))

    // 自动拉取精简种子概览卡（展示归属数据集、分辨率与传感器配置）
    expect(await screen.findByText('城市道路种子集')).toBeInTheDocument()
    expect(screen.getByText('6 路相机 + 激光雷达 + GNSS/IMU')).toBeInTheDocument()
    expect(screen.getByText('1920×1080 · 800 MB')).toBeInTheDocument()

    // 调整第 1 行外观参数（全部分辨率开放、默认 720；切换为 1080、夜间、雨天、欧洲）
    await user.click(screen.getByText('1080p (1920×1080)'))
    await user.click(screen.getByText('夜间'))
    await user.click(screen.getByText('雨天'))
    await user.click(screen.getByText('欧洲'))

    // 6 路视角描述未填写时点击下一步应拦截并提示
    await user.click(screen.getByRole('button', { name: /下一步：确认与提交/ }))
    expect(
      await screen.findByText(/配置行 1 参数不完整：请输入「正前广角 120°」视角英文描述/),
    ).toBeInTheDocument()

    // 填写 6 路固定相机视角英文描述
    const captionInputs: Array<[string, string, string]> = [
      [
        'camera_front_wide_120fov',
        '正前广角 120°',
        'Multi-lane urban expressway ahead with vehicles.',
      ],
      [
        'camera_cross_left_120fov',
        '左前侧视 120°',
        'Left adjacent lane with guardrail and passing sedan.',
      ],
      [
        'camera_cross_right_120fov',
        '右前侧视 120°',
        'Right emergency lane and roadside concrete barrier.',
      ],
      ['camera_rear_left_70fov', '左后侧视 70°', 'Rear-left approaching SUV in outer lane.'],
      [
        'camera_rear_tele_30fov',
        '正后长焦 30°',
        'Distant trailing traffic along straight highway.',
      ],
      ['camera_rear_right_70fov', '右后侧视 70°', 'Rear-right curb and empty acceleration ramp.'],
    ]

    const expectedCaptions = Object.fromEntries(
      captionInputs.map(([key, _label, text]) => [key, text]),
    )

    for (const [cameraKey, label, text] of captionInputs) {
      expect(screen.getByText(cameraKey)).toBeInTheDocument()
      fireEvent.change(screen.getByLabelText(`配置行 1 ${label}`), { target: { value: text } })
    }

    // 复制配置行 1 → 共 2 行（保留已填的 6 路描述）
    await user.click(screen.getByRole('button', { name: '复制配置行 1' }))
    expect(screen.getByText('共 2 行 · 预计产出 2 个片段')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /下一步：确认与提交/ }))

    // Step 4：确认与提交
    expect(await screen.findByRole('heading', { name: '确认与提交' })).toBeInTheDocument()
    expect(screen.getByText('高速晴天段-雨夜泛化-01')).toBeInTheDocument()
    expect(screen.getByText(/本次将提交 1 个增强泛化任务，共 2 条配置行/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /确认并提交任务/ }))

    await waitFor(() => {
      expect(sendJsonSpy).toHaveBeenCalledWith(
        'post',
        'v1/tasks',
        {
          name: '高速晴天段-雨夜泛化-01',
          project_id: 1,
          task_type: 'generalization',
          priority: 'high',
          dataset_id: 47,
          scene_id: null,
          description: '雨夜场景增强泛化测试',
          seed_id: 809,
          config_rows: [
            {
              resolution: '1080',
              generate_point_cloud: true,
              clip_count: 1,
              appearance: {
                time_of_day: 'night',
                weather: 'rain',
                intensity: 0.5,
                geographic_setting: 'Europe',
                captions: expectedCaptions,
              },
            },
            {
              resolution: '1080',
              generate_point_cloud: true,
              clip_count: 1,
              appearance: {
                time_of_day: 'night',
                weather: 'rain',
                intensity: 0.5,
                geographic_setting: 'Europe',
                captions: expectedCaptions,
              },
            },
          ],
        },
        expect.anything(),
      )
    })

    // 提交成功后跳转到新建任务的详情页
    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith({
        to: '/data-gen/tasks/$taskId',
        params: { taskId: '5008' },
      })
    })
  })
})
