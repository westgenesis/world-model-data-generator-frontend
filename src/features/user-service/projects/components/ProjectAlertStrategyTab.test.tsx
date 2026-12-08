import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AlertStrategyItem } from '@/api/alerts'
import * as alertsApi from '@/api/alerts'
import {
  ALERTS_QUERY_KEY,
  alertStrategyItemSchema,
  projectAlertStrategyQueryOptions,
} from '@/api/alerts'
import { envelope } from '@/api/common'
import { projectMemberOptionQueryOptions } from '@/api/project-members'
import type { Project } from '@/api/projects'
import { MOCK_ALERT_TYPES } from '@/features/user-service/alerts/test-fixtures'
import { ProjectAlertStrategyTab } from './ProjectAlertStrategyTab'

const MOCK_PROJECT: Project = {
  id: 12,
  code: 'PRJ-0012',
  name: '自动驾驶雨雾场景合成',
  description: '雨雾恶劣天气场景数据生产项目',
  status: 'active',
  owner_id: 1,
  owner_name: '管理员',
  visibility: 'member',
  storage_ref_tb: 10,
  gpu_ref_hours: 500,
  member_count: 6,
  created_at: '2026-12-01T08:00:00Z',
  updated_at: '2026-12-03T10:00:00Z',
}

const MOCK_PROJECT_STRATEGY: AlertStrategyItem = {
  strategy_id: 301,
  name: '自动驾驶项目运行策略',
  description: '项目专属告警策略配置',
  scope: 'project',
  scope_label: '项目级',
  project_id: 12,
  project_name: '自动驾驶雨雾场景合成',
  channel_settings: {
    inapp: { enabled: true, windows: [] },
    email: {
      enabled: true,
      windows: [{ weekdays: [1, 2, 3, 4, 5], start: '09:00', end: '18:00' }],
    },
  },
  receiver_ids: [10],
  version: 2,
  enabled: true,
  created_by: 1,
  created_at: '2026-12-02T09:00:00Z',
  updated_at: '2026-12-03T11:20:00Z',
  rules: [
    {
      rule_id: 701,
      type_code: 'task.state_changed',
      level: 'urgent',
      level_label: '紧急',
      params: { states: ['failed', 'terminated'] },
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
})

beforeEach(() => {
  vi.restoreAllMocks()
})

/**
 * 渲染项目告警策略配置页签并预置查询缓存
 * @param initialStrategy - 当前项目已配置策略（null 表示尚未配置）
 */
const renderStrategyTab = (initialStrategy: AlertStrategyItem | null) => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity },
    },
  })

  queryClient.setQueryData(
    projectAlertStrategyQueryOptions(MOCK_PROJECT.id).queryKey,
    initialStrategy,
  )
  queryClient.setQueryData([...ALERTS_QUERY_KEY, 'types'], MOCK_ALERT_TYPES)
  queryClient.setQueryData(projectMemberOptionQueryOptions(MOCK_PROJECT.id, '', 100).queryKey, {
    items: [
      {
        user_id: 10,
        full_name: '项目成员甲',
        username: 'member_a',
        data_range: 'all',
        joined_at: '2026-12-01T08:00:00Z',
        expired_at: null,
        description: null,
        last_login_at: null,
      },
      {
        user_id: 11,
        full_name: '项目成员乙',
        username: 'member_b',
        data_range: 'seed_synth',
        joined_at: '2026-12-01T08:00:00Z',
        expired_at: null,
        description: null,
        last_login_at: null,
      },
    ],
    total: 2,
    page: 1,
    size: 100,
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <App>
        <ProjectAlertStrategyTab project={MOCK_PROJECT} />
      </App>
    </QueryClientProvider>,
  )
}

