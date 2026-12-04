import { Checkbox, Form, Input, InputNumber, Select, Switch } from 'antd'
import { RotateCcw, SlidersHorizontal } from 'lucide-react'
import type { ReactNode, Ref } from 'react'
import { useId, useMemo } from 'react'
import type { AlertParamOptionValue, AlertTypeInfo, NormalizedAlertParamField } from '@/api/alerts'
import {
  areRuleParamsEqual,
  normalizeAlertParamFields,
  resolveEffectiveRuleParams,
  resolveRuleDefaultParams,
  validateAlertRuleParams,
} from '@/api/alerts'
import { EnumTag } from '@/components/EnumTag'
import { AlertLevel } from '@/constants/enums'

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

/** 单控件参数项的统一标签、错误态隔离与底部辅助文案包装 */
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
    <Form.Item noStyle validateStatus={fieldHasError ? 'error' : ''}>
      {children}
    </Form.Item>
    {helperText && (
      <p id={descId} className="mt-1 text-[11px] leading-relaxed text-fg-3">
        {helperText}
      </p>
    )}
  </div>
)

/** 拼接数值型字段的占位提示文案 */
const buildNumberPlaceholder = (field: NormalizedAlertParamField): string =>
  field.min !== undefined && field.max !== undefined
    ? `${field.min} ~ ${field.max}`
    : `请输入${field.label}`

/** 拼接数值型字段底部的持久化辅助说明（含数值区间约束，避免仅依赖 placeholder） */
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

/** 合并字段自身说明 ID 与外层 Form.Item 错误提示 ID */
const mergeDescribedBy = (
  descId: string | undefined,
  fieldHasError: boolean,
  formErrorDescribedBy: string | undefined,
): string | undefined =>
  [descId, fieldHasError ? formErrorDescribedBy : undefined].filter(Boolean).join(' ') || undefined

/**
 * 告警规则参数动态配置组件：
 * 基于 `/api/v1/alerts/types` 返回的 `param_schema`、`default_params` 与 `state_levels` 渲染可交互表单控件，
 * 支持多选触发状态（含状态告警级别标签）、比较运算符下拉、数值阈值、布尔开关与标签列表等规则参数配置。
 * @param props - 告警类型元数据及受控 value / onChange
 */
export const AlertRuleParamsPlaceholder = ({
  alertType,
  value,
  onChange,
  onBlur,
  loading = false,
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

  const hasUnmatchedFallback = !alertType && value !== undefined && Object.keys(value).length > 0

  if (!alertType && !hasUnmatchedFallback) {
    return (
      <div
        ref={ref}
        className="rounded-lg border border-dashed border-line bg-sunken px-3 py-2.5 text-xs text-fg-3"
      >
        {loading ? '正在加载规则参数配置…' : '选择告警规则后即可配置触发条件与阈值参数。'}
      </div>
    )
  }

  if (fields.length === 0) {
    return (
      <div
        ref={ref}
        className="rounded-lg border border-line bg-sunken px-3 py-2.5 text-xs text-fg-3"
      >
        该规则无额外可配置参数，满足事件条件时直接触发。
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
    <div ref={ref} className="rounded-lg border border-line bg-sunken p-3">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-2">
          <SlidersHorizontal size={13} strokeWidth={1.75} aria-hidden />
          规则参数配置
        </span>
        {alertType &&
          (isModified ? (
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-primary transition-colors hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <RotateCcw size={12} strokeWidth={1.75} aria-hidden />
              恢复默认
            </button>
          ) : (
            <span className="rounded-full bg-card px-2 py-0.5 text-[11px] text-fg-3">默认参数</span>
          ))}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {fields.map((field) => {
          const controlId = `${baseId}-${field.key}`
          const rawVal = effectiveParams[field.key]
          const fieldHasError = hasFormError && issueMap.has(field.key)

          if (field.kind === 'multi_select') {
            const descId = field.description ? `${controlId}-desc` : undefined
            const selectedList = Array.isArray(rawVal) ? rawVal : []
            return (
              <fieldset
                key={field.key}
                aria-describedby={mergeDescribedBy(descId, fieldHasError, formErrorDescribedBy)}
                aria-invalid={fieldHasError || undefined}
                className="m-0 min-w-0 border-0 p-0 sm:col-span-2"
              >
                <legend className="mb-1 block w-full p-0 text-xs font-medium text-fg">
                  {field.label}
                  {field.required && (
                    <span aria-hidden="true" className="ms-0.5 text-danger">
                      *
                    </span>
                  )}
                </legend>
                {field.description && (
                  <p id={descId} className="mb-2 text-[11px] leading-relaxed text-fg-3">
                    {field.description}
                  </p>
                )}
                <Form.Item noStyle validateStatus={fieldHasError ? 'error' : ''}>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {field.options.map((opt) => {
                      const checked = selectedList.includes(opt.value)
                      const stateLevel = alertType?.state_levels?.[String(opt.value)]
                      return (
                        <label
                          key={String(opt.value)}
                          className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 transition-colors ${
                            fieldHasError
                              ? 'border-danger bg-card'
                              : checked
                                ? 'border-primary/50 bg-card shadow-2xs'
                                : 'border-line bg-card/70 hover:border-line-strong hover:bg-card'
                          }`}
                        >
                          <Checkbox
                            checked={checked}
                            className="mt-0.5"
                            onChange={(e) => handleToggleOption(field, opt.value, e.target.checked)}
                            onBlur={() => onBlur?.()}
                          />
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="text-xs font-medium text-fg">{opt.label}</span>
                              {stateLevel && <EnumTag enumDef={AlertLevel} value={stateLevel} />}
                            </span>
                            {opt.description && (
                              <span className="text-[11px] leading-snug text-fg-3">
                                {opt.description}
                              </span>
                            )}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </Form.Item>
              </fieldset>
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
                className={`flex min-w-0 items-center justify-between gap-3 rounded-lg border border-line bg-card px-3 py-2 ${singleFieldSpanClass}`}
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
