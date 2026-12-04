import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import type { AlertStrategyItem, AlertStrategyOption } from '@/api/alerts'
import * as alertsApi from '@/api/alerts'
import {
  ALERTS_QUERY_KEY,
  alertStrategyDetailQueryOptions,
  alertStrategyItemSchema,
  alertStrategyOptionSchema,
  alertStrategyTemplatesQueryOptions,
  projectAlertStrategyQueryOptions,
} from '@/api/alerts'
import { envelope } from '@/api/common'
import type { Project } from '@/api/projects'
import { USERS_QUERY_KEY } from '@/api/users'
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

const MOCK_TEMPLATES: AlertStrategyOption[] = [
  {
    strategy_id: 201,
    name: '标准项目告警模板',
    description: '适用于常规数据生产项目的任务与质检状态监控',
  },
  {
    strategy_id: 202,
    name: '高敏质检项目模板',
    description: '覆盖全部任务异常与真值质检复核提醒，开启邮件通知',
  },
]

const MOCK_TEMPLATE_201_DETAIL: AlertStrategyItem = {
  strategy_id: 201,
  name: '标准项目告警模板',
  description: '适用于常规数据生产项目的任务与质检状态监控',
  scope: 'project',
  scope_label: '项目级',
  is_template: true,
  project_id: null,
  channel_settings: {
    inapp: { enabled: true, windows: [] },
    email: { enabled: false, windows: [] },
  },
  receiver_ids: [],
  version: 1,
  enabled: true,
  created_by: 1,
  created_at: '2026-12-01T09:00:00Z',
  updated_at: '2026-12-01T09:00:00Z',
  rules: [
    {
      rule_id: 601,
      type_code: 'task.state_changed',
      level: 'urgent',
      level_label: '紧急',
      params: { states: ['failed', 'terminated'] },
    },
  ],
}

const MOCK_PROJECT_STRATEGY: AlertStrategyItem = {
  strategy_id: 301,
  name: '自动驾驶项目运行策略',
  description: '项目专属告警策略配置',
  scope: 'project',
  scope_label: '项目级',
  is_template: false,
  project_id: 12,
  channel_settings: {
    inapp: { enabled: true, windows: [] },
    email: {
      enabled: true,
      windows: [{ weekdays: [1, 2, 3, 4, 5], start: '09:00', end: '18:00' }],
    },
  },
  receiver_ids: [1],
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
  queryClient.setQueryData(alertStrategyTemplatesQueryOptions.queryKey, MOCK_TEMPLATES)
  queryClient.setQueryData([...ALERTS_QUERY_KEY, 'types'], MOCK_ALERT_TYPES)
  queryClient.setQueryData(alertStrategyDetailQueryOptions(201).queryKey, MOCK_TEMPLATE_201_DETAIL)
  queryClient.setQueryData(alertStrategyDetailQueryOptions(202).queryKey, {
    ...MOCK_TEMPLATE_201_DETAIL,
    strategy_id: 202,
    name: '高敏质检项目模板',
  })
  queryClient.setQueryData([...USERS_QUERY_KEY, 'option', '', 50], {
    items: [
      { user_id: 1, username: 'admin', full_name: '管理员', department_name: '平台运维部' },
      { user_id: 2, username: 'ops', full_name: '值班员', department_name: '平台运维部' },
    ],
    has_more: false,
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
  it('可解析项目当前策略（含空值）与策略模板列表响应', () => {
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
    expect(
      envelope(z.array(alertStrategyOptionSchema)).parse({
        data: MOCK_TEMPLATES,
        request_id: 'req-templates',
      }),
    ).toEqual(MOCK_TEMPLATES)
  })

  it('未配置策略时展示模板列表，选择模板并应用后进入策略详情与配置编辑页', async () => {
    const copySpy = vi
      .spyOn(alertsApi, 'copyAlertStrategyToProject')
      .mockResolvedValue(MOCK_PROJECT_STRATEGY)

    const user = userEvent.setup()
    renderStrategyTab(null)

    expect(screen.getByRole('heading', { name: '为项目选择告警策略模板' })).toBeInTheDocument()
    expect(screen.getByText('标准项目告警模板')).toBeInTheDocument()
    expect(screen.getByText('高敏质检项目模板')).toBeInTheDocument()

    // 切换选中第二个模板
    await user.click(screen.getByText('高敏质检项目模板'))
    await user.click(screen.getByRole('button', { name: /应用所选模板/ }))

    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledWith(202, { project_id: 12 })
    })

    // 应用成功后自动进入已配置策略详情与编辑态
    expect(await screen.findByRole('heading', { name: '自动驾驶项目运行策略' })).toBeInTheDocument()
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
    // 项目运行时策略仍支持配置通知接收人，且编辑表单不包含策略状态切换控件
    expect(screen.getByText('通知接收人')).toBeInTheDocument()
    expect(screen.queryByLabelText('策略状态')).not.toBeInTheDocument()
    // 已配置的项目策略不再提供重新选择模板或重置修改的入口
    expect(screen.queryByRole('button', { name: /重新选择策略模板/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /重置修改/ })).not.toBeInTheDocument()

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
          receiver_ids: [1],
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
