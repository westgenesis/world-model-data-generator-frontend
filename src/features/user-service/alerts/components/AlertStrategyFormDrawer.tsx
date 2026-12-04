import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Form, Skeleton } from 'antd'
import { BellRing, FileText, ShieldCheck, Siren } from 'lucide-react'
import { useEffect, useId, useMemo } from 'react'
import type {
  AlertStrategyFormValues,
  AlertStrategyItem,
  AlertStrategySummary,
  AlertTypeInfo,
} from '@/api/alerts'
import {
  ALERTS_QUERY_KEY,
  alertStrategyDetailQueryOptions,
  alertStrategyFormSchema,
  alertTypesQueryOptions,
  createAlertStrategy,
  toAlertStrategyCreateInput,
  toAlertStrategyFormValues,
  toAlertStrategyUpdateInput,
  updateAlertStrategy,
} from '@/api/alerts'
import { FormDrawer } from '@/components/FormDrawer'
import { AlertScope } from '@/constants/enums'
import { useActionMutation } from '@/hooks/use-action-mutation'
import { getErrorMessage } from '@/lib/http'
import { AlertStrategyFormFields } from './AlertStrategyFormFields'

interface AlertStrategyFormDrawerProps {
  open: boolean
  /** 编辑的告警策略摘要；为空时为新增 */
  strategy?: AlertStrategySummary
  onClose: () => void
}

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
 * 新增 / 编辑告警策略抽屉（接口：POST /api/v1/alerts/strategies、PUT /api/v1/alerts/strategies/{strategy_id}）
 * @param props - 打开状态、编辑目标与关闭回调
 */
