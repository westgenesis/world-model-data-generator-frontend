import type { FormInstance } from 'antd'
import { Button, Form, Input, Select, Switch } from 'antd'
import { Bell, BellOff, BellRing, Clock, Mail, Plus, Trash2, Users } from 'lucide-react'
import { useId, useMemo } from 'react'
import type { AlertStrategyFormValues, AlertStrategyItem, AlertStrategySummary } from '@/api/alerts'
import { alertStrategyFormSchema, alertTimeWindowSchema } from '@/api/alerts'
import type { AlertScope } from '@/constants/enums'
import { ProjectMemberMultiSelect } from '@/features/user-service/components/ProjectMemberMultiSelect'
import { UserMultiSelect } from '@/features/user-service/components/UserMultiSelect'
import { zodRule } from '@/lib/form'

/** ISO 星期选项（1=周一，7=周日） */
const WEEKDAY_OPTIONS = [
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' },
  { value: 7, label: '周日' },
] as const

/** 星期快捷预设 */
const WEEKDAY_PRESETS = [
  { label: '工作日', values: [1, 2, 3, 4, 5] },
  { label: '周末', values: [6, 7] },
  { label: '每天', values: [1, 2, 3, 4, 5, 6, 7] },
] as const

interface WeekdayCheckPillsProps {
  value?: number[]
  onChange?: (nextDays: number[]) => void
  'aria-invalid'?: boolean | 'true' | 'false'
  'aria-describedby'?: string
}

/**
 * 邮件接收时段星期点选胶囊组：
 * 一目了然展示周一至周日选中状态，避免窄下拉多选折叠隐藏已选日期。
 */
