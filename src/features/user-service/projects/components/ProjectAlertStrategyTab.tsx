import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Form, Skeleton, Tag } from 'antd'
import { BellRing, Clock, Power, PowerOff, Save, ShieldCheck, Sparkles, Users } from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import type {
  AlertStrategyFormValues,
  AlertStrategyItem,
  AlertStrategyOption,
  AlertTypeInfo,
} from '@/api/alerts'
import {
  ALERTS_QUERY_KEY,
  alertStrategyFormSchema,
  alertTypesQueryOptions,
  copyAlertStrategyToProject,
  projectAlertStrategyQueryOptions,
  toAlertStrategyFormValues,
  toAlertStrategyUpdateInput,
  updateAlertStrategy,
} from '@/api/alerts'
import type { Project } from '@/api/projects'
import { EnumTag } from '@/components/EnumTag'
import { AlertScope, AlertStrategyStatus } from '@/constants/enums'
import { AlertStrategyFormFields } from '@/features/user-service/alerts/components/AlertStrategyFormFields'
import { useActionMutation } from '@/hooks/use-action-mutation'
import { EMPTY_TEXT, formatDateTime, formatNumber } from '@/lib/format'
import { getErrorMessage } from '@/lib/http'
import { ProjectStrategyTemplatePicker } from './ProjectStrategyTemplatePicker'

interface ProjectAlertStrategyTabProps {
  /** 当前项目 */
  project: Project
}

interface ConfiguredStrategySectionProps {
  project: Project
  strategy: AlertStrategyItem
}

/**
 * 渲染当前策略顶部概览栏的通知渠道标签
 * @param strategy - 项目当前告警策略
 */
const renderChannelSummary = (strategy: AlertStrategyItem) => {
  const items: string[] = []
  if (strategy.channel_settings.inapp?.enabled) {
    items.push('站内信')
  }
  if (strategy.channel_settings.email?.enabled) {
    const count = strategy.channel_settings.email.windows.length
    items.push(count > 0 ? `邮件（${count} 个时段）` : '邮件')
  }
  if (items.length === 0) {
    return <span className="text-fg-3">{EMPTY_TEXT}</span>
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {items.map((text) => (
        <Tag key={text} variant="filled" className="me-0">
          {text}
        </Tag>
      ))}
    </span>
  )
}

/**
 * 已配置策略视图：顶部展示当前策略详情摘要与启用 / 停用操作，主体复用 `AlertStrategyFormFields` 支持直接修改策略本身
 */
