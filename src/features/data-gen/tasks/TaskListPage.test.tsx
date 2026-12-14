import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { envelope, pagedSchema } from '@/api/common'
import type { ProjectOption } from '@/api/projects'
import type { GenTask, GenTaskStats } from '@/api/tasks'
import { taskSchema, taskStatsSchema } from '@/api/tasks'
import * as httpLib from '@/lib/http'
import { useAppStore } from '@/stores/app-store'
import { TaskListPage } from './TaskListPage'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    params,
    children,
    className,
  }: {
    to: string
    params?: Record<string, string>
    children: ReactNode
    className?: string
  }) => {
    const href = params
      ? Object.entries(params).reduce((acc, [key, value]) => acc.replace(`$${key}`, value), to)
      : to
    return (
      <a href={href} className={className}>
        {children}
      </a>
    )
  },
}))

const MOCK_PROJECTS: ProjectOption[] = [
  { id: 1, name: '城市道路数据项目', archived: false },
  { id: 2, name: '高速场景数据项目', archived: false },
]

const MOCK_STATS: GenTaskStats = {
  total: 248,
  queued: 6,
  queued_avg_wait_sec: 720,
  running: 17,
  completed: 213,
  failed_terminated: 12,
  archived: 34,
}

const MOCK_TASKS: GenTask[] = [
  {
    id: 3001,
    project_id: 1,
    name: '城市路口-雨天-批量生成-12',
    task_type: 'generation',
    status: 'running',
    pause_flag: false,
    awaiting_skip: false,
    risk_flag: false,
    priority: 'high',
    scene_id: 501,
    seed_id: null,
    plan_id: 11,
    dataset_id: 47,
    template_id: null,
    description: '雨天晚高峰批量生成任务',
    progress: 62,
    clip_total: 20,
    clip_done: 12,
    fail_rate: 0,
    fail_reason: null,
    created_by: 10,
    created_at: '2026-09-14T10:22:00Z',
    updated_at: '2026-09-14T11:00:00Z',
    started_at: '2026-09-14T10:31:00Z',
    finished_at: null,
  },
  {
    id: 3002,
    project_id: 1,
    name: '高速段-天气泛化-02',
    task_type: 'generalization',
    status: 'failed',
    pause_flag: false,
    awaiting_skip: false,
    risk_flag: true,
    priority: 'medium',
    scene_id: null,
    seed_id: 809,
    plan_id: null,
    dataset_id: 48,
    template_id: 3,
    description: null,
    progress: 35,
    clip_total: 10,
    clip_done: 3,
    fail_rate: 0.7,
    fail_reason: '渲染节点输出校验不通过',
    created_by: 11,
    created_at: '2026-09-15T20:11:00Z',
    updated_at: '2026-09-15T21:00:00Z',
    started_at: '2026-09-15T20:15:00Z',
    finished_at: '2026-09-15T20:45:00Z',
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
    if (url === 'v1/tasks/stats') return MOCK_STATS
    if (url === 'v1/tasks') {
      return {
        items: MOCK_TASKS,
        total: MOCK_TASKS.length,
        page: Number(searchParams?.page ?? 1),
        size: Number(searchParams?.size ?? 20),
      }
    }
    if (url === 'v1/projects/options') return MOCK_PROJECTS
    if (url === 'v1/users/options') {
      return {
        items: [
          { user_id: 10, username: 'li', full_name: '李工', department_name: '数据平台部' },
          { user_id: 11, username: 'wang', full_name: '王工', department_name: '算法研发部' },
        ],
        has_more: false,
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
        <TaskListPage />
      </App>
    </QueryClientProvider>,
  )
}

describe('TaskListPage', () => {
  it('可正确解析后端 GET /api/v1/tasks 与 /api/v1/tasks/stats 响应结构', () => {
    const listResponse = {
      data: {
        items: MOCK_TASKS,
        total: 2,
        page: 1,
        size: 20,
      },
      request_id: 'req-tasks-1',
    }
    const statsResponse = {
      data: MOCK_STATS,
      request_id: 'req-tasks-stats-1',
    }
    expect(envelope(pagedSchema(taskSchema)).parse(listResponse)).toEqual(listResponse.data)
    expect(envelope(taskStatsSchema).parse(statsResponse)).toEqual(statsResponse.data)
  })

  it('渲染顶部 6 项统计卡与任务列表表格，并展示详情跳转链接', async () => {
    const getJsonSpy = mockApis()

    renderPage()

    expect(screen.getByRole('heading', { name: '任务管理' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /新建任务/ })).toHaveAttribute(
      'href',
      '/data-gen/tasks/new',
    )

    // 顶部统计卡
    expect(await screen.findByText('248')).toBeInTheDocument()
    expect(screen.getByText('平均等待 12 分钟')).toBeInTheDocument()
    expect(screen.getByText('213')).toBeInTheDocument()
    expect(screen.getByText('34')).toBeInTheDocument()

    // 表格内容与业务 ID（不带 # 前缀）
    const taskLink = await screen.findByRole('link', { name: '城市路口-雨天-批量生成-12' })
    expect(taskLink).toHaveAttribute('href', '/data-gen/tasks/3001')
    expect(screen.getByText('3001')).toBeInTheDocument()
    expect(screen.getByText('场景 501')).toBeInTheDocument()
    expect(screen.getByText('种子 809')).toBeInTheDocument()
    expect(screen.getByText('渲染节点输出校验不通过')).toBeInTheDocument()
    expect(screen.getByText('高风险')).toBeInTheDocument()
    expect(screen.getByText('李工')).toBeInTheDocument()
    expect(screen.getByText('王工')).toBeInTheDocument()
    expect(screen.getAllByText('城市道路数据项目').length).toBeGreaterThan(0)

    expect(getJsonSpy).toHaveBeenCalledWith(
      'v1/tasks/stats',
      expect.anything(),
      expect.objectContaining({ project_id: 1 }),
    )
    expect(getJsonSpy).toHaveBeenCalledWith(
      'v1/tasks',
      expect.anything(),
      expect.objectContaining({ project_id: 1, page: 1, size: 20 }),
    )
  })

  it('支持按状态、任务类型、优先级、关键词筛选与重置', async () => {
    const getJsonSpy = mockApis()
    const user = userEvent.setup()

    renderPage()
    expect(await screen.findByText('城市路口-雨天-批量生成-12')).toBeInTheDocument()

    const statusSelect = screen.getByRole('combobox', { name: '状态' })
    await user.click(statusSelect)
    await user.click(await screen.findByTitle('已完成'))

    const typeSelect = screen.getByRole('combobox', { name: '任务类型' })
    await user.click(typeSelect)
    await user.click(await screen.findByTitle('泛化'))

    const prioritySelect = screen.getByRole('combobox', { name: '优先级' })
    await user.click(prioritySelect)
    await user.click(await screen.findByTitle('高'))

    const keywordInput = screen.getByPlaceholderText('任务名称 / ID')
    await user.type(keywordInput, '3001')

    await user.click(screen.getByRole('button', { name: /查\s*询/ }))

    await waitFor(() => {
      expect(getJsonSpy).toHaveBeenCalledWith(
        'v1/tasks',
        expect.anything(),
        expect.objectContaining({
          project_id: 1,
          status: 'completed',
          task_type: 'generalization',
          priority: 'high',
          keyword: '3001',
          page: 1,
          size: 20,
        }),
      )
    })

    await user.click(screen.getByRole('button', { name: /重\s*置/ }))

    await waitFor(() => {
      const taskCalls = getJsonSpy.mock.calls.filter(([url]) => url === 'v1/tasks')
      const lastParams = taskCalls[taskCalls.length - 1]?.[2]
      expect(lastParams).toMatchObject({
        project_id: 1,
        status: undefined,
        task_type: undefined,
        priority: undefined,
        created_by: undefined,
        keyword: undefined,
        page: 1,
        size: 20,
      })
    })
  })
})
