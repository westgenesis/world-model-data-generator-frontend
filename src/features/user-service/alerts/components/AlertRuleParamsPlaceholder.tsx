import { Form, Input, InputNumber, Select, Switch } from 'antd'
import { CircleCheck, RotateCcw, SlidersHorizontal } from 'lucide-react'
import type { ReactNode, Ref } from 'react'
import { useId, useMemo } from 'react'
import type { AlertParamOptionValue, AlertTypeInfo, NormalizedAlertParamField } from '@/api/alerts'
import {
  areRuleParamsEqual,
  normalizeAlertParamFields,
  resolveEffectiveRuleParams,
  resolveRuleDefaultParams,
  summarizeRuleCondition,
  validateAlertRuleParams,
} from '@/api/alerts'
import { AlertRuleMultiSelectField } from './AlertRuleMultiSelectField'

export interface AlertRuleParamsPlaceholderProps {
  /** 当前选中的内置告警类型（含 default_params、param_schema 与 state_levels） */
  alertType?: AlertTypeInfo
  /** 受控规则参数值 */
  value?: Record<string, unknown>
  /** 参数变更回调 */
  onChange?: (nextParams: Record<string, unknown>) => void
  /** 失焦回调（由外层 Form.Item 注入，用于按失焦时机触发校验） */
  onBlur?: () => void
  /** 是否正在加载内置告警类型定义 */
  loading?: boolean
  /** 规则卡片收起时隐藏内联条件摘要，避免与折叠摘要重复渲染 */
  hideSummary?: boolean
  /** 外层 Form.Item 注入的校验提示关联 ID */
  'aria-describedby'?: string
  /** 外层 Form.Item 注入的错误状态标识 */
  'aria-invalid'?: boolean | 'true' | 'false'
  /** 容器引用（支持表单校验失败自动滚动定位） */
  ref?: Ref<HTMLDivElement>
}

interface ParamFieldShellProps {
  controlId: string
  label: string
  required: boolean
  helperText?: string
  descId?: string
  fieldHasError: boolean
  spanClassName?: string
  children: ReactNode
}

/**
 * 单控件参数项的统一标签、前置辅助说明与错误态包装：
 * 辅助说明置于输入框上方，避免下拉浮层或软键盘遮挡填写要求。
 */
const ParamFieldShell = ({
  controlId,
  label,
  required,
  helperText,
  descId,
  fieldHasError,
  spanClassName = '',
  children,
}: ParamFieldShellProps) => (
  <div className={`flex min-w-0 flex-col ${spanClassName}`}>
    <label htmlFor={controlId} className="mb-1 text-xs font-medium text-fg">
      {label}
      {required && (
        <span aria-hidden="true" className="ms-0.5 text-danger">
          *
        </span>
      )}
    </label>
    {helperText && (
      <p id={descId} className="mb-1.5 text-[11px] leading-relaxed text-fg-3">
        {helperText}
      </p>
    )}
    <div className="mt-auto">
      <Form.Item noStyle validateStatus={fieldHasError ? 'error' : ''}>
        {children}
      </Form.Item>
    </div>
  </div>
)

/** 拼接数值型字段的占位提示文案 */
const buildNumberPlaceholder = (field: NormalizedAlertParamField): string =>
  field.min !== undefined && field.max !== undefined
    ? `${field.min} ~ ${field.max}`
    : `请输入${field.label}`

/** 拼接数值型字段的持久化辅助说明（含数值区间约束，避免仅依赖 placeholder） */
const buildNumberHelperText = (field: NormalizedAlertParamField): string | undefined => {
  const rangeHint =
    field.min !== undefined && field.max !== undefined
      ? `取值范围：${field.min} ~ ${field.max}`
      : field.min !== undefined
        ? `不小于 ${field.min}`
        : field.max !== undefined
          ? `不大于 ${field.max}`
          : undefined
  if (!rangeHint) return field.description
  return field.description ? `${field.description}（${rangeHint}）` : rangeHint
}

/** 合并字段自身说明 ID 与外层 Form.Item 错误提示 ID（仅在字段处于无效态时关联错误 ID） */
const mergeDescribedBy = (
  descId: string | undefined,
  fieldHasError: boolean,
  formErrorDescribedBy: string | undefined,
): string | undefined =>
  [descId, fieldHasError ? formErrorDescribedBy : undefined].filter(Boolean).join(' ') || undefined

