import type { FormInstance } from 'antd'
import { Button, Form, Select } from 'antd'
import { Plus, Trash2 } from 'lucide-react'
import { useMemo } from 'react'
import type {
  AlertStrategyFormValues,
  AlertStrategyRuleFormValue,
  AlertTypeInfo,
} from '@/api/alerts'
import {
  alertStrategyRuleFormSchema,
  resolveRuleDefaultParams,
  validateAlertRuleParams,
} from '@/api/alerts'
import { EnumTag } from '@/components/EnumTag'
import { MessageCategory } from '@/constants/enums'
import { zodRule } from '@/lib/form'
import { AlertRuleParamsPlaceholder } from './AlertRuleParamsPlaceholder'

interface AlertStrategyRulesSectionProps {
  /** 外部表单实例，用于在切换规则类型时同步写入默认 params */
  form: FormInstance<AlertStrategyFormValues>
  /** 当前生效范围下的可选告警规则列表 */
  scopedAlertTypes: AlertTypeInfo[]
  /** 全部内置告警类型字典 */
  alertTypeMap: ReadonlyMap<string, AlertTypeInfo>
  /** 是否正在加载内置告警类型 */
  typesLoading: boolean
}

/**
 * 策略表单内的告警规则配置区块（基于 /api/v1/alerts/types 选择规则并写入默认 params）
 * @param props - 表单实例、范围过滤后的规则选项与全量类型字典
 */
export const AlertStrategyRulesSection = ({
  form,
  scopedAlertTypes,
  alertTypeMap,
  typesLoading,
}: AlertStrategyRulesSectionProps) => {
  const watchedRules = Form.useWatch('rules', form)

  const selectedRuleCodes = useMemo(
    () => new Set((watchedRules ?? []).map((item) => item?.type_code).filter(Boolean)),
    [watchedRules],
  )

  return (
    <div className="border-t border-line pt-4 sm:col-span-2">
      <Form.List
        name="rules"
        rules={[
          {
            validator: async (_rule, rules: AlertStrategyRuleFormValue[] | undefined) => {
              if (!rules || rules.length < 1) {
                throw new Error('请至少添加一条告警规则')
              }
              const codes = rules.map((item) => item?.type_code).filter(Boolean)
              if (new Set(codes).size !== codes.length) {
                throw new Error('同一策略下不能重复添加相同的告警规则')
              }
            },
          },
        ]}
      >
        {(fields, { add, remove }, { errors }) => {
          const allScopedSelected =
            scopedAlertTypes.length > 0 && fields.length >= scopedAlertTypes.length

          return (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[13px] font-semibold text-fg">
                    告警规则{' '}
                    <span aria-hidden className="text-danger">
                      *
                    </span>
                  </h3>
                  <p className="mt-0.5 text-xs text-fg-3">
                    从内置告警类型中选择适用规则，并按需调整触发状态或阈值参数。
                  </p>
                </div>
                <Button
                  type="dashed"
                  size="small"
                  htmlType="button"
                  disabled={allScopedSelected || fields.length >= 100}
                  icon={<Plus size={14} strokeWidth={1.75} aria-hidden />}
                  onClick={() => add({ type_code: '', params: {} })}
                >
                  添加规则
                </Button>
              </div>

              {fields.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line bg-sunken px-4 py-6 text-center text-xs text-fg-3">
                  暂未添加告警规则，请点击右上角「添加规则」选择需要监控的告警项。
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {fields.map((field, index) => {
                    const currentRule = watchedRules?.[field.name]
                    const currentCode = currentRule?.type_code
                    const selectedType = currentCode ? alertTypeMap.get(currentCode) : undefined

                    // 若编辑态带入的旧规则不在当前范围列表中，仍保留展示项避免只显示裸 code
                    const selectOptions = [
                      ...scopedAlertTypes,
                      ...(selectedType &&
                      !scopedAlertTypes.some((item) => item.code === selectedType.code)
                        ? [selectedType]
                        : []),
                    ].map((item) => ({
                      value: item.code,
                      label: `${item.name}（${item.module}）`,
                      disabled: selectedRuleCodes.has(item.code) && item.code !== currentCode,
                    }))

                    return (
                      <div key={field.key} className="rounded-xl border border-line bg-card p-3.5">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-fg-2">规则 #{index + 1}</span>
                          <Button
                            type="text"
                            danger
                            size="small"
                            htmlType="button"
                            aria-label={`移除规则 ${index + 1}`}
                            title="移除该规则"
                            icon={<Trash2 size={14} strokeWidth={1.75} aria-hidden />}
                            onClick={() => remove(field.name)}
                          />
                        </div>

                        <Form.Item
                          name={[field.name, 'type_code']}
                          label="规则类型"
                          required
                          rules={[zodRule(alertStrategyRuleFormSchema.shape.type_code)]}
                          className="mb-2.5"
                        >
                          <Select
                            placeholder="请选择内置告警规则"
                            loading={typesLoading}
                            showSearch={{ optionFilterProp: 'label' }}
                            options={selectOptions}
                            onChange={(nextCode: string) => {
                              const info = alertTypeMap.get(nextCode)
                              form.setFields([
                                {
                                  name: ['rules', field.name, 'params'],
                                  value: resolveRuleDefaultParams(info),
                                  errors: [],
                                },
                              ])
                            }}
                          />
                        </Form.Item>

                        {selectedType && (
                          <div className="mb-2.5 flex flex-wrap items-center gap-2 text-xs text-fg-3">
                            <EnumTag enumDef={MessageCategory} value={selectedType.category} />
                            <span>模块：{selectedType.module}</span>
                            <span className="rounded bg-sunken px-1.5 py-0.5 font-mono text-[11px] text-fg-2">
                              {selectedType.code}
                            </span>
                          </div>
                        )}

                        <Form.Item
                          name={[field.name, 'params']}
                          validateTrigger="onBlur"
                          rules={[
                            {
                              validator: async (
                                _rule,
                                val: Record<string, unknown> | undefined,
                              ) => {
                                if (!selectedType) return
                                const issues = validateAlertRuleParams(selectedType, val)
                                if (issues.length > 0) {
                                  throw new Error(issues[0].message)
                                }
                              },
                            },
                          ]}
                          className="mb-0"
                        >
                          <AlertRuleParamsPlaceholder
                            alertType={selectedType}
                            loading={Boolean(currentCode) && typesLoading}
                          />
                        </Form.Item>
                      </div>
                    )
                  })}
                </div>
              )}

              <Form.ErrorList errors={errors} />
            </div>
          )
        }}
      </Form.List>
    </div>
  )
}