describe('ProjectAlertStrategyTab', () => {
  it('可解析项目当前策略（含空值）响应', () => {
    expect(
      envelope(alertStrategyItemSchema.nullable()).parse({
        data: null,
        request_id: 'req-empty',
      }),
    ).toBeNull()
    expect(
      envelope(alertStrategyItemSchema.nullable()).parse({
        data: MOCK_PROJECT_STRATEGY,
        request_id: 'req-configured',
      }),
    ).toEqual(MOCK_PROJECT_STRATEGY)
  })

  it('未配置策略时走项目级新增逻辑，固定当前项目并限定项目成员接收人', async () => {
    const createSpy = vi
      .spyOn(alertsApi, 'createAlertStrategy')
      .mockResolvedValue({ ...MOCK_PROJECT_STRATEGY, version: 1 })

    const user = userEvent.setup()
    renderStrategyTab(null)

    expect(screen.getByRole('heading', { name: '配置项目告警策略' })).toBeInTheDocument()
    // 隐藏生效范围与项目选择器，直接限定为当前项目
    expect(screen.queryByRole('radio', { name: '平台级' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('所属项目')).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('策略名称'), '雨雾项目新建策略')
    await user.click(screen.getByRole('button', { name: '任务状态变更' }))

    // 接收人限定为当前项目成员
    const receiverSelect = screen.getByRole('combobox', { name: '通知接收人' })
    await user.click(receiverSelect)
    await user.click(await screen.findByTitle('项目成员甲（member_a）'))

    await user.click(screen.getByRole('button', { name: /创建告警策略/ }))

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith({
        name: '雨雾项目新建策略',
        description: null,
        scope: 'project',
        project_id: 12,
        channel_settings: {
          inapp: { enabled: true, windows: [] },
          email: { enabled: false, windows: [] },
        },
        receiver_ids: [10],
        rules: [
          {
            type_code: 'task.state_changed',
            params: { states: ['completed', 'failed', 'terminated'] },
          },
        ],
      })
    })

    // 创建成功后自动切入已配置详情与编辑态
    expect(await screen.findByRole('heading', { name: '自动驾驶项目运行策略' })).toBeInTheDocument()
    expect(screen.getByText('v1')).toBeInTheDocument()
    expect(screen.getByLabelText('策略名称')).toHaveValue('自动驾驶项目运行策略')
  })

  it('已配置策略时回显详情与复用表单，支持修改策略本身并调用 updateAlertStrategy', async () => {
    const updatedStrategy: AlertStrategyItem = {
      ...MOCK_PROJECT_STRATEGY,
      name: '雨雾项目自定义告警策略',
      version: 3,
    }
    const updateSpy = vi.spyOn(alertsApi, 'updateAlertStrategy').mockResolvedValue(updatedStrategy)

    const user = userEvent.setup()
    renderStrategyTab(MOCK_PROJECT_STRATEGY)

    expect(screen.getByRole('heading', { name: '自动驾驶项目运行策略' })).toBeInTheDocument()
    expect(screen.getByText('v2')).toBeInTheDocument()
    expect(screen.getByText('通知接收人')).toBeInTheDocument()
    expect(screen.queryByLabelText('策略状态')).not.toBeInTheDocument()

    const nameInput = screen.getByLabelText('策略名称')
    expect(nameInput).toHaveValue('自动驾驶项目运行策略')

    await user.clear(nameInput)
    await user.type(nameInput, '雨雾项目自定义告警策略')

    // 勾选规则参数中的「已完成」触发状态
    await user.click(screen.getByRole('checkbox', { name: /已完成/ }))

    await user.click(screen.getByRole('button', { name: /保存策略配置/ }))

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        301,
        expect.objectContaining({
          name: '雨雾项目自定义告警策略',
          receiver_ids: [10],
          rules: [
            {
              type_code: 'task.state_changed',
              params: { states: ['completed', 'failed', 'terminated'] },
            },
          ],
        }),
      )
      expect(updateSpy.mock.calls[0]?.[1]).not.toHaveProperty('enabled')
    })

    expect(await screen.findByText('v3')).toBeInTheDocument()
  })

  it('支持停用并再次启用项目告警策略', async () => {
    const disabledStrategy: AlertStrategyItem = { ...MOCK_PROJECT_STRATEGY, enabled: false }
    const updateSpy = vi
      .spyOn(alertsApi, 'updateAlertStrategy')
      .mockImplementation((_strategyId, input) =>
        Promise.resolve(input.enabled === false ? disabledStrategy : MOCK_PROJECT_STRATEGY),
      )

    const user = userEvent.setup()
    renderStrategyTab(MOCK_PROJECT_STRATEGY)

    await user.click(screen.getByRole('button', { name: /停用策略/ }))

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(301, { enabled: false })
    })

    // 停用成功后状态标签与操作按钮同步切换
    expect(await screen.findByRole('button', { name: /启用策略/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /启用策略/ }))

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(301, { enabled: true })
    })

    expect(await screen.findByRole('button', { name: /停用策略/ })).toBeInTheDocument()
  })
})