const WeekdayCheckPills = ({
  value = [],
  onChange,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
}: WeekdayCheckPillsProps) => {
  const selectedSet = useMemo(() => new Set(value), [value])
  const hasError = ariaInvalid === true || ariaInvalid === 'true'

  const toggleDay = (day: number, checked: boolean) => {
    const next = new Set(selectedSet)
    if (checked) next.add(day)
    else next.delete(day)
    onChange?.(WEEKDAY_OPTIONS.map((opt) => opt.value).filter((d) => next.has(d)))
  }

  return (
    <fieldset
      aria-invalid={hasError || undefined}
      aria-describedby={ariaDescribedBy}
      className="m-0 min-w-0 border-0 p-0"
    >
      <legend className="mb-1.5 block text-xs font-medium text-fg">
        星期
        <span aria-hidden="true" className="ms-0.5 text-danger">
          *
        </span>
      </legend>
      <div className="flex flex-wrap gap-1.5">
        {WEEKDAY_OPTIONS.map((day) => {
          const checked = selectedSet.has(day.value)
          return (
            <label
              key={day.value}
              className={`inline-flex min-h-8 min-w-11 cursor-pointer items-center justify-center rounded-lg border px-2 py-1 text-xs font-medium transition-colors select-none has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary motion-reduce:transition-none ${
                checked
                  ? 'border-primary bg-primary text-white shadow-2xs'
                  : hasError
                    ? 'border-danger bg-danger-soft/20 text-fg-2 hover:border-danger'
                    : 'border-line bg-sunken/70 text-fg-2 hover:border-primary/50 hover:bg-card hover:text-fg'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => toggleDay(day.value, e.target.checked)}
                className="sr-only"
              />
              <span>{day.label}</span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

export interface AlertStrategyChannelsSectionProps {
  /** 区块锚点 ID */
  sectionId?: string
  /** 表单实例 */
  form: FormInstance<AlertStrategyFormValues>
  /** 编辑目标策略（用于在初始挂载前提供兜底状态） */
  strategy?: AlertStrategySummary | AlertStrategyItem
  /** 当前生效范围（项目级需按项目成员限定接收人，平台级为全量用户） */
  currentScope: AlertScope
  /** 是否启用接收人远程下拉查询 */
  userSelectEnabled?: boolean
  /** 项目级策略绑定的项目 ID；项目级且未选择项目时禁用接收人选择 */
  memberProjectId?: number
}

/**
 * 策略表单 · 区块 3：通知渠道、邮件接收时间窗与接收人配置
 */
export const AlertStrategyChannelsSection = ({
  sectionId,
  form,
  strategy,
  currentScope,
  userSelectEnabled = true,
  memberProjectId,
}: AlertStrategyChannelsSectionProps) => {
  const isProjectScope = currentScope === 'project'
  const hasProject =
    memberProjectId !== undefined && Number.isInteger(memberProjectId) && memberProjectId > 0
  const shape = alertStrategyFormSchema.shape
  const baseId = useId()
  const inappSwitchId = `${baseId}-inapp`
  const emailSwitchId = `${baseId}-email`

  const watchedInappEnabled = Form.useWatch('inapp_enabled', form)
  const inappEnabled =
    watchedInappEnabled ?? (strategy ? Boolean(strategy.channel_settings.inapp?.enabled) : true)
  const watchedEmailEnabled = Form.useWatch('email_enabled', form)
  const emailEnabled = watchedEmailEnabled ?? Boolean(strategy?.channel_settings.email?.enabled)
  const watchedEmailWindows = Form.useWatch('email_windows', form)
  const emailWindowCount = watchedEmailWindows?.length ?? 0
  const watchedReceivers = Form.useWatch('receiver_ids', form)
  const receiverCount = watchedReceivers?.length ?? 0

  return (
    <section
      id={sectionId}
      className="scroll-mt-16 rounded-2xl border border-line bg-sunken/45 p-4 sm:col-span-2 sm:p-5"
    >
      <div className="mb-4 flex items-start gap-2.5">
        <span
          aria-hidden="true"
          className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary"
        >
          <BellRing size={16} strokeWidth={1.75} />
        </span>
        <div>
          <h3 className="text-sm font-semibold text-fg">通知渠道与接收人</h3>
          <p className="mt-0.5 text-xs text-fg-3">
            配置告警触发后的消息投递渠道、邮件允许接收的时间窗口及通知接收人。
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {/* 渠道卡片 1：站内信 */}
        <div
          className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors motion-reduce:transition-none ${
            inappEnabled ? 'border-primary/40 bg-card shadow-2xs' : 'border-line bg-card/75'
          }`}
        >
          <div className="flex min-w-0 items-start gap-3">
            <span
              aria-hidden="true"
              className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                inappEnabled ? 'bg-primary-soft text-primary' : 'bg-sunken text-fg-3'
              }`}
            >
              <Bell size={16} strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor={inappSwitchId}
                  className="cursor-pointer text-xs font-semibold text-fg"
                >
                  站内信通知
                </label>
                <span className="rounded-full bg-sunken px-2 py-0.5 text-[11px] text-fg-3">
                  全天候立即投递
                </span>
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-fg-3">
                告警触发后即时推送至右上角消息中心，不受静默时段限制。
              </p>
            </div>
          </div>
          <Form.Item name="inapp_enabled" valuePropName="checked" noStyle>
            <Switch id={inappSwitchId} checkedChildren="开启" unCheckedChildren="关闭" />
          </Form.Item>
        </div>

        {/* 渠道卡片 2：邮件通知 + 内嵌接收时段面板 */}
        <div
          className={`overflow-hidden rounded-xl border transition-colors motion-reduce:transition-none ${
            emailEnabled ? 'border-primary/40 bg-card shadow-2xs' : 'border-line bg-card/75'
          }`}
        >
          <div className="flex items-start justify-between gap-3 p-3.5">
            <div className="flex min-w-0 items-start gap-3">
              <span
                aria-hidden="true"
                className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                  emailEnabled ? 'bg-primary-soft text-primary' : 'bg-sunken text-fg-3'
                }`}
              >
                <Mail size={16} strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    htmlFor={emailSwitchId}
                    className="cursor-pointer text-xs font-semibold text-fg"
                  >
                    邮件通知
                  </label>
                  {emailEnabled && (
                    <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-primary">
                      {emailWindowCount > 0 ? `${emailWindowCount} 个接收时段` : '全天可接收'}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-fg-3">
                  发送告警详情邮件至接收人邮箱；可按值班排班限定允许发送的星期与时间段。
                </p>
              </div>
            </div>
            <Form.Item name="email_enabled" valuePropName="checked" noStyle>
              <Switch id={emailSwitchId} checkedChildren="开启" unCheckedChildren="关闭" />
            </Form.Item>
          </div>

          {emailEnabled && (
            <div className="border-t border-dashed border-line bg-sunken/50 p-3.5">
              <Form.List name="email_windows">
                {(fields, { add, remove }) => (
                  <div className="flex flex-col gap-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-fg-2">邮件可接收时段</div>
                        <div className="text-[11px] text-fg-3">
                          留空表示全天 24 小时可接收；最多可添加 10 个时段
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {fields.length === 0 && (
                          <Button
                            size="small"
                            htmlType="button"
                            onClick={() =>
                              add({ weekdays: [1, 2, 3, 4, 5], start: '09:00', end: '18:00' })
                            }
                          >
                            + 工作日 09:00–18:00
                          </Button>
                        )}
                        <Button
                          size="small"
                          type="primary"
                          ghost
                          htmlType="button"
                          disabled={fields.length >= 10}
                          icon={<Plus size={14} strokeWidth={1.75} aria-hidden />}
                          onClick={() =>
                            add({ weekdays: [1, 2, 3, 4, 5], start: '09:00', end: '18:00' })
                          }
                        >
                          添加时段
                        </Button>
                      </div>
                    </div>

                    {fields.length === 0 ? (
                      <div className="flex items-center gap-2 rounded-lg border border-line bg-card px-3 py-2 text-xs text-fg-2">
                        <Clock
                          size={14}
                          strokeWidth={1.75}
                          className="shrink-0 text-primary"
                          aria-hidden
                        />
                        <span>当前未限制接收时段，周一至周日全天候正常发送邮件通知。</span>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2.5">
                        {fields.map((field, index) => (
                          <div
                            key={field.key}
                            className="rounded-xl border border-line bg-card p-3 shadow-2xs"
                          >
                            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-medium text-fg-2">
                                  时段 #{index + 1}
                                </span>
                                <span className="text-[11px] text-fg-3">快捷选星期：</span>
                                {WEEKDAY_PRESETS.map((preset) => (
                                  <button
                                    key={preset.label}
                                    type="button"
                                    onClick={() =>
                                      form.setFields([
                                        {
                                          name: ['email_windows', field.name, 'weekdays'],
                                          value: [...preset.values],
                                          errors: [],
                                        },
                                      ])
                                    }
                                    className="min-h-6 cursor-pointer rounded-md border border-line bg-sunken/70 px-2 py-0.5 text-[11px] text-fg-2 transition-colors hover:border-primary/50 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                                  >
                                    {preset.label}
                                  </button>
                                ))}
                              </div>
                              <Button
                                type="text"
                                danger
                                size="small"
                                htmlType="button"
                                aria-label={`删除接收时段 ${index + 1}`}
                                icon={<Trash2 size={14} strokeWidth={1.75} aria-hidden />}
                                onClick={() => remove(field.name)}
                              />
                            </div>

                            <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-[minmax(0,1fr)_124px_124px]">
                              <Form.Item
                                name={[field.name, 'weekdays']}
                                rules={[zodRule(alertTimeWindowSchema.shape.weekdays)]}
                                className="mb-0"
                              >
                                <WeekdayCheckPills />
                              </Form.Item>
                              <Form.Item
                                name={[field.name, 'start']}
                                label="开始时间"
                                required
                                rules={[zodRule(alertTimeWindowSchema.shape.start)]}
                                className="mb-0"
                              >
                                <Input type="time" />
                              </Form.Item>
                              <Form.Item
                                name={[field.name, 'end']}
                                label="结束时间"
                                required
                                rules={[zodRule(alertTimeWindowSchema.shape.end)]}
                                className="mb-0"
                              >
                                <Input type="time" />
                              </Form.Item>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </Form.List>
            </div>
          )}
        </div>

        {/* 全部渠道关闭时的提示 */}
        {!inappEnabled && !emailEnabled && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-warning/40 bg-warning-soft px-3.5 py-2.5 text-xs text-fg-2"
          >
            <BellOff size={15} strokeWidth={1.75} className="shrink-0 text-warning" aria-hidden />
            <span>
              当前已关闭所有通知渠道：告警触发后仍会写入触发记录，但不会向接收人发送消息。
            </span>
          </div>
        )}

        {/* 接收人卡片（项目级限制为项目成员，平台级为全部可选用户） */}
        <div className="rounded-xl border border-line bg-card p-3.5 shadow-2xs">
          <Form.Item
            name="receiver_ids"
            label={
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-fg">
                <Users size={14} strokeWidth={1.75} className="text-primary" aria-hidden />
                通知接收人
              </span>
            }
            rules={[zodRule(shape.receiver_ids)]}
            className="mb-0"
            extra={
              isProjectScope
                ? !hasProject
                  ? '请先在基础信息中选择所属项目，再从该项目成员中选择通知接收人。'
                  : receiverCount > 0
                    ? `当前已选 ${receiverCount} 人 · 仅可选择所选项目成员（最多 200 人）。`
                    : '仅可从所选项目成员中选择接收告警通知的人员（选填，最多 200 人）。'
                : receiverCount > 0
                  ? `当前已选 ${receiverCount} 人 · 支持按姓名或账号搜索（最多 200 人）。`
                  : '按姓名或账号远程搜索并选择接收告警通知的用户（选填，最多 200 人）。'
            }
          >
            {isProjectScope ? (
              hasProject ? (
                <ProjectMemberMultiSelect
                  key={memberProjectId}
                  projectId={memberProjectId}
                  enabled={userSelectEnabled}
                  allowClear
                  placeholder="搜索并选择项目成员（选填）"
                />
              ) : (
                <Select<number[]> mode="multiple" disabled placeholder="请先选择所属项目" />
              )
            ) : (
              <UserMultiSelect
                enabled={userSelectEnabled}
                allowClear
                placeholder="搜索并选择接收人（选填）"
              />
            )}
          </Form.Item>
        </div>
      </div>
    </section>
  )
}
