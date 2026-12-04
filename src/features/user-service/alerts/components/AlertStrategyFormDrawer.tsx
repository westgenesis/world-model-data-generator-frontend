import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Form, Input, Radio, Select, Skeleton, Switch } from 'antd'
import { Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import type {
  AlertStrategyFormValues,
  AlertStrategyItem,
  AlertStrategyRuleFormValue,
  AlertStrategySummary,
  AlertTypeInfo,
} from '@/api/alerts'
import {
  ALERTS_QUERY_KEY,
  alertStrategyDetailQueryOptions,
  alertStrategyFormSchema,
  alertTimeWindowSchema,
  alertTypesQueryOptions,
  createAlertStrategy,
  toAlertStrategyCreateInput,
  toAlertStrategyUpdateInput,
  updateAlertStrategy,
} from '@/api/alerts'
import { FormDrawer } from '@/components/FormDrawer'
import { AlertScope } from '@/constants/enums'
import { UserMultiSelect } from '@/features/user-service/components/UserMultiSelect'
import { useActionMutation } from '@/hooks/use-action-mutation'
import { zodRule } from '@/lib/form'
import { getErrorMessage } from '@/lib/http'
import { AlertStrategyRulesSection } from './AlertStrategyRulesSection'

interface AlertStrategyFormDrawerProps {
  open: boolean
  /** 编辑的告警策略摘要；为空时为新增 */
  strategy?: AlertStrategySummary
  onClose: () => void
}

/** ISO 星期选项（1=周一，7=周日） */
const WEEKDAY_OPTIONS = [
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' },
  { value: 7, label: '周日' },
]

/** 新建告警策略表单默认值 */
const CREATE_DEFAULTS: AlertStrategyFormValues = {
  name: '',
  description: '',
  scope: 'platform',
  inapp_enabled: true,
  email_enabled: false,
  email_windows: [],
  receiver_ids: [],
  rules: [],
}

/**
 * 将接口时间规范为 HH:mm（后端可能返回 HH:mm:ss）
 * @param value - 原始时间字符串
 */
const toHourMinute = (value: string) => value.slice(0, 5)

/**
 * 将策略摘要或详情转换为表单初始值
 * @param source - 策略摘要或详情对象
 * @returns 表单值
 */
const toFormValues = (
  source: AlertStrategySummary | AlertStrategyItem,
): AlertStrategyFormValues => ({
  name: source.name,
  description: source.description ?? '',
  scope: source.scope,
  enabled: source.enabled,
  inapp_enabled: Boolean(source.channel_settings.inapp?.enabled),
  email_enabled: Boolean(source.channel_settings.email?.enabled),
  email_windows: (source.channel_settings.email?.windows ?? []).map((w) => ({
    weekdays: w.weekdays,
    start: toHourMinute(w.start),
    end: toHourMinute(w.end),
  })),
  receiver_ids: source.receiver_ids,
  rules:
    'rules' in source
      ? source.rules.map((rule) => ({
          type_code: rule.type_code,
          params: rule.params,
        }))
      : [],
})

/**
 * 新增 / 编辑告警策略抽屉（接口：POST /api/v1/alerts/strategies、PUT /api/v1/alerts/strategies/{strategy_id}）
 * @param props - 打开状态、编辑目标与关闭回调
 */
export const AlertStrategyFormDrawer = ({
  open,
  strategy,
  onClose,
}: AlertStrategyFormDrawerProps) => {
  const isEdit = Boolean(strategy)
  const shape = alertStrategyFormSchema.shape
  const [form] = Form.useForm<AlertStrategyFormValues>()

  const typesQuery = useQuery({
    ...alertTypesQueryOptions,
    enabled: open,
  })
  const detailQuery = useQuery(
    alertStrategyDetailQueryOptions(strategy?.strategy_id, open && isEdit),
  )

  const alertTypes = useMemo(() => typesQuery.data ?? [], [typesQuery.data])
  const alertTypeMap = useMemo(
    () => new Map<string, AlertTypeInfo>(alertTypes.map((item) => [item.code, item])),
    [alertTypes],
  )

  const watchedScope = Form.useWatch('scope', form)
  const currentScope = watchedScope ?? strategy?.scope ?? 'platform'
  const watchedEmailEnabled = Form.useWatch('email_enabled', form)
  const emailEnabled = watchedEmailEnabled ?? Boolean(strategy?.channel_settings.email?.enabled)

  /** 当前生效范围下的可选内置告警规则 */
  const scopedAlertTypes = useMemo(
    () => alertTypes.filter((item) => item.scope === currentScope),
    [alertTypes, currentScope],
  )

  /** 表单初始值：编辑态优先取策略详情，详情未返回时先用列表摘要兜底 */
  const initialValues = useMemo(() => {
    if (!strategy) return CREATE_DEFAULTS
    return toFormValues(detailQuery.data ?? strategy)
  }, [strategy, detailQuery.data])

  /**
   * 打开抽屉或策略详情返回后，以最新初始值写入表单。
   * 不能用 resetFields 回写：reset 会刷新 Form.List 并重建子项，重建期间子项卸载会把刚写入的
   * 嵌套值清空，导致接收时段与告警规则有数据却只回显空行；改用 setFieldsValue 原位更新。
   */
  useEffect(() => {
    if (!open) return
    form.setFieldsValue(initialValues)
  }, [open, initialValues, form])

  const mutation = useActionMutation<AlertStrategyFormValues, AlertStrategyItem>({
    mutationFn: (values) => {
      const parsed = alertStrategyFormSchema.parse(values)
      return strategy
        ? updateAlertStrategy(
            strategy.strategy_id,
            toAlertStrategyUpdateInput(parsed, alertTypeMap),
          )
        : createAlertStrategy(toAlertStrategyCreateInput(parsed, alertTypeMap))
    },
    successMessage: isEdit ? '告警策略已更新' : '告警策略已创建',
    invalidateKeys: [ALERTS_QUERY_KEY],
    onSuccess: onClose,
  })

  /** 切换生效范围时移除不属于新范围的已选规则 */
  const handleScopeChange = (nextScope: AlertScope) => {
    const currentRules: AlertStrategyRuleFormValue[] = form.getFieldValue('rules') ?? []
    if (currentRules.length === 0) return
    const filtered = currentRules.filter((rule) => {
      if (!rule?.type_code) return true
      const info = alertTypeMap.get(rule.type_code)
      return !info || info.scope === nextScope
    })
    if (filtered.length !== currentRules.length) {
      form.setFieldValue('rules', filtered)
    }
  }

  /** 生效范围说明文案 */
  const scopeExtra = isEdit
    ? strategy?.is_template
      ? '生效范围创建后不可修改（当前为项目策略模板）。'
      : strategy?.project_id
        ? '生效范围创建后不可修改（当前为项目运行时策略）。'
        : '生效范围创建后不可修改（当前为平台运行时策略）。'
    : currentScope === 'platform'
      ? '新建平台级运行时策略，保存后对全平台告警事件生效。'
      : '新建项目策略模板，供各项目复制并生成项目专属运行时策略。'

  const isDetailLoading = isEdit && detailQuery.isPending
  const isDetailError = isEdit && detailQuery.isError

  return (
    <FormDrawer<AlertStrategyFormValues>
      open={open}
      title={isEdit ? `编辑告警策略 · ${strategy?.name ?? ''}` : '新增告警策略'}
      onClose={onClose}
      form={form}
      initialValues={initialValues}
      onSubmit={(values) => mutation.mutate(values)}
      submitting={mutation.isPending}
      submitText={isEdit ? '保存' : '创建'}
      submitDisabled={isDetailLoading || isDetailError}
      preserve
      width={680}
      header={
        <>
          {isDetailLoading && (
            <div className="mb-4 rounded-lg border border-line bg-sunken px-4 py-3">
              <Skeleton active title={false} paragraph={{ rows: 2 }} />
            </div>
          )}
          {isDetailError && (
            <Alert
              type="error"
              showIcon
              className="mb-4"
              title={getErrorMessage(detailQuery.error, '告警策略详情加载失败')}
              action={
                <Button size="small" htmlType="button" onClick={() => void detailQuery.refetch()}>
                  重试
                </Button>
              }
            />
          )}
          {typesQuery.isError && (
            <Alert
              type="warning"
              showIcon
              className="mb-4"
              title={getErrorMessage(typesQuery.error, '内置告警规则列表加载失败')}
              action={
                <Button size="small" htmlType="button" onClick={() => void typesQuery.refetch()}>
                  重试
                </Button>
              }
            />
          )}
        </>
      }
    >
      <Form.Item
        name="name"
        label="策略名称"
        required
        rules={[zodRule(shape.name)]}
        className="sm:col-span-2"
      >
        <Input placeholder="例如：平台安全基线告警策略" maxLength={128} showCount />
      </Form.Item>

      <Form.Item
        name="scope"
        label="生效范围"
        required
        rules={[zodRule(shape.scope)]}
        extra={scopeExtra}
        className={isEdit ? '' : 'sm:col-span-2'}
      >
        <Radio.Group
          disabled={isEdit}
          options={AlertScope.options}
          onChange={(e) => handleScopeChange(e.target.value as AlertScope)}
        />
      </Form.Item>

      {isEdit && (
        <Form.Item name="enabled" label="策略状态">
          <Radio.Group
            options={[
              { value: true, label: '启用' },
              { value: false, label: '停用' },
            ]}
          />
        </Form.Item>
      )}

      <Form.Item
        name="description"
        label="策略描述"
        rules={[zodRule(shape.description)]}
        className="sm:col-span-2"
      >
        <Input.TextArea
          rows={2}
          placeholder="说明该策略的适用场景与处置职责（选填）"
          maxLength={500}
          showCount
        />
      </Form.Item>

      {/* 通知渠道与接收人 */}
      <div className="mb-3 border-t border-line pt-4 sm:col-span-2">
        <h3 className="text-[13px] font-semibold text-fg">通知渠道与接收人</h3>
        <p className="mt-0.5 text-xs text-fg-3">
          配置告警触发后的投递渠道及默认接收人；站内信不受时段限制，始终立即投递。
        </p>
      </div>

      <Form.Item
        name="inapp_enabled"
        label="站内信通知"
        valuePropName="checked"
        extra="全天候立即投递至消息中心"
      >
        <Switch checkedChildren="开启" unCheckedChildren="关闭" />
      </Form.Item>

      <Form.Item
        name="email_enabled"
        label="邮件通知"
        valuePropName="checked"
        extra="未配置接收时段时默认全天可收"
      >
        <Switch checkedChildren="开启" unCheckedChildren="关闭" />
      </Form.Item>

      {emailEnabled && (
        <div className="mb-4 rounded-xl border border-line bg-sunken p-3.5 sm:col-span-2">
          <Form.List name="email_windows">
            {(fields, { add, remove }) => (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-medium text-fg-2">邮件可接收时段</div>
                    <div className="text-[11px] text-fg-3">
                      留空表示全天可接收；最多可添加 10 个时段
                    </div>
                  </div>
                  <Button
                    size="small"
                    htmlType="button"
                    disabled={fields.length >= 10}
                    icon={<Plus size={14} strokeWidth={1.75} aria-hidden />}
                    onClick={() => add({ weekdays: [1, 2, 3, 4, 5], start: '09:00', end: '18:00' })}
                  >
                    添加时段
                  </Button>
                </div>

                {fields.map((field) => (
                  <div
                    key={field.key}
                    className="grid grid-cols-1 items-start gap-2 rounded-lg border border-line bg-card p-2.5 sm:grid-cols-[minmax(0,1fr)_112px_112px_auto]"
                  >
                    <Form.Item
                      name={[field.name, 'weekdays']}
                      label="星期"
                      required
                      rules={[zodRule(alertTimeWindowSchema.shape.weekdays)]}
                      className="mb-0"
                    >
                      <Select
                        mode="multiple"
                        maxTagCount="responsive"
                        placeholder="选择星期"
                        options={WEEKDAY_OPTIONS}
                      />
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
                    <div className="flex sm:pt-7">
                      <Button
                        type="text"
                        danger
                        size="small"
                        htmlType="button"
                        aria-label="删除接收时段"
                        title="删除接收时段"
                        icon={<Trash2 size={15} strokeWidth={1.75} aria-hidden />}
                        onClick={() => remove(field.name)}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Form.List>
        </div>
      )}

      <Form.Item
        name="receiver_ids"
        label="通知接收人"
        rules={[zodRule(shape.receiver_ids)]}
        className="sm:col-span-2"
        extra="按姓名或账号搜索选择接收告警通知的用户（最多 200 人）。"
      >
        <UserMultiSelect enabled={open} allowClear placeholder="搜索并选择接收人（选填）" />
      </Form.Item>

      <AlertStrategyRulesSection
        form={form}
        scopedAlertTypes={scopedAlertTypes}
        alertTypeMap={alertTypeMap}
        typesLoading={typesQuery.isFetching}
      />
    </FormDrawer>
  )
}
