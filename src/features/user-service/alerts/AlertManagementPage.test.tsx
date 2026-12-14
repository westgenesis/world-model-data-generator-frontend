import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { StrictMode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import type { AlertStatistics } from '@/api/alerts'
import * as alertsApi from '@/api/alerts'
import {
  ALERTS_QUERY_KEY,
  alertStatisticsSchema,
  alertStrategySummarySchema,
  alertTypeInfoSchema,
} from '@/api/alerts'
import { envelope } from '@/api/common'
import { projectMemberOptionQueryOptions } from '@/api/project-members'
import { projectOptionSchema, projectOptionsQueryOptions } from '@/api/projects'
import { USERS_QUERY_KEY } from '@/api/users'
import { AlertManagementPage } from './AlertManagementPage'
import {
  MOCK_ALERT_PROJECT_OPTIONS,
  MOCK_ALERT_RECORDS_PAGE,
  MOCK_ALERT_STATISTICS_RESPONSE,
  MOCK_ALERT_STRATEGIES,
  MOCK_ALERT_STRATEGY_DETAIL,
  MOCK_ALERT_TYPES,
} from './test-fixtures'

const MOCK_STATISTICS_RESPONSE = MOCK_ALERT_STATISTICS_RESPONSE
const MOCK_PROJECT_OPTIONS = MOCK_ALERT_PROJECT_OPTIONS
const MOCK_STRATEGIES = MOCK_ALERT_STRATEGIES
const MOCK_STRATEGY_DETAIL = MOCK_ALERT_STRATEGY_DETAIL

const MOCK_PROJECT_MEMBERS_PAGE = {
  items: [
    {
      user_id: 10,
      full_name: '项目成员甲',
      username: 'member_a',
      data_range: 'all' as const,
      joined_at: '2026-12-01T08:00:00Z',
      expired_at: null,
      description: null,
      last_login_at: null,
    },
  ],
  total: 1,
  page: 1,
  size: 100,
}

const MOCK_USERS_OPTION_PAGE = {
  items: [
    { user_id: 1, username: 'admin', full_name: '管理员', department_name: '平台运维部' },
    { user_id: 2, username: 'ops', full_name: '值班员', department_name: '平台运维部' },
  ],
  has_more: false,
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

const createQueryClient = (
  stats: AlertStatistics = MOCK_STATISTICS_RESPONSE.data,
  withDetail = true,
) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  queryClient.setQueryData([...ALERTS_QUERY_KEY, 'statistics'], stats)
  queryClient.setQueryData([...ALERTS_QUERY_KEY, 'types'], MOCK_ALERT_TYPES)
  queryClient.setQueryData([...ALERTS_QUERY_KEY, 'strategies', 'list', {}], MOCK_STRATEGIES)
  queryClient.setQueryData(
    [
      ...ALERTS_QUERY_KEY,
      'records',
      'list',
      {
        level: undefined,
        status: undefined,
        handling: undefined,
        type_code: undefined,
        strategy_id: undefined,
        project_id: undefined,
        start: undefined,
        end: undefined,
        page: 1,
        pageSize: 20,
      },
    ],
    MOCK_ALERT_RECORDS_PAGE,
  )
  if (withDetail) {
    queryClient.setQueryData(
      [...ALERTS_QUERY_KEY, 'strategies', 'detail', 101],
      MOCK_STRATEGY_DETAIL,
    )
  }
  queryClient.setQueryData(projectOptionsQueryOptions.queryKey, MOCK_PROJECT_OPTIONS)
  queryClient.setQueryData(
    projectMemberOptionQueryOptions(12, '', 100).queryKey,
    MOCK_PROJECT_MEMBERS_PAGE,
  )
  queryClient.setQueryData([...USERS_QUERY_KEY, 'option', '', 50], MOCK_USERS_OPTION_PAGE)
  return queryClient
}

const renderAlertPage = (stats: AlertStatistics = MOCK_STATISTICS_RESPONSE.data) => {
  const queryClient = createQueryClient(stats)
  return render(
    <QueryClientProvider client={queryClient}>
      <App>
        <AlertManagementPage />
      </App>
    </QueryClientProvider>,
  )
}

describe('AlertManagementPage', () => {
  it('可解析统计、项目选项、内置类型与策略列表响应结构', () => {
    expect(envelope(alertStatisticsSchema).parse(MOCK_STATISTICS_RESPONSE)).toEqual(
      MOCK_STATISTICS_RESPONSE.data,
    )
    expect(
      envelope(z.array(projectOptionSchema)).parse({
        data: MOCK_PROJECT_OPTIONS,
        request_id: 'req-project-options',
      }),
    ).toEqual(MOCK_PROJECT_OPTIONS)
    expect(
      envelope(z.array(alertTypeInfoSchema)).parse({
        data: MOCK_ALERT_TYPES,
        request_id: 'req-types',
      }),
    ).toEqual(MOCK_ALERT_TYPES)
    expect(
      envelope(z.array(alertStrategySummarySchema)).parse({
        data: MOCK_STRATEGIES,
        request_id: 'req-strategies',
      }),
    ).toEqual(MOCK_STRATEGIES)
  })

  it('渲染顶部统计卡片、策略列表（含所属项目列）及页签切换', async () => {
    const user = userEvent.setup()
    renderAlertPage()

    expect(screen.getByRole('heading', { name: '告警与通知管理' })).toBeInTheDocument()
    expect(screen.getByText('启用策略')).toBeInTheDocument()
    expect(screen.getByText('共 8 条 · 停用 2 条')).toBeInTheDocument()

    // 策略形态筛选项已移除
    expect(screen.queryByText('策略形态')).not.toBeInTheDocument()

    // 告警策略列表渲染（含所属项目）
    expect(screen.getByText('平台安全基线策略')).toBeInTheDocument()
    expect(screen.getByText('邮件（1 个时段）')).toBeInTheDocument()
    expect(screen.getByText('自动驾驶项目告警策略')).toBeInTheDocument()
    expect(screen.getByText('自动驾驶雨雾场景合成')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: '触发记录' }))
    expect(await screen.findByText('存储空间使用率超过 90%')).toBeInTheDocument()
    expect(screen.getByText('任务执行已终止')).toBeInTheDocument()

    expect(screen.queryByRole('tab', { name: '通知配置' })).not.toBeInTheDocument()
  })

  it('支持新增平台告警策略并自定义比较方式与阈值参数、支持恢复默认', async () => {
    const createSpy = vi
      .spyOn(alertsApi, 'createAlertStrategy')
      .mockResolvedValue(MOCK_STRATEGY_DETAIL)

    const user = userEvent.setup()
    renderAlertPage()

    await user.click(screen.getByRole('button', { name: /新增告警策略/ }))

    const nameInput = await screen.findByLabelText('策略名称')
    await user.type(nameInput, '新建平台策略')

    // 平台级不展示所属项目选择器
    expect(screen.queryByLabelText('所属项目')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /添加规则/ }))

    // 选择内置告警规则
    const ruleSelect = screen.getByRole('combobox', { name: '规则类型' })
    await user.click(ruleSelect)
    const option = await screen.findByTitle('系统存储空间不足（system）')
    await user.click(option)

    // 默认参数回填校验
    expect(await screen.findByText('默认参数')).toBeInTheDocument()
    const thresholdInput = screen.getByRole('spinbutton', { name: /告警阈值/ })
    expect(thresholdInput).toHaveValue('90')

    // 修改阈值后出现「恢复默认」，点击可重置为默认值 90
    await user.clear(thresholdInput)
    await user.type(thresholdInput, '80')
    const resetBtn = await screen.findByRole('button', { name: /恢复默认/ })
    await user.click(resetBtn)
    expect(thresholdInput).toHaveValue('90')
    expect(screen.getByText('默认参数')).toBeInTheDocument()

    // 切换比较方式为 >=，修改阈值为 85
    const operatorSelect = screen.getByRole('combobox', { name: /比较方式/ })
    await user.click(operatorSelect)
    await user.click(await screen.findByTitle('大于等于'))

    await user.clear(thresholdInput)
    await user.type(thresholdInput, '85')

    await user.click(screen.getByRole('button', { name: /创\s*建/ }))

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1)
    })

    const submittedInput = createSpy.mock.calls[0]?.[0]
    expect(submittedInput).toEqual({
      name: '新建平台策略',
      description: null,
      scope: 'platform',
      project_id: null,
      channel_settings: {
        inapp: { enabled: true, windows: [] },
        email: { enabled: false, windows: [] },
      },
      receiver_ids: [],
      rules: [
        {
          type_code: 'system.storage_high',
          params: { operator: '>=', threshold: 85 },
        },
      ],
    })
    // 确保规则项只包含 type_code 与 params 两个字段
    expect(Object.keys(submittedInput?.rules[0] ?? {}).sort()).toEqual(['params', 'type_code'])
  })

  it('新增项目级策略时必选项目、通知接收人限定为项目成员，并支持状态多选与校验', async () => {
    const createSpy = vi
      .spyOn(alertsApi, 'createAlertStrategy')
      .mockResolvedValue(MOCK_STRATEGY_DETAIL)

    const user = userEvent.setup()
    renderAlertPage()

    await user.click(screen.getByRole('button', { name: /新增告警策略/ }))

    const nameInput = await screen.findByLabelText('策略名称')
    await user.type(nameInput, '项目任务状态策略')

    // 切换为项目级：展示所属项目必选项，未选项目前禁用通知接收人
    await user.click(screen.getByRole('radio', { name: '项目级' }))
    const projectSelect = await screen.findByRole('combobox', { name: '所属项目' })
    expect(projectSelect).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: '通知接收人' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: /添加规则/ }))

    const ruleSelect = screen.getByRole('combobox', { name: '规则类型' })
    await user.click(ruleSelect)
    await user.click(await screen.findByTitle('任务状态变更（task）'))

    // 展示触发状态复选框与对应的告警级别标签
    const completedCheckbox = await screen.findByRole('checkbox', { name: /已完成/ })
    const failedCheckbox = screen.getByRole('checkbox', { name: /失败/ })
    const terminatedCheckbox = screen.getByRole('checkbox', { name: /已终止/ })
    expect(completedCheckbox).toBeChecked()
    expect(failedCheckbox).toBeChecked()
    expect(terminatedCheckbox).toBeChecked()
    expect(screen.getByText('任务所有节点执行成功')).toBeInTheDocument()

    // 未选项目直接提交应拦截并提示选择所属项目
    await user.click(screen.getByRole('button', { name: /创\s*建/ }))
    expect(await screen.findByText('请选择所属项目')).toBeInTheDocument()
    expect(createSpy).not.toHaveBeenCalled()

    // 选择项目后，通知接收人启用并仅加载该项目成员
    await user.click(projectSelect)
    const projectDropdownOption = (await screen.findAllByTitle('自动驾驶雨雾场景合成')).find((el) =>
      el.classList.contains('ant-select-item-option'),
    )
    expect(projectDropdownOption).toBeDefined()
    await user.click(projectDropdownOption!)

    const receiverSelect = screen.getByRole('combobox', { name: '通知接收人' })
    expect(receiverSelect).not.toBeDisabled()
    await user.click(receiverSelect)
    await user.click(await screen.findByTitle('项目成员甲（member_a）'))

    // 全部取消勾选触发状态后提交应拦截并提示错误
    await user.click(completedCheckbox)
    await user.click(failedCheckbox)
    await user.click(terminatedCheckbox)
    await user.click(screen.getByRole('button', { name: /创\s*建/ }))

    expect(await screen.findByText('请至少选择一项触发状态')).toBeInTheDocument()
    expect(createSpy).not.toHaveBeenCalled()

    // 重新勾选「失败」与「已终止」后错误自动清除并可正常提交
    await user.click(failedCheckbox)
    await waitFor(() => {
      expect(screen.queryByText('请至少选择一项触发状态')).not.toBeInTheDocument()
    })
    await user.click(terminatedCheckbox)

    await user.click(screen.getByRole('button', { name: /创\s*建/ }))

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: '项目任务状态策略',
          scope: 'project',
          project_id: 12,
          receiver_ids: [10],
          rules: [
            {
              type_code: 'task.state_changed',
              params: { states: ['failed', 'terminated'] },
            },
          ],
        }),
      )
    })
  })

  it('详情晚于抽屉打开返回时仍能回显策略规则及自定义参数', async () => {
    const queryClient = createQueryClient(MOCK_STATISTICS_RESPONSE.data, false)

    const user = userEvent.setup()
    render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <App>
            <AlertManagementPage />
          </App>
        </QueryClientProvider>
      </StrictMode>,
    )

    const firstRow = screen.getByText('平台安全基线策略').closest('tr')
    await user.click(within(firstRow!).getByRole('button', { name: '编辑' }))
    expect(await screen.findByLabelText('策略名称')).toHaveValue('平台安全基线策略')

    // 模拟详情接口在表单挂载之后才返回（带秒的时段也需正常解析）
    queryClient.setQueryData([...ALERTS_QUERY_KEY, 'strategies', 'detail', 101], {
      ...MOCK_STRATEGY_DETAIL,
      channel_settings: {
        inapp: { enabled: true, windows: [] },
        email: {
          enabled: true,
          windows: [{ weekdays: [1, 2], start: '09:00:00', end: '18:00:00' }],
        },
      },
    })

    expect(await screen.findByText('规则 #1')).toBeInTheDocument()
    expect(await screen.findByRole('spinbutton', { name: /告警阈值/ })).toHaveValue('85')
    expect(screen.getByText('系统存储空间不足（system）')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByLabelText('开始时间')).toHaveValue('09:00')
    })
  })

  it('编辑关闭后再新增时不会残留上一条策略的值', async () => {
    const user = userEvent.setup()
    renderAlertPage()

    const firstRow = screen.getByText('平台安全基线策略').closest('tr')
    await user.click(within(firstRow!).getByRole('button', { name: '编辑' }))
    expect(await screen.findByLabelText('策略名称')).toHaveValue('平台安全基线策略')

    await user.click(screen.getByRole('button', { name: /取\s*消/ }))
    await waitFor(() => {
      expect(screen.queryByLabelText('策略名称')).not.toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: /新增告警策略/ }))
    expect(await screen.findByLabelText('策略名称')).toHaveValue('')
    expect(screen.queryByText('邮件可接收时段')).not.toBeInTheDocument()
    expect(screen.queryByText('规则 #1')).not.toBeInTheDocument()
  })

  it('支持编辑规则阈值校验、保存修改与删除告警策略', async () => {
    const updateSpy = vi
      .spyOn(alertsApi, 'updateAlertStrategy')
      .mockResolvedValue(MOCK_STRATEGY_DETAIL)
    const deleteSpy = vi.spyOn(alertsApi, 'deleteAlertStrategy').mockResolvedValue()

    const user = userEvent.setup()
    renderAlertPage()

    const firstRow = screen.getByText('平台安全基线策略').closest('tr')
    expect(firstRow).not.toBeNull()

    // 编辑策略（编辑表单不包含策略状态切换控件，仅在列表操作列启停）
    await user.click(within(firstRow!).getByRole('button', { name: '编辑' }))
    const nameInput = await screen.findByLabelText('策略名称')
    expect(nameInput).toHaveValue('平台安全基线策略')
    expect(screen.queryByLabelText('策略状态')).not.toBeInTheDocument()

    const thresholdInput = await screen.findByRole('spinbutton', { name: /告警阈值/ })
    expect(thresholdInput).toHaveValue('85')

    // 清空阈值后提交应提示必填校验，重新输入有效值后正常保存
    await user.clear(thresholdInput)
    await user.click(screen.getByRole('button', { name: /保\s*存/ }))
    expect(await screen.findByText('请输入告警阈值')).toBeInTheDocument()
    expect(updateSpy).not.toHaveBeenCalled()

    await user.type(thresholdInput, '75')
    await user.clear(nameInput)
    await user.type(nameInput, '平台安全基线策略-已修改')
    await user.click(screen.getByRole('button', { name: /保\s*存/ }))

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        101,
        expect.objectContaining({
          name: '平台安全基线策略-已修改',
          rules: [
            {
              type_code: 'system.storage_high',
              params: { operator: '>=', threshold: 75 },
            },
          ],
        }),
      )
      expect(updateSpy.mock.calls[0]?.[1]).not.toHaveProperty('enabled')
    })

    // 删除策略
    await user.click(within(firstRow!).getByRole('button', { name: '删除' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /删\s*除/ }))

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(101)
    })
  })
})
