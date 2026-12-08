import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AlertStrategyItem, AlertStrategySummary } from '@/api/alerts'
import * as alertsApi from '@/api/alerts'
import { ALERTS_QUERY_KEY } from '@/api/alerts'
import { projectMemberOptionQueryOptions } from '@/api/project-members'
import { projectOptionsQueryOptions } from '@/api/projects'
import { USERS_QUERY_KEY } from '@/api/users'
import { MOCK_ALERT_TYPES } from '../test-fixtures'
import { AlertStrategyFormDrawer } from './AlertStrategyFormDrawer'

const MOCK_STRATEGY_SUMMARY: AlertStrategySummary = {
  strategy_id: 101,
  name: '平台安全基线策略',
  description: '监控系统存储空间与运行水位',
  scope: 'platform',
  scope_label: '平台级',
  project_id: null,
  project_name: null,
  channel_settings: {
    inapp: { enabled: true, windows: [] },
    email: { enabled: false, windows: [] },
  },
  receiver_ids: [1],
  version: 3,
  enabled: true,
  created_by: 1,
  created_at: '2026-12-01T08:00:00Z',
  updated_at: '2026-12-02T10:30:00Z',
}

const MOCK_STRATEGY_DETAIL: AlertStrategyItem = {
  ...MOCK_STRATEGY_SUMMARY,
  rules: [
    {
      rule_id: 501,
      type_code: 'system.storage_high',
      level: 'important',
      level_label: '重要',
      params: { operator: '>=', threshold: 85 },
    },
  ],
}

const MOCK_PROJECT_STRATEGY_SUMMARY: AlertStrategySummary = {
  strategy_id: 102,
  name: '自动驾驶项目告警策略',
  description: '项目任务告警',
  scope: 'project',
  scope_label: '项目级',
  project_id: 12,
  project_name: '自动驾驶雨雾场景合成',
  channel_settings: {
    inapp: { enabled: true, windows: [] },
    email: { enabled: false, windows: [] },
  },
  receiver_ids: [10],
  version: 2,
  enabled: true,
  created_by: 1,
  created_at: '2026-12-01T08:00:00Z',
  updated_at: '2026-12-02T10:30:00Z',
}

