import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Alert, Button, Empty, Skeleton, Tag } from 'antd'
import { CheckCircle2, FileText, Layers } from 'lucide-react'
import { useEffect, useId, useMemo } from 'react'
import type { AlertStrategyItem, AlertStrategyOption, AlertTypeInfo } from '@/api/alerts'
import {
  alertStrategyDetailQueryOptions,
  alertStrategyTemplatesQueryOptions,
  alertTypesQueryOptions,
} from '@/api/alerts'
import { EnumTag } from '@/components/EnumTag'
import { AlertLevel } from '@/constants/enums'
import { formatNumber } from '@/lib/format'
import { getErrorMessage } from '@/lib/http'

export interface ProjectStrategyTemplatePickerProps {
  /** 当前选中的策略模板 ID */
  selectedId?: number
  /** 切换选中模板回调 */
  onSelect: (template: AlertStrategyOption) => void
  /** 是否启用模板列表查询 */
  enabled?: boolean
}

/**
 * 渲染策略模板的通知渠道摘要标签
 * @param detail - 模板策略详情
 */
const renderChannelTags = (detail: AlertStrategyItem) => {
  const tags: string[] = []
  if (detail.channel_settings.inapp?.enabled) {
    tags.push('站内信')
  }
  if (detail.channel_settings.email?.enabled) {
    const winCount = detail.channel_settings.email.windows.length
    tags.push(winCount > 0 ? `邮件（${winCount} 个时段）` : '邮件（全天）')
  }
  if (tags.length === 0) {
    return <span className="text-xs text-fg-3">未开启通知渠道</span>
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {tags.map((label) => (
        <Tag key={label} variant="filled" className="me-0">
          {label}
        </Tag>
      ))}
    </div>
  )
}

/**
 * 项目告警策略模板选择器（接口：GET /api/v1/alerts/strategies/templates）
 * 支持单选策略模板卡片，并实时预览所选模板包含的通知渠道与告警规则明细。
 */
export const ProjectStrategyTemplatePicker = ({
  selectedId,
  onSelect,
  enabled = true,
}: ProjectStrategyTemplatePickerProps) => {
  const radioName = useId()
  const templatesQuery = useQuery({
    ...alertStrategyTemplatesQueryOptions,
    enabled,
  })
  const typesQuery = useQuery({
    ...alertTypesQueryOptions,
    enabled,
  })

  const templates = useMemo(() => templatesQuery.data ?? [], [templatesQuery.data])
  const alertTypeMap = useMemo(
    () => new Map<string, AlertTypeInfo>((typesQuery.data ?? []).map((t) => [t.code, t])),
    [typesQuery.data],
  )

  /** 列表加载完成后，若尚未选中有效模板则默认选中第一项，减少用户多余点击 */
  useEffect(() => {
    if (templates.length === 0) return
    const exists = templates.some((item) => item.strategy_id === selectedId)
    if (!exists) {
      onSelect(templates[0])
    }
  }, [templates, selectedId, onSelect])

  const previewQuery = useQuery(
    alertStrategyDetailQueryOptions(selectedId, enabled && selectedId !== undefined),
  )

  if (templatesQuery.isPending) {
    return (
      <div className="rounded-xl border border-line bg-sunken p-5">
        <Skeleton active paragraph={{ rows: 4 }} />
      </div>
    )
  }

  if (templatesQuery.isError) {
    return (
      <Alert
        type="error"
        showIcon
        title={getErrorMessage(templatesQuery.error, '项目策略模板列表加载失败')}
        action={
          <Button
            size="small"
            htmlType="button"
            loading={templatesQuery.isFetching}
            onClick={() => void templatesQuery.refetch()}
          >
            重试
          </Button>
        }
      />
    )
  }

  if (templates.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-line-strong bg-sunken px-6 py-10">
        <Empty description="暂无可选的项目策略模板，请先前往告警与通知管理创建项目级策略模板">
          <Link to="/user-service/alerts">
            <Button type="primary" htmlType="button">
              前往告警与通知管理
            </Button>
          </Link>
        </Empty>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className="mb-2.5 block w-full p-0 text-xs font-medium text-fg-2">
          可选项目策略模板（共 {formatNumber(templates.length)} 个）
        </legend>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {templates.map((template) => {
            const checked = template.strategy_id === selectedId
            return (
              <label
                key={template.strategy_id}
                className={`group relative flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary ${
                  checked
                    ? 'border-primary bg-primary-soft/35 shadow-2xs'
                    : 'border-line bg-card hover:border-line-strong hover:bg-sunken/50'
                }`}
              >
                <input
                  type="radio"
                  name={radioName}
                  value={template.strategy_id}
                  checked={checked}
                  onChange={() => onSelect(template)}
                  className="mt-1 size-4 shrink-0 cursor-pointer accent-primary"
                />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-fg">{template.name}</span>
                    {checked && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
                        <CheckCircle2 size={14} strokeWidth={2} aria-hidden />
                        已选
                      </span>
                    )}
                  </span>
                  <span className="line-clamp-2 text-xs leading-relaxed text-fg-3">
                    {template.description || '暂无模板描述'}
                  </span>
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>

      {selectedId !== undefined && (
        <div className="rounded-xl border border-line bg-sunken p-4">
          <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-fg-2">
            <Layers size={14} strokeWidth={1.75} aria-hidden />
            所选模板初始配置预览
          </div>

          {previewQuery.isPending ? (
            <Skeleton active title={false} paragraph={{ rows: 2 }} />
          ) : previewQuery.isError || !previewQuery.data ? (
            <p className="text-xs text-fg-3">
              模板规则明细预览加载失败，仍可直接应用所选模板并在后续自由调整配置。
            </p>
          ) : (
            <div className="flex flex-col gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-fg-2">
                <div className="flex items-center gap-2">
                  <span className="text-fg-3">默认通知渠道：</span>
                  {renderChannelTags(previewQuery.data)}
                </div>
                <div>
                  <span className="text-fg-3">包含规则：</span>
                  <span className="font-medium text-fg tabular-nums">
                    {formatNumber(previewQuery.data.rules.length)} 条
                  </span>
                </div>
              </div>

              {previewQuery.data.rules.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {previewQuery.data.rules.map((rule) => {
                    const typeInfo = alertTypeMap.get(rule.type_code)
                    const validLevel = AlertLevel.values.find((lvl) => lvl === rule.level)
                    return (
                      <div
                        key={rule.rule_id ?? rule.type_code}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs text-fg"
                      >
                        <FileText size={13} strokeWidth={1.75} className="text-fg-3" aria-hidden />
                        <span className="font-medium">{typeInfo?.name ?? rule.type_code}</span>
                        {validLevel && <EnumTag enumDef={AlertLevel} value={validLevel} />}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
