import type { FormInstance } from 'antd'
import { Button, Form, Select } from 'antd'
import { ChevronDown, ChevronUp, LayersPlus, Plus, Siren, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import type {
  AlertStrategyFormValues,
  AlertStrategyRuleFormValue,
  AlertTypeInfo,
} from '@/api/alerts'
import {
  alertStrategyRuleFormSchema,
  areRuleParamsEqual,
  resolveEffectiveRuleParams,
  resolveRuleDefaultParams,
  summarizeRuleCondition,
  validateAlertRuleParams,
} from '@/api/alerts'
import { EnumTag } from '@/components/EnumTag'
import { MessageCategory } from '@/constants/enums'
import { zodRule } from '@/lib/form'
import { AlertRuleParamsPlaceholder } from './AlertRuleParamsPlaceholder'

interface AlertStrategyRulesSectionProps {
  /** 区块锚点 ID（用于抽屉顶部分步导航快速定位） */
  sectionId?: string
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
 * 策略表单内的告警规则配置区块（基于 /api/v1/alerts/types 选择规则并配置触发参数）
 * @param props - 表单实例、范围过滤后的规则选项与全量类型字典
 */
export const AlertStrategyRulesSection = ({
  sectionId,
  form,
  scopedAlertTypes,
  alertTypeMap,
  typesLoading,
}: AlertStrategyRulesSectionProps) => {
  const watchedRules = Form.useWatch('rules', form)
  const [collapsedKeys, setCollapsedKeys] = useState<Set<number>>(() => new Set())

  const selectedRuleCodes = useMemo(
    () => new Set((watchedRules ?? []).map((item) => item?.type_code).filter(Boolean)),
    [watchedRules],
  )

  const unselectedAlertTypes = useMemo(
    () => scopedAlertTypes.filter((item) => !selectedRuleCodes.has(item.code)),
    [scopedAlertTypes, selectedRuleCodes],
  )

  const toggleCollapse = (fieldKey: number) => {
    setCollapsedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(fieldKey)) next.delete(fieldKey)
      else next.add(fieldKey)
      return next
    })
  }

  return (
    <section
      id={sectionId}
      className="scroll-mt-16 rounded-2xl border border-line bg-sunken/45 p-4 sm:col-span-2 sm:p-5"
    >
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

          /** 一键追加当前生效范围下尚未添加的全部内置规则 */
          const handleAddRemainingRules = () => {
            const remaining = unselectedAlertTypes.slice(0, Math.max(0, 100 - fields.length))
            for (const typeInfo of remaining) {
              add({
                type_code: typeInfo.code,
                params: resolveRuleDefaultParams(typeInfo),
              })
            }
          }

          return (
            <div className="flex flex-col gap-3.5">
              {/* 区块标题栏 */}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary"
                  >
                    <Siren size={16} strokeWidth={1.75} />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-fg">
                        告警规则
                        <span aria-hidden="true" className="ms-0.5 text-danger">
                          *
                        </span>
                      </h3>
                      <span className="rounded-full border border-line bg-card px-2 py-0.5 text-[11px] font-medium text-fg-2 tabular-nums">
                        已配 {fields.length}
                        {scopedAlertTypes.length > 0 ? ` / ${scopedAlertTypes.length}` : ''} 条
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-fg-3">
                      选择当前范围适用的内置监控项，并按业务水位调整触发状态或阈值参数。
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {fields.length > 0 && unselectedAlertTypes.length > 0 && (
                    <Button
                      size="small"
                      htmlType="button"
                      disabled={fields.length >= 100}
                      icon={<LayersPlus size={14} strokeWidth={1.75} aria-hidden />}
                      onClick={handleAddRemainingRules}
                    >
                      填入剩余 ({unselectedAlertTypes.length})
                    </Button>
                  )}
                  <Button
                    type="primary"
                    ghost
                    size="small"
                    htmlType="button"
                    disabled={allScopedSelected || fields.length >= 100}
                    icon={<Plus size={14} strokeWidth={1.75} aria-hidden />}
                    onClick={() => add({ type_code: '', params: {} })}
                  >
                    添加规则
                  </Button>
                </div>
              </div>

              {/* 空状态：支持一键点选内置规则快速创建 */}
              {fields.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line-strong bg-card px-4 py-6 text-center">
                  <p className="text-xs font-medium text-fg-2">暂未添加告警规则</p>
                  <p className="mt-1 text-xs text-fg-3">
                    点击右上角「添加规则」，或直接点选下方内置监控项快速填入默认配置：
                  </p>
                  {scopedAlertTypes.length > 0 && (
                    <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                      {scopedAlertTypes.map((typeInfo) => (
                        <button
                          key={typeInfo.code}
                          type="button"
                          onClick={() =>
                            add({
                              type_code: typeInfo.code,
                              params: resolveRuleDefaultParams(typeInfo),
                            })
                          }
                          className="inline-flex min-h-7 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-sunken/70 px-2.5 py-1 text-xs font-medium text-fg transition-colors hover:border-primary/50 hover:bg-primary-soft/50 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <Plus size={13} strokeWidth={2} className="text-primary" aria-hidden />
                          <span>{typeInfo.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {fields.map((field, index) => {
                    const currentRule = watchedRules?.[field.name]
                    const currentCode = currentRule?.type_code
                    const selectedType = currentCode ? alertTypeMap.get(currentCode) : undefined

                    const typeFieldErrors = form.getFieldError(['rules', field.name, 'type_code'])
                    const paramFieldErrors = form.getFieldError(['rules', field.name, 'params'])
                    const hasRuleError = typeFieldErrors.length > 0 || paramFieldErrors.length > 0

                    // 若该规则存在校验错误，强制展开以便定位与修正
                    const isCollapsed =
                      Boolean(selectedType) && !hasRuleError && collapsedKeys.has(field.key)

                    const isCustomParams =
                      Boolean(selectedType) &&
                      !areRuleParamsEqual(
                        resolveEffectiveRuleParams(selectedType, currentRule?.params),
                        resolveRuleDefaultParams(selectedType),
                      )

                    // 若编辑态带入的旧规则不在当前范围列表中，仍保留展示项避免只显示裸 code
                    const candidateTypes = [
                      ...scopedAlertTypes,
                      ...(selectedType &&
                      !scopedAlertTypes.some((item) => item.code === selectedType.code)
                        ? [selectedType]
                        : []),
                    ]

                    const selectOptions = candidateTypes.map((item) => ({
                      value: item.code,
                      label: `${item.name}（${item.module}）`,
                      disabled: selectedRuleCodes.has(item.code) && item.code !== currentCode,
                      typeInfo: item,
                    }))

                    return (
                      <div
                        key={field.key}
                        className={`overflow-hidden rounded-xl border bg-card shadow-2xs transition-colors motion-reduce:transition-none ${
                          hasRuleError ? 'border-danger/70' : 'border-line hover:border-line-strong'
                        }`}
                      >
                        {/* 规则卡片顶栏 */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-sunken/55 px-3.5 py-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <span className="inline-flex shrink-0 items-center rounded-md bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary">
                              规则 #{index + 1}
                            </span>
                            {selectedType ? (
                              <>
                                {isCollapsed && (
                                  <span className="truncate text-xs font-semibold text-fg">
                                    {selectedType.name}
                                  </span>
                                )}
                                <EnumTag enumDef={MessageCategory} value={selectedType.category} />
                                <span className="hidden rounded bg-card px-1.5 py-0.5 font-mono text-[11px] text-fg-3 sm:inline">
                                  {selectedType.code}
                                </span>
                              </>
                            ) : (
                              <span className="text-xs text-fg-3">待选择监控规则</span>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            {selectedType && (
                              <Button
                                type="text"
                                size="small"
                                htmlType="button"
                                aria-expanded={!isCollapsed}
                                aria-label={
                                  isCollapsed ? `展开规则 ${index + 1}` : `收起规则 ${index + 1}`
                                }
                                icon={
                                  isCollapsed ? (
                                    <ChevronDown size={14} strokeWidth={1.75} aria-hidden />
                                  ) : (
                                    <ChevronUp size={14} strokeWidth={1.75} aria-hidden />
                                  )
                                }
                                onClick={() => toggleCollapse(field.key)}
                              >
                                <span className="text-xs text-fg-2">
                                  {isCollapsed ? '展开' : '收起'}
                                </span>
                              </Button>
                            )}
                            <Button
                              type="text"
                              danger
                              size="small"
                              htmlType="button"
                              aria-label={`移除规则 ${index + 1}`}
                              icon={<Trash2 size={14} strokeWidth={1.75} aria-hidden />}
                              onClick={() => remove(field.name)}
                            />
                          </div>
                        </div>

                        {/* 折叠态摘要栏 */}
                        {isCollapsed && selectedType && (
                          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                            <span className="text-fg-2">
                              {summarizeRuleCondition(selectedType, currentRule?.params)}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] ${
                                isCustomParams
                                  ? 'bg-primary-soft font-medium text-primary'
                                  : 'bg-sunken text-fg-3'
                              }`}
                            >
                              {isCustomParams ? '已自定义参数' : '默认参数'}
                            </span>
                          </div>
                        )}

                        {/* 展开态编辑区（折叠时使用原生 hidden 属性移出 Tab 焦点流，同时保持 Form.Item 挂载） */}
                        <div hidden={isCollapsed} className="p-3.5">
                          <Form.Item
                            name={[field.name, 'type_code']}
                            label="规则类型"
                            required
                            rules={[zodRule(alertStrategyRuleFormSchema.shape.type_code)]}
                            className="mb-3"
                          >
                            <Select
                              placeholder="搜索或选择内置告警规则"
                              loading={typesLoading}
                              showSearch={{ optionFilterProp: 'label' }}
                              options={selectOptions}
                              optionRender={(oriOption) => {
                                const info = oriOption.data.typeInfo
                                if (!info) return oriOption.label
                                const alreadyUsed =
                                  selectedRuleCodes.has(info.code) && info.code !== currentCode
                                return (
                                  <div className="flex items-center justify-between gap-2 py-0.5">
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2">
                                        <span className="truncate text-xs font-medium text-fg">
                                          {info.name}
                                        </span>
                                        <span className="rounded bg-sunken px-1.5 py-0.5 font-mono text-[11px] text-fg-3">
                                          {info.module}
                                        </span>
                                      </div>
                                      <div className="mt-0.5 font-mono text-[11px] text-fg-3">
                                        {info.code}
                                      </div>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1.5">
                                      {alreadyUsed && (
                                        <span className="text-[11px] text-fg-3">已添加</span>
                                      )}
                                      <EnumTag enumDef={MessageCategory} value={info.category} />
                                    </div>
                                  </div>
                                )
                              }}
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
                              hideSummary={isCollapsed}
                            />
                          </Form.Item>
                        </div>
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
    </section>
  )
}