const ConfiguredStrategySection = ({ project, strategy }: ConfiguredStrategySectionProps) => {
  const headingId = useId()
  const queryClient = useQueryClient()
  const [form] = Form.useForm<AlertStrategyFormValues>()

  const typesQuery = useQuery(alertTypesQueryOptions)
  const alertTypes = useMemo(() => typesQuery.data ?? [], [typesQuery.data])
  const alertTypeMap = useMemo(
    () => new Map<string, AlertTypeInfo>(alertTypes.map((item) => [item.code, item])),
    [alertTypes],
  )

  const initialValues = useMemo(() => toAlertStrategyFormValues(strategy), [strategy])

  useEffect(() => {
    form.setFieldsValue(initialValues)
  }, [form, initialValues])

  const updateMutation = useActionMutation<AlertStrategyFormValues, AlertStrategyItem>({
    mutationFn: (values) => {
      const parsed = alertStrategyFormSchema.parse(values)
      return updateAlertStrategy(
        strategy.strategy_id,
        toAlertStrategyUpdateInput(parsed, alertTypeMap),
      )
    },
    successMessage: '项目告警策略已保存',
    invalidateKeys: [ALERTS_QUERY_KEY],
    onSuccess: (updated) => {
      queryClient.setQueryData(projectAlertStrategyQueryOptions(project.id).queryKey, updated)
    },
  })

  const toggleEnabledMutation = useActionMutation<AlertStrategyItem, AlertStrategyItem>({
    mutationFn: (current) =>
      updateAlertStrategy(current.strategy_id, { enabled: !current.enabled }),
    successMessage: (_, current) => (current.enabled ? '项目告警策略已停用' : '项目告警策略已启用'),
    invalidateKeys: [ALERTS_QUERY_KEY],
    onSuccess: (updated) => {
      queryClient.setQueryData(projectAlertStrategyQueryOptions(project.id).queryKey, updated)
    },
  })

  return (
    <div className="flex animate-fade-up flex-col gap-4 motion-reduce:animate-none">
      {/* 策略详情摘要头部 */}
      <section
        aria-labelledby={headingId}
        className="rounded-xl border border-line bg-card p-5 shadow-card"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                aria-hidden
                className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary"
              >
                <ShieldCheck size={17} strokeWidth={1.75} />
              </span>
              <h2 id={headingId} className="truncate text-base font-semibold text-fg">
                {strategy.name}
              </h2>
              <EnumTag
                enumDef={AlertStrategyStatus}
                value={strategy.enabled ? 'enabled' : 'disabled'}
              />
              <EnumTag enumDef={AlertScope} value={strategy.scope} />
            </div>

            {strategy.description && (
              <p className="mt-2 max-w-3xl text-xs leading-relaxed text-fg-2">
                {strategy.description}
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-fg-3">
              <span className="inline-flex items-center gap-1.5">
                <BellRing size={13} strokeWidth={1.75} aria-hidden />
                监控规则：
                <span className="font-medium text-fg-2 tabular-nums">
                  {formatNumber(strategy.rules.length)} 条
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                通知渠道：
                {renderChannelSummary(strategy)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users size={13} strokeWidth={1.75} aria-hidden />
                接收人：
                <span className="font-medium text-fg-2 tabular-nums">
                  {strategy.receiver_ids.length > 0
                    ? `${formatNumber(strategy.receiver_ids.length)} 人`
                    : '未指定'}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock size={13} strokeWidth={1.75} aria-hidden />
                更新于{' '}
                <span className="text-fg-2 tabular-nums">
                  {formatDateTime(strategy.updated_at)}
                </span>
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              htmlType="button"
              danger={strategy.enabled}
              loading={toggleEnabledMutation.isPending}
              icon={
                strategy.enabled ? (
                  <PowerOff size={15} strokeWidth={1.75} aria-hidden />
                ) : (
                  <Power size={15} strokeWidth={1.75} aria-hidden />
                )
              }
              onClick={() => toggleEnabledMutation.mutate(strategy)}
            >
              {strategy.enabled ? '停用策略' : '启用策略'}
            </Button>
          </div>
        </div>
      </section>

      {/* 策略本身与规则参数编辑表单 */}
      <section className="rounded-xl border border-line bg-card p-5 shadow-card">
        <div className="mb-4 border-b border-line pb-3">
          <h2 className="text-[15px] font-semibold text-fg">策略配置详情与修改</h2>
          <p className="mt-0.5 text-xs text-fg-3">
            当前策略为项目独立运行时策略，修改名称、描述、通知渠道、接收人或告警规则参数仅对本项目生效。
          </p>
        </div>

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

        <Form<AlertStrategyFormValues>
          form={form}
          layout="vertical"
          initialValues={initialValues}
          preserve
          scrollToFirstError={{ focus: true }}
          onFinish={(values) => updateMutation.mutate(values)}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          <AlertStrategyFormFields
            form={form}
            strategy={strategy}
            alertTypes={alertTypes}
            alertTypeMap={alertTypeMap}
            typesLoading={typesQuery.isFetching}
            hideScope
            memberProjectId={project.id}
            namePlaceholder={`例如：${project.name}告警策略`}
          />

          <div className="mt-1 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4 sm:col-span-2">
            <Button
              type="primary"
              htmlType="submit"
              loading={updateMutation.isPending}
              icon={<Save size={15} strokeWidth={1.75} aria-hidden />}
            >
              保存策略配置
            </Button>
          </div>
        </Form>
      </section>
    </div>
  )
}

/**
 * 项目详情 · 告警策略配置页签：
 * 1. 查询 `/api/v1/alerts/projects/{project_id}/strategy` 判断当前项目是否已配置策略
 * 2. 未配置时加载 `/api/v1/alerts/strategies/templates` 引导用户选择模板并生成项目策略
 * 3. 已配置时展示策略详情，支持启用 / 停用策略，并复用 `AlertStrategyFormFields` 直接修改策略本身（`PUT /api/v1/alerts/strategies/{strategy_id}`）
 * 4. 已配置策略不允许重新选择模板，避免覆盖项目已自定义的渠道、接收人与规则参数
 */
export const ProjectAlertStrategyTab = ({ project }: ProjectAlertStrategyTabProps) => {
  const queryClient = useQueryClient()
  const emptyHeadingId = useId()
  const [selectedTemplate, setSelectedTemplate] = useState<AlertStrategyOption | undefined>()

  const strategyQuery = useQuery(projectAlertStrategyQueryOptions(project.id))

  const initMutation = useActionMutation<number, AlertStrategyItem>({
    mutationFn: (templateId) => copyAlertStrategyToProject(templateId, { project_id: project.id }),
    successMessage: '已应用告警策略模板，可继续按需调整策略配置',
    invalidateKeys: [ALERTS_QUERY_KEY],
    onSuccess: (created) => {
      queryClient.setQueryData(projectAlertStrategyQueryOptions(project.id).queryKey, created)
    },
  })

  if (strategyQuery.isPending) {
    return (
      <div className="rounded-xl border border-line bg-card p-6 shadow-card">
        <Skeleton active paragraph={{ rows: 6 }} />
      </div>
    )
  }

  if (strategyQuery.isError) {
    return (
      <div className="rounded-xl border border-line bg-card p-5 shadow-card">
        <Alert
          type="error"
          showIcon
          title={getErrorMessage(strategyQuery.error, '项目告警策略加载失败')}
          action={
            <Button
              size="small"
              htmlType="button"
              loading={strategyQuery.isFetching}
              onClick={() => void strategyQuery.refetch()}
            >
              重试
            </Button>
          }
        />
      </div>
    )
  }

  const currentStrategy = strategyQuery.data

  if (!currentStrategy) {
    return (
      <section
        aria-labelledby={emptyHeadingId}
        className="animate-fade-up rounded-xl border border-line bg-card p-5 shadow-card motion-reduce:animate-none sm:p-6"
      >
        <div className="mb-5 flex items-start gap-3 border-b border-line pb-4">
          <span
            aria-hidden
            className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary"
          >
            <Sparkles size={20} strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h2 id={emptyHeadingId} className="text-base font-semibold text-fg">
              为项目选择告警策略模板
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-fg-3">
              当前项目尚未配置告警策略。请先从以下项目策略模板中选择一个初始化策略，应用后可在本页签自由调整策略信息、通知渠道与触发规则。
            </p>
          </div>
        </div>

        <ProjectStrategyTemplatePicker
          selectedId={selectedTemplate?.strategy_id}
          onSelect={setSelectedTemplate}
        />

        <div className="mt-5 flex justify-end border-t border-line pt-4">
          <Button
            type="primary"
            htmlType="button"
            disabled={selectedTemplate === undefined}
            loading={initMutation.isPending}
            onClick={() => {
              if (selectedTemplate) {
                initMutation.mutate(selectedTemplate.strategy_id)
              }
            }}
          >
            应用所选模板
          </Button>
        </div>
      </section>
    )
  }

  return (
    <ConfiguredStrategySection
      key={currentStrategy.strategy_id}
      project={project}
      strategy={currentStrategy}
    />
  )
}