const MOCK_PROJECT_STRATEGY_DETAIL: AlertStrategyItem = {
  ...MOCK_PROJECT_STRATEGY_SUMMARY,
  rules: [
    {
      rule_id: 502,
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

const renderDrawer = (strategy?: AlertStrategySummary, onClose = vi.fn()) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  queryClient.setQueryData([...ALERTS_QUERY_KEY, 'types'], MOCK_ALERT_TYPES)
  queryClient.setQueryData([...ALERTS_QUERY_KEY, 'strategies', 'detail', 101], MOCK_STRATEGY_DETAIL)
  queryClient.setQueryData(
    [...ALERTS_QUERY_KEY, 'strategies', 'detail', 102],
    MOCK_PROJECT_STRATEGY_DETAIL,
  )
  queryClient.setQueryData(projectOptionsQueryOptions.queryKey, [
    { id: 12, name: '自动驾驶雨雾场景合成', archived: false },
    { id: 13, name: '高速变道仿真项目', archived: false },
  ])
  queryClient.setQueryData(projectMemberOptionQueryOptions(12, '', 100).queryKey, {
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
    ],
    total: 1,
    page: 1,
    size: 100,
  })
  queryClient.setQueryData(projectMemberOptionQueryOptions(13, '', 100).queryKey, {
    items: [
      {
        user_id: 20,
        full_name: '项目成员乙',
        username: 'member_b',
        data_range: 'all',
        joined_at: '2026-12-01T08:00:00Z',
        expired_at: null,
        description: null,
        last_login_at: null,
      },
    ],
    total: 1,
    page: 1,
    size: 100,
  })
  queryClient.setQueryData([...USERS_QUERY_KEY, 'option', '', 50], {
    items: [{ user_id: 1, username: 'admin', full_name: '管理员', department_name: '平台运维部' }],
    has_more: false,
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <App>
        <AlertStrategyFormDrawer open strategy={strategy} onClose={onClose} />
      </App>
    </QueryClientProvider>,
  )
}

describe('AlertStrategyFormDrawer', () => {
  it('支持空状态一键快选规则、规则折叠摘要预览与邮件时段星期胶囊配置', async () => {
    const createSpy = vi
      .spyOn(alertsApi, 'createAlertStrategy')
      .mockResolvedValue(MOCK_STRATEGY_DETAIL)

    const user = userEvent.setup()
    renderDrawer()

    await user.type(await screen.findByLabelText('策略名称'), '快捷配置告警策略')

    // 空状态直接点选内置规则胶囊快速添加并回填默认参数
    await user.click(screen.getByRole('button', { name: '系统存储空间不足' }))
    expect(await screen.findByText('当前值 > 90% 时触发')).toBeInTheDocument()

    // 收起规则卡片后仍展示单条触发条件摘要，且不丢失表单值
    await user.click(screen.getByRole('button', { name: '收起规则 1' }))
    expect(screen.getByRole('button', { name: '展开规则 1' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(screen.getByText('当前值 > 90% 时触发')).toBeInTheDocument()

    // 开启邮件通知并使用「+ 工作日 09:00–18:00」与星期胶囊配置接收窗口
    await user.click(screen.getByRole('switch', { name: '邮件通知' }))
    await user.click(await screen.findByRole('button', { name: '+ 工作日 09:00–18:00' }))
    await user.click(screen.getByRole('checkbox', { name: '周六' }))

    await user.click(screen.getByRole('button', { name: /创\s*建/ }))

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: '快捷配置告警策略',
          scope: 'platform',
          project_id: null,
          channel_settings: {
            inapp: { enabled: true, windows: [] },
            email: {
              enabled: true,
              windows: [{ weekdays: [1, 2, 3, 4, 5, 6], start: '09:00', end: '18:00' }],
            },
          },
          rules: [
            {
              type_code: 'system.storage_high',
              params: { operator: '>', threshold: 90 },
            },
          ],
        }),
      )
    })
  })

  it('编辑态不提供策略状态修改开关，关闭所有渠道时展示提示且项目级策略限定该项目成员接收人', async () => {
    const updateSpy = vi
      .spyOn(alertsApi, 'updateAlertStrategy')
      .mockResolvedValue(MOCK_STRATEGY_DETAIL)

    const user = userEvent.setup()
    const { unmount } = renderDrawer(MOCK_STRATEGY_SUMMARY)

    expect(await screen.findByText('平台运行策略')).toBeInTheDocument()
    expect(screen.getByText('生效范围创建后不可修改')).toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: '策略状态' })).not.toBeInTheDocument()
    expect(screen.getByText('通知接收人')).toBeInTheDocument()

    // 关闭站内信通知触发无通知渠道提示
    await user.click(screen.getByRole('switch', { name: '站内信通知' }))

    expect(
      screen.getByText(
        '当前已关闭所有通知渠道：告警触发后仍会写入触发记录，但不会向接收人发送消息。',
      ),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /保\s*存/ }))

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        101,
        expect.objectContaining({
          channel_settings: {
            inapp: { enabled: false, windows: [] },
            email: { enabled: false, windows: [] },
          },
        }),
      )
      expect(updateSpy.mock.calls[0]?.[1]).not.toHaveProperty('enabled')
    })

    unmount()

    // 编辑项目级策略时展示所属项目并限制通知接收人为该项目成员
    renderDrawer(MOCK_PROJECT_STRATEGY_SUMMARY)
    expect(await screen.findByText('所属项目：自动驾驶雨雾场景合成')).toBeInTheDocument()
    expect(screen.getByText('生效范围与所属项目创建后不可修改')).toBeInTheDocument()
    expect(screen.getByText('通知接收人')).toBeInTheDocument()

    const receiverSelect = screen.getByRole('combobox', { name: '通知接收人' })
    await user.click(receiverSelect)
    expect(await screen.findByTitle('项目成员甲（member_a）')).toBeInTheDocument()
  })

  it('新建项目级策略切换所属项目时自动清空已选通知接收人并刷新可选项目成员', async () => {
    const user = userEvent.setup()
    renderDrawer()

    await user.click(screen.getByRole('radio', { name: '项目级' }))
    const projectSelect = await screen.findByRole('combobox', { name: '所属项目' })
    await user.click(projectSelect)
    await user.click(await screen.findByTitle('自动驾驶雨雾场景合成'))

    const receiverSelect = screen.getByRole('combobox', { name: '通知接收人' })
    await user.click(receiverSelect)
    await user.click(await screen.findByTitle('项目成员甲（member_a）'))
    expect(screen.getByText(/当前已选 1 人/)).toBeInTheDocument()

    // 切换到另一个项目后已选接收人清空，下拉切换为新项目成员
    await user.click(projectSelect)
    await user.click(await screen.findByTitle('高速变道仿真项目'))
    expect(screen.queryByText(/当前已选 1 人/)).not.toBeInTheDocument()

    const nextReceiverSelect = screen.getByRole('combobox', { name: '通知接收人' })
    await user.click(nextReceiverSelect)
    expect(await screen.findByTitle('项目成员乙（member_b）')).toBeInTheDocument()
  })
})
