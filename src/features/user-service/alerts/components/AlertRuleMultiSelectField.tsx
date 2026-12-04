import { Checkbox, Form } from 'antd'
import { CheckCheck } from 'lucide-react'
import type { AlertParamOptionValue, AlertTypeInfo, NormalizedAlertParamField } from '@/api/alerts'
import { EnumTag } from '@/components/EnumTag'
import { AlertLevel } from '@/constants/enums'

interface AlertRuleMultiSelectFieldProps {
  controlId: string
  field: NormalizedAlertParamField
  alertType?: AlertTypeInfo
  selectedList: unknown[]
  fieldHasError: boolean
  describedBy?: string
  onToggleOption: (optionValue: AlertParamOptionValue, checked: boolean) => void
  onSelectAll: () => void
  onBlur?: () => void
}

/**
 * 规则参数 · 多选数组控件（如任务状态 / 质检状态集合）：
 * 展示状态对应的告警级别标签、描述说明，并支持一键全选。
 */
export const AlertRuleMultiSelectField = ({
  controlId,
  field,
  alertType,
  selectedList,
  fieldHasError,
  describedBy,
  onToggleOption,
  onSelectAll,
  onBlur,
}: AlertRuleMultiSelectFieldProps) => {
  const descId = field.description ? `${controlId}-desc` : undefined
  const allChecked =
    field.options.length > 0 && field.options.every((opt) => selectedList.includes(opt.value))

  return (
    <fieldset
      aria-describedby={describedBy}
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

      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        {field.description ? (
          <p id={descId} className="text-[11px] leading-relaxed text-fg-3">
            {field.description}
          </p>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2 text-[11px] text-fg-3">
          <span className="tabular-nums">
            已选 <strong className="font-medium text-fg-2">{selectedList.length}</strong> /{' '}
            {field.options.length}
          </span>
          {!allChecked && field.options.length > 1 && (
            <button
              type="button"
              onClick={onSelectAll}
              className="inline-flex min-h-6 cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 font-medium text-primary transition-colors hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <CheckCheck size={12} strokeWidth={1.75} aria-hidden />
              全选
            </button>
          )}
        </div>
      </div>

      <Form.Item noStyle validateStatus={fieldHasError ? 'error' : ''}>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {field.options.map((opt) => {
            const checked = selectedList.includes(opt.value)
            const stateLevel = alertType?.state_levels?.[String(opt.value)]
            return (
              <label
                key={String(opt.value)}
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 transition-colors motion-reduce:transition-none ${
                  fieldHasError
                    ? 'border-danger bg-danger-soft/20'
                    : checked
                      ? 'border-primary bg-card shadow-2xs ring-1 ring-primary/15'
                      : 'border-line bg-card/80 hover:border-line-strong hover:bg-card'
                }`}
              >
                <Checkbox
                  checked={checked}
                  className="mt-0.5"
                  onChange={(e) => onToggleOption(opt.value, e.target.checked)}
                  onBlur={() => onBlur?.()}
                />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-xs font-medium text-fg">{opt.label}</span>
                    {stateLevel && <EnumTag enumDef={AlertLevel} value={stateLevel} />}
                  </span>
                  {opt.description && (
                    <span className="text-[11px] leading-snug text-fg-3">{opt.description}</span>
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