/**
 * 告警规则参数动态配置组件：
 * 基于 `/api/v1/alerts/types` 返回的 `param_schema`、`default_params` 与 `state_levels` 渲染可交互表单控件。
 */
export const AlertRuleParamsPlaceholder = ({
  alertType,
  value,
  onChange,
  onBlur,
  loading = false,
  hideSummary = false,
  'aria-describedby': formErrorDescribedBy,
  'aria-invalid': ariaInvalid,
  ref,
}: AlertRuleParamsPlaceholderProps) => {
  const baseId = useId()
  const hasFormError = ariaInvalid === true || ariaInvalid === 'true'

  const effectiveParams = useMemo(
    () => resolveEffectiveRuleParams(alertType, value),
    [alertType, value],
  )
  const defaultParams = useMemo(() => resolveRuleDefaultParams(alertType), [alertType])
  const fields = useMemo(() => normalizeAlertParamFields(alertType, value), [alertType, value])

  const issueMap = useMemo(() => {
    if (!hasFormError) return new Map<string, string>()
    const issues = validateAlertRuleParams(alertType, value)
    return new Map(issues.map((issue) => [issue.key, issue.message]))
  }, [hasFormError, alertType, value])

  const conditionSummary = useMemo(
    () => summarizeRuleCondition(alertType, value),
    [alertType, value],
  )

  const hasUnmatchedFallback = !alertType && value !== undefined && Object.keys(value).length > 0

  if (!alertType && !hasUnmatchedFallback) {
    return (
      <div
        ref={ref}
        className="flex items-center gap-2 rounded-xl border border-dashed border-line bg-sunken/60 px-3.5 py-3 text-xs text-fg-3"
      >
        <SlidersHorizontal
          size={14}
          strokeWidth={1.75}
          className="shrink-0 text-fg-3"
          aria-hidden
        />
        <span>
          {loading ? '正在加载规则参数配置…' : '选择告警规则后即可配置触发条件与阈值参数。'}
        </span>
      </div>
    )
  }

  if (fields.length === 0) {
    return (
      <div
        ref={ref}
        className="flex items-center gap-2 rounded-xl border border-line bg-sunken/60 px-3.5 py-2.5 text-xs text-fg-2"
      >
        <CircleCheck size={14} strokeWidth={1.75} className="shrink-0 text-success" aria-hidden />
        <span>该规则无额外可配置参数，满足事件条件时直接触发。</span>
      </div>
    )
  }

  const isModified = Boolean(alertType) && !areRuleParamsEqual(effectiveParams, defaultParams)

  /** 更新单个参数键；若当前已处于错误态则在修正后立即复检以清除错误 */
  const updateParam = (key: string, nextFieldValue: unknown) => {
    onChange?.({ ...effectiveParams, [key]: nextFieldValue })
    if (hasFormError) onBlur?.()
  }

  /** 将所有参数一键恢复为内置告警类型的 default_params */
  const handleResetDefaults = () => {
    if (!alertType) return
    onChange?.(resolveRuleDefaultParams(alertType))
    if (hasFormError) onBlur?.()
  }

  /** 切换多选数组型参数（按 schema.options 声明顺序保持结果稳定） */
  const handleToggleOption = (
    field: NormalizedAlertParamField,
    optionValue: AlertParamOptionValue,
    checked: boolean,
  ) => {
    const currentList = Array.isArray(effectiveParams[field.key])
      ? (effectiveParams[field.key] as unknown[])
      : []
    const nextSet = new Set<unknown>(currentList)
    if (checked) nextSet.add(optionValue)
    else nextSet.delete(optionValue)

    const knownOptionSet = new Set<unknown>(field.options.map((opt) => opt.value))
    const orderedKnown = field.options.map((opt) => opt.value).filter((v) => nextSet.has(v))
    const preservedUnknown = currentList.filter((v) => !knownOptionSet.has(v) && nextSet.has(v))
    updateParam(field.key, [...orderedKnown, ...preservedUnknown])
  }

  const singleFieldSpanClass = fields.length === 1 ? 'sm:col-span-2' : ''

  return (
    <div ref={ref} className="rounded-xl border border-line bg-sunken/65 p-3.5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-line/80 pb-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-fg-2">
            <SlidersHorizontal size={13} strokeWidth={1.75} className="text-primary" aria-hidden />
            规则参数配置
          </span>
          {alertType && !hasFormError && !hideSummary && (
            <span className="max-w-full truncate rounded-md border border-line bg-card px-2 py-0.5 text-[11px] text-fg-2">
              {conditionSummary}
            </span>
          )}
        </div>
        {alertType &&
          (isModified ? (
            <div className="flex items-center gap-1.5">
              <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-primary">
                已自定义
              </span>
              <button
                type="button"
                onClick={handleResetDefaults}
                className="inline-flex min-h-6 cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-primary transition-colors hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <RotateCcw size={12} strokeWidth={1.75} aria-hidden />
                恢复默认
              </button>
            </div>
          ) : (
            <span className="rounded-full border border-line bg-card px-2.5 py-0.5 text-[11px] text-fg-3">
              默认参数
            </span>
          ))}
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        {fields.map((field) => {
          const controlId = `${baseId}-${field.key}`
          const rawVal = effectiveParams[field.key]
          const fieldHasError = hasFormError && issueMap.has(field.key)

          if (field.kind === 'multi_select') {
            const descId = field.description ? `${controlId}-desc` : undefined
            const selectedList = Array.isArray(rawVal) ? rawVal : []
            return (
              <AlertRuleMultiSelectField
                key={field.key}
                controlId={controlId}
                field={field}
                alertType={alertType}
                selectedList={selectedList}
                fieldHasError={fieldHasError}
                describedBy={mergeDescribedBy(descId, fieldHasError, formErrorDescribedBy)}
                onToggleOption={(optVal, checked) => handleToggleOption(field, optVal, checked)}
                onSelectAll={() =>
                  updateParam(
                    field.key,
                    field.options.map((opt) => opt.value),
                  )
                }
                onBlur={onBlur}
              />
            )
          }

          if (field.kind === 'select') {
            const selectedOption = field.options.find((opt) => opt.value === rawVal)
            const helperText =
              field.description && selectedOption?.description
                ? `${field.description}（${selectedOption.description}）`
                : (field.description ?? selectedOption?.description)
            const descId = helperText ? `${controlId}-desc` : undefined
            return (
              <ParamFieldShell
                key={field.key}
                controlId={controlId}
                label={field.label}
                required={field.required}
                helperText={helperText}
                descId={descId}
                fieldHasError={fieldHasError}
                spanClassName={singleFieldSpanClass}
              >
                <Select<AlertParamOptionValue>
                  id={controlId}
                  className="w-full"
                  placeholder={`请选择${field.label}`}
                  aria-describedby={mergeDescribedBy(descId, fieldHasError, formErrorDescribedBy)}
                  aria-invalid={fieldHasError || undefined}
                  value={
                    typeof rawVal === 'string' || typeof rawVal === 'number' ? rawVal : undefined
                  }
                  options={field.options}
                  labelRender={(labelProps) => {
                    const matched = field.options.find((opt) => opt.value === labelProps.value)
                    if (!matched || String(matched.value) === matched.label) return labelProps.label
                    return (
                      <span>
                        <span>{matched.label}</span>
                        <span className="ms-1.5 font-mono text-xs text-fg-3">
                          ({String(matched.value)})
                        </span>
                      </span>
                    )
                  }}
                  optionRender={(oriOption) => {
                    const optData = oriOption.data
                    return (
                      <div className="flex flex-col py-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-fg">{optData.label}</span>
                          {String(optData.value) !== optData.label && (
                            <span className="rounded bg-sunken px-1.5 py-0.5 font-mono text-[11px] text-fg-3">
                              {String(optData.value)}
                            </span>
                          )}
                        </div>
                        {optData.description && (
                          <span className="mt-0.5 text-[11px] leading-snug whitespace-normal text-fg-3">
                            {optData.description}
                          </span>
                        )}
                      </div>
                    )
                  }}
                  onChange={(nextVal) => updateParam(field.key, nextVal)}
                  onBlur={() => onBlur?.()}
                />
              </ParamFieldShell>
            )
          }

          if (field.kind === 'number' || field.kind === 'integer') {
            const helperText = buildNumberHelperText(field)
            const descId = helperText ? `${controlId}-desc` : undefined
            return (
              <ParamFieldShell
                key={field.key}
                controlId={controlId}
                label={field.label}
                required={field.required}
                helperText={helperText}
                descId={descId}
                fieldHasError={fieldHasError}
                spanClassName={singleFieldSpanClass}
              >
                <InputNumber
                  id={controlId}
                  className="w-full"
                  min={field.min}
                  max={field.max}
                  step={field.step}
                  precision={field.kind === 'integer' ? 0 : undefined}
                  suffix={field.unit}
                  placeholder={buildNumberPlaceholder(field)}
                  aria-describedby={mergeDescribedBy(descId, fieldHasError, formErrorDescribedBy)}
                  aria-invalid={fieldHasError || undefined}
                  value={typeof rawVal === 'number' && Number.isFinite(rawVal) ? rawVal : null}
                  onChange={(nextVal) => updateParam(field.key, nextVal)}
                  onBlur={() => onBlur?.()}
                />
              </ParamFieldShell>
            )
          }

          if (field.kind === 'boolean') {
            const descId = field.description ? `${controlId}-desc` : undefined
            return (
              <div
                key={field.key}
                className={`flex min-w-0 items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5 ${singleFieldSpanClass}`}
              >
                <div className="min-w-0">
                  <label
                    htmlFor={controlId}
                    className="block cursor-pointer text-xs font-medium text-fg"
                  >
                    {field.label}
                  </label>
                  {field.description && (
                    <p id={descId} className="mt-0.5 text-[11px] leading-snug text-fg-3">
                      {field.description}
                    </p>
                  )}
                </div>
                <Form.Item noStyle validateStatus={fieldHasError ? 'error' : ''}>
                  <Switch
                    id={controlId}
                    size="small"
                    checkedChildren="是"
                    unCheckedChildren="否"
                    aria-describedby={descId}
                    checked={Boolean(rawVal)}
                    onChange={(checked) => updateParam(field.key, checked)}
                  />
                </Form.Item>
              </div>
            )
          }

          if (field.kind === 'tags') {
            const descId = field.description ? `${controlId}-desc` : undefined
            return (
              <ParamFieldShell
                key={field.key}
                controlId={controlId}
                label={field.label}
                required={field.required}
                helperText={field.description}
                descId={descId}
                fieldHasError={fieldHasError}
                spanClassName="sm:col-span-2"
              >
                <Select<string[]>
                  id={controlId}
                  mode="tags"
                  className="w-full"
                  tokenSeparators={[',', '，']}
                  placeholder={`输入${field.label}后按回车添加`}
                  aria-describedby={mergeDescribedBy(descId, fieldHasError, formErrorDescribedBy)}
                  aria-invalid={fieldHasError || undefined}
                  value={Array.isArray(rawVal) ? rawVal.map((item) => String(item)) : []}
                  onChange={(vals) => {
                    const parsed =
                      field.itemType === 'number' || field.itemType === 'integer'
                        ? vals.map((v) => Number(v)).filter((n) => Number.isFinite(n))
                        : vals.map((v) => v.trim()).filter(Boolean)
                    updateParam(field.key, parsed)
                  }}
                  onBlur={() => onBlur?.()}
                />
              </ParamFieldShell>
            )
          }

          const descId = field.description ? `${controlId}-desc` : undefined
          return (
            <ParamFieldShell
              key={field.key}
              controlId={controlId}
              label={field.label}
              required={field.required}
              helperText={field.description}
              descId={descId}
              fieldHasError={fieldHasError}
              spanClassName={singleFieldSpanClass}
            >
              <Input
                id={controlId}
                allowClear
                placeholder={`请输入${field.label}`}
                aria-describedby={mergeDescribedBy(descId, fieldHasError, formErrorDescribedBy)}
                aria-invalid={fieldHasError || undefined}
                value={typeof rawVal === 'string' ? rawVal : rawVal != null ? String(rawVal) : ''}
                onChange={(e) => updateParam(field.key, e.target.value)}
                onBlur={() => onBlur?.()}
              />
            </ParamFieldShell>
          )
        })}
      </div>
    </div>
  )
}