export const AlertStrategyFormDrawer = ({
  open,
  strategy,
  onClose,
}: AlertStrategyFormDrawerProps) => {
  const isEdit = Boolean(strategy)
  const [form] = Form.useForm<AlertStrategyFormValues>()

  const baseDomId = useId()
  const sectionIds = useMemo(
    () => ({
      basic: `${baseDomId}-basic`,
      rules: `${baseDomId}-rules`,
      channels: `${baseDomId}-channels`,
    }),
    [baseDomId],
  )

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
  const isTemplate = strategy ? strategy.is_template : currentScope === 'project'
  const watchedInappEnabled = Form.useWatch('inapp_enabled', form)
  const inappEnabled =
    watchedInappEnabled ?? (strategy ? Boolean(strategy.channel_settings.inapp?.enabled) : true)
  const watchedEmailEnabled = Form.useWatch('email_enabled', form)
  const emailEnabled = watchedEmailEnabled ?? Boolean(strategy?.channel_settings.email?.enabled)
  const watchedReceivers = Form.useWatch('receiver_ids', form)
  const receiverCount = watchedReceivers?.length ?? 0
  const watchedRules = Form.useWatch('rules', form)
  const ruleCount = watchedRules?.length ?? 0

  /** 表单初始值：编辑态优先取策略详情，详情未返回时先用列表摘要兜底 */
  const initialValues = useMemo(() => {
    if (!strategy) return CREATE_DEFAULTS
    return toAlertStrategyFormValues(detailQuery.data ?? strategy)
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
            toAlertStrategyUpdateInput(parsed, alertTypeMap, { isTemplate: strategy.is_template }),
          )
        : createAlertStrategy(toAlertStrategyCreateInput(parsed, alertTypeMap))
    },
    successMessage: isEdit ? '告警策略已更新' : '告警策略已创建',
    invalidateKeys: [ALERTS_QUERY_KEY],
    onSuccess: onClose,
  })

  /** 平滑滚动定位到抽屉内指定配置分区 */
  const scrollToSection = (targetId: string) => {
    document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const activeChannelLabels = [inappEnabled ? '站内信' : null, emailEnabled ? '邮件' : null].filter(
    Boolean,
  ) as string[]

  const isDetailLoading = isEdit && detailQuery.isPending
  const isDetailError = isEdit && detailQuery.isError

  const drawerTitle = (
    <div className="flex min-w-0 items-center gap-2.5">
      <span
        aria-hidden="true"
        className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary"
      >
        <ShieldCheck size={17} strokeWidth={1.85} />
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-[15px] font-semibold text-fg">
            {isEdit ? `编辑告警策略 · ${strategy?.name ?? ''}` : '新增告警策略'}
          </span>
          {isEdit && strategy && (
            <span className="rounded bg-sunken px-1.5 py-0.5 font-mono text-[11px] font-normal text-fg-3">
              v{strategy.version}
            </span>
          )}
        </div>
      </div>
    </div>
  )

  const footerSummary = (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
      <span className="inline-flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className={`size-1.5 rounded-full ${ruleCount > 0 ? 'bg-success' : 'bg-warning'}`}
        />
        <span className="tabular-nums">规则 {ruleCount} 条</span>
      </span>
      <span aria-hidden="true" className="text-line-strong">
        ·
      </span>
      <span>
        {activeChannelLabels.length > 0 ? activeChannelLabels.join(' + ') : '未开启通知渠道'}
      </span>
      {!isTemplate && receiverCount > 0 && (
        <>
          <span aria-hidden="true" className="text-line-strong">
            ·
          </span>
          <span className="tabular-nums">接收人 {receiverCount} 人</span>
        </>
      )}
    </div>
  )

  return (
    <FormDrawer<AlertStrategyFormValues>
      open={open}
      title={drawerTitle}
      onClose={onClose}
      form={form}
      initialValues={initialValues}
      onSubmit={(values) => mutation.mutate(values)}
      submitting={mutation.isPending}
      submitText={isEdit ? '保存' : '创建'}
      submitDisabled={isDetailLoading || isDetailError}
      footerExtra={footerSummary}
      formClassName="flex flex-col gap-4"
      preserve
      width={760}
      header={
        <div className="mb-4 flex flex-col gap-3">
          <nav
            aria-label="策略配置分区"
            className="grid grid-cols-3 gap-2 rounded-xl border border-line bg-sunken/70 p-1.5"
          >
            <button
              type="button"
              onClick={() => scrollToSection(sectionIds.basic)}
              className="flex cursor-pointer items-center justify-between gap-1.5 rounded-lg bg-card px-3 py-2 text-start shadow-2xs transition-colors hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-fg">
                <FileText
                  size={13}
                  strokeWidth={1.75}
                  className="shrink-0 text-primary"
                  aria-hidden
                />
                <span className="truncate">1. 基础信息</span>
              </span>
              <span className="hidden shrink-0 rounded bg-sunken px-1.5 py-0.5 text-[11px] text-fg-3 sm:inline">
                {AlertScope.getLabel(currentScope)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => scrollToSection(sectionIds.rules)}
              className="flex cursor-pointer items-center justify-between gap-1.5 rounded-lg bg-card px-3 py-2 text-start shadow-2xs transition-colors hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-fg">
                <Siren size={13} strokeWidth={1.75} className="shrink-0 text-primary" aria-hidden />
                <span className="truncate">2. 告警规则</span>
              </span>
              <span
                className={`hidden shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium tabular-nums sm:inline ${
                  ruleCount > 0 ? 'bg-primary-soft text-primary' : 'bg-warning-soft text-warning'
                }`}
              >
                {ruleCount} 条
              </span>
            </button>

            <button
              type="button"
              onClick={() => scrollToSection(sectionIds.channels)}
              className="flex cursor-pointer items-center justify-between gap-1.5 rounded-lg bg-card px-3 py-2 text-start shadow-2xs transition-colors hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-fg">
                <BellRing
                  size={13}
                  strokeWidth={1.75}
                  className="shrink-0 text-primary"
                  aria-hidden
                />
                <span className="truncate">3. 通知投递</span>
              </span>
              <span className="hidden shrink-0 rounded bg-sunken px-1.5 py-0.5 text-[11px] text-fg-3 tabular-nums sm:inline">
                {activeChannelLabels.length} 渠道
              </span>
            </button>
          </nav>

          {isDetailLoading && (
            <div className="rounded-xl border border-line bg-sunken px-4 py-3">
              <Skeleton active title={false} paragraph={{ rows: 2 }} />
            </div>
          )}
          {isDetailError && (
            <Alert
              type="error"
              showIcon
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
              title={getErrorMessage(typesQuery.error, '内置告警规则列表加载失败')}
              action={
                <Button size="small" htmlType="button" onClick={() => void typesQuery.refetch()}>
                  重试
                </Button>
              }
            />
          )}
        </div>
      }
    >
      <AlertStrategyFormFields
        form={form}
        strategy={detailQuery.data ?? strategy}
        alertTypes={alertTypes}
        alertTypeMap={alertTypeMap}
        typesLoading={typesQuery.isFetching}
        userSelectEnabled={open}
        sectionIds={sectionIds}
      />
    </FormDrawer>
  )
}
