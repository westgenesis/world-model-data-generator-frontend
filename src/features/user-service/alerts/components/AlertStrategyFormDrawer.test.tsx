import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AlertStrategyItem, AlertStrategySummary } from '@/api/alerts'
import * as alertsApi from '@/api/alerts'
import { ALERTS_QUERY_KEY } from '@/api/alerts'
import { USERS_QUERY_KEY } from '@/api/users'
import { MOCK_ALERT_TYPES } from '../test-fixtures'
import { AlertStrategyFormDrawer } from './AlertStrategyFormDrawer'

const MOCK_STRATEGY_SUMMARY: AlertStrategySummary = {
  strategy_id: 101,
  name: '平台安全基线策略',
  description: '监控系统存储空间与运行水位',
  scope: 'platform',
  scope_label: '平台级',
  is_template: false,
  project_id: null,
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

  it('编辑态不提供策略状态修改开关，关闭所有渠道时展示提示且项目策略模板隐藏通知接收人', async () => {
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

    // 编辑项目策略模板时不渲染通知接收人
    renderDrawer({
      ...MOCK_STRATEGY_SUMMARY,
      strategy_id: 102,
      name: '标准项目模板',
      scope: 'project',
      scope_label: '项目级',
      is_template: true,
      receiver_ids: [],
    })
    expect(await screen.findByText('项目策略模板')).toBeInTheDocument()
    expect(screen.queryByText('通知接收人')).not.toBeInTheDocument()
  })
})
