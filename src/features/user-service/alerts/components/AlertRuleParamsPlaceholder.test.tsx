import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Form } from 'antd'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { normalizeAlertParamFields, validateAlertRuleParams } from '@/api/alerts'
import { MOCK_ALERT_TYPES } from '../test-fixtures'
import { AlertRuleParamsPlaceholder } from './AlertRuleParamsPlaceholder'

const TASK_STATE_TYPE = MOCK_ALERT_TYPES[0]!
const QC_STATE_TYPE = MOCK_ALERT_TYPES[1]!
const STORAGE_HIGH_TYPE = MOCK_ALERT_TYPES[2]!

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

describe('AlertRuleParamsPlaceholder', () => {
  it('按 /api/v1/alerts/types 的 param_schema 正确解析控件类型与单位后缀', () => {
    const taskFields = normalizeAlertParamFields(TASK_STATE_TYPE)
    expect(taskFields).toHaveLength(1)
    expect(taskFields[0]).toMatchObject({
      key: 'states',
      kind: 'multi_select',
      label: '触发状态',
      required: true,
      minItems: 1,
    })

    const qcFields = normalizeAlertParamFields(QC_STATE_TYPE)
    expect(qcFields[0]?.options.map((o) => o.value)).toEqual([
      'inspection_completed',
      'review_assigned',
      'truth_check_failed',
    ])

    const storageFields = normalizeAlertParamFields(STORAGE_HIGH_TYPE)
    expect(storageFields).toEqual([
      expect.objectContaining({
        key: 'operator',
        kind: 'select',
        label: '比较方式',
      }),
      expect.objectContaining({
        key: 'threshold',
        kind: 'number',
        label: '告警阈值',
        unit: '%',
      }),
    ])
  })

  it('未选规则与无参数规则分别渲染对应说明状态', () => {
    const { rerender } = render(<AlertRuleParamsPlaceholder />)
    expect(screen.getByText('选择告警规则后即可配置触发条件与阈值参数。')).toBeInTheDocument()

    rerender(
      <AlertRuleParamsPlaceholder
        alertType={{
          code: 'auth.role_changed',
          name: '角色权限变更',
          module: 'auth',
          category: 'permission_change',
          scope: 'platform',
          default_channels: ['inapp'],
          default_params: {},
          param_schema: {},
        }}
      />,
    )
    expect(screen.getByText('该规则无额外可配置参数，满足事件条件时直接触发。')).toBeInTheDocument()
  })

  it('支持受控状态多选切换、级别标签展示与恢复默认参数', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()

    const Host = () => (
      <Form initialValues={{ params: { states: ['completed', 'failed', 'terminated'] } }}>
        <Form.Item
          name="params"
          validateTrigger="onBlur"
          rules={[
            {
              validator: async (_r, val) => {
                const issues = validateAlertRuleParams(TASK_STATE_TYPE, val)
                if (issues.length > 0) throw new Error(issues[0].message)
              },
            },
          ]}
        >
          <AlertRuleParamsPlaceholder alertType={TASK_STATE_TYPE} onChange={onChange} />
        </Form.Item>
        <button type="submit">提交</button>
      </Form>
    )

    render(<Host />)

    // 状态级别标签与说明均可见
    expect(screen.getByText('提示')).toBeInTheDocument()
    expect(screen.getByText('紧急')).toBeInTheDocument()
    expect(screen.getByText('重要')).toBeInTheDocument()

    const completed = screen.getByRole('checkbox', { name: /已完成/ })
    const failed = screen.getByRole('checkbox', { name: /失败/ })
    const terminated = screen.getByRole('checkbox', { name: /已终止/ })

    await user.click(completed)
    expect(onChange).toHaveBeenLastCalledWith({ states: ['failed', 'terminated'] })

    // 取消全部选项后提交触发必填提示，点击「恢复默认」可一键还原并清除错误
    await user.click(failed)
    await user.click(terminated)
    await user.click(screen.getByRole('button', { name: '提交' }))
    expect(await screen.findByText('请至少选择一项触发状态')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /恢复默认/ }))
    await waitFor(() => {
      expect(screen.queryByText('请至少选择一项触发状态')).not.toBeInTheDocument()
    })
    expect(completed).toBeChecked()
    expect(failed).toBeChecked()
    expect(terminated).toBeChecked()
  })
})
