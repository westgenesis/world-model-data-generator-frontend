import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { envelope } from '@/api/common'
import type { GenTaskDetail } from '@/api/tasks'
import { taskDetailSchema } from '@/api/tasks'
import * as httpLib from '@/lib/http'
import { TaskDetailView } from './TaskDetailPage'

vi.mock('@tanstack/react-router', () => ({
  getRouteApi: () => ({ useParams: () => ({ taskId: '3001' }) }),
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}))

const MOCK_DETAIL: GenTaskDetail = {
  task: {
    id: 3001,
    project_id: 1,
    name: '高速段-雨夜泛化-05',
    task_type: 'generalization',
    status: 'failed',
    pause_flag: false,
    awaiting_skip: false,
    risk_flag: true,
    priority: 'high',
    scene_id: null,
    seed_id: 809,
    plan_id: 12,
    dataset_id: 47,
    template_id: null,
    description: '针对高速出口雨夜场景做外观泛化',
    progress: 50,
    clip_total: 2,
    clip_done: 1,
    fail_rate: 0.5,
    fail_reason: '第 2 行渲染超时',
    created_by: 10,
    created_at: '2026-09-14T10:00:00Z',
    updated_at: '2026-09-14T10:40:00Z',
    started_at: '2026-09-14T10:10:00Z',
    finished_at: '2026-09-14T10:40:00Z',
  },
  config_rows: [
    {
      id: 9001,
      task_id: 3001,
      seq: 1,
      scene_id: 501,
      env_param: null,
      resolution: '720',
      appearance: {
        time_of_day: 'night',
        weather: 'rain',
        intensity: 0.8,
        geographic_setting: 'China',
        captions: {
          cam_front: 'Wet asphalt highway with overhead street lamps.',
          cam_back: 'Distant headlights on multi-lane highway.',
        },
      },
      generate_point_cloud: true,
      request_id: 'render-req-001',
      clip_count: 1,
      clip_id: 70001,
      status: 'done',
      created_at: '2026-09-14T10:00:00Z',
    },
  ],
  freeze_snapshot: {
    task_type: 'generalization',
    seed_id: 809,
    dataset_id: 47,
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
})

const renderDetail = (taskId = 3001) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <App>
        <TaskDetailView taskId={taskId} />
      </App>
    </QueryClientProvider>,
  )
}

describe('TaskDetailView', () => {
  it('可正确解析后端 GET /api/v1/tasks/{task_id} 响应结构', () => {
    const response = {
      data: MOCK_DETAIL,
      request_id: 'req-task-detail-1',
    }
    expect(envelope(taskDetailSchema).parse(response)).toEqual(MOCK_DETAIL)
  })

  it('渲染任务详情头部、概览进度及配置快照页签', async () => {
    vi.spyOn(httpLib, 'getJson').mockImplementation(async (url) => {
      if (url === 'v1/tasks/3001') return MOCK_DETAIL
      if (url === 'v1/projects/options') {
        return [{ id: 1, name: '城市道路数据项目', archived: false }]
      }
      if (url === 'v1/users/options') {
        return {
          items: [{ user_id: 10, username: 'li', full_name: '李工', department_name: null }],
          has_more: false,
        }
      }
      throw new Error(`Unexpected url: ${url}`)
    })

    const user = userEvent.setup()
    renderDetail(3001)

    // 头部与失败原因
    expect(await screen.findByRole('heading', { name: '高速段-雨夜泛化-05' })).toBeInTheDocument()
    expect(screen.getByText('第 2 行渲染超时')).toBeInTheDocument()
    expect(screen.getByText('高风险')).toBeInTheDocument()
    expect(screen.getAllByText('城市道路数据项目').length).toBeGreaterThan(0)
    expect(screen.getAllByText('李工').length).toBeGreaterThan(0)

    // 概览页签核心信息
    expect(screen.getByText('30 分钟')).toBeInTheDocument()
    expect(screen.getByText('47')).toBeInTheDocument()

    // 切换至配置快照页签
    await user.click(screen.getByRole('tab', { name: /任务配置（快照）/ }))

    expect(await screen.findByText('配置行明细')).toBeInTheDocument()
    expect(screen.getByText('720p')).toBeInTheDocument()
    expect(screen.getByText('夜间')).toBeInTheDocument()
    expect(screen.getByText('雨天')).toBeInTheDocument()
    expect(screen.getByText('强度 0.8')).toBeInTheDocument()
    expect(screen.getByText('中国')).toBeInTheDocument()
    expect(screen.getByText('2 路视角描述')).toBeInTheDocument()
    expect(screen.getByText('70001')).toBeInTheDocument()
    expect(screen.getByText('render-req-001')).toBeInTheDocument()

    // 展开查看相机视角描述
    const expandButton = screen.getByRole('button', { name: /展开行|Expand row/i })
    await user.click(expandButton)
    expect(
      await screen.findByText('Wet asphalt highway with overhead street lamps.'),
    ).toBeInTheDocument()

    // 冻结配置快照 JSON
    expect(screen.getByText(/"seed_id": 809/)).toBeInTheDocument()
  })

  it('非法任务 ID 展示 404 状态页', () => {
    renderDetail(Number.NaN)
    expect(screen.getByText('任务不存在')).toBeInTheDocument()
  })
})
