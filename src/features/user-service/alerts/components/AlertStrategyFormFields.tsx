import type { FormInstance } from 'antd'
import { Form } from 'antd'
import { useMemo } from 'react'
import type {
  AlertStrategyFormValues,
  AlertStrategyItem,
  AlertStrategyRuleFormValue,
  AlertStrategySummary,
  AlertTypeInfo,
} from '@/api/alerts'
import type { AlertScope } from '@/constants/enums'
import { AlertStrategyBasicSection } from './AlertStrategyBasicSection'
import { AlertStrategyChannelsSection } from './AlertStrategyChannelsSection'
import { AlertStrategyRulesSection } from './AlertStrategyRulesSection'

export interface AlertStrategySectionIds {
  basic?: string
  rules?: string
  channels?: string
}

export interface AlertStrategyFormFieldsProps {
  /** 外部表单实例 */
  form: FormInstance<AlertStrategyFormValues>
  /** 编辑目标策略（为空时表示新建） */
  strategy?: AlertStrategySummary | AlertStrategyItem
  /** 全部内置告警类型列表 */
  alertTypes: AlertTypeInfo[]
  /** 全部内置告警类型字典 */
  alertTypeMap: ReadonlyMap<string, AlertTypeInfo>
  /** 内置告警类型是否加载中 */
  typesLoading: boolean
  /** 是否启用接收人远程下拉请求 */
  userSelectEnabled?: boolean
  /** 是否隐藏生效范围单选项（项目详情内联编辑时范围固定为项目级，顶部概览已展示） */
  hideScope?: boolean
  /** 策略名称输入占位提示 */
  namePlaceholder?: string
  /** 可选区块锚点 ID，供抽屉顶部分步导航平滑定位 */
  sectionIds?: AlertStrategySectionIds
  /** 传入时通知接收人限制为该项目成员（项目详情 · 告警策略配置） */
  memberProjectId?: number
}

/**
 * 可复用的告警策略配置三段式表单字段组（供告警管理抽屉与项目详情告警策略页签共用）：
 * 按「基础信息 → 告警规则 → 通知渠道与接收人」的心智顺序组织卡片区块。
 */
export const AlertStrategyFormFields = ({
  form,
  strategy,
  alertTypes,
  alertTypeMap,
  typesLoading,
  userSelectEnabled = true,
  hideScope = false,
  namePlaceholder = '例如：平台安全基线告警策略',
  sectionIds,
  memberProjectId,
}: AlertStrategyFormFieldsProps) => {
  const watchedScope = Form.useWatch('scope', form)
  const currentScope = watchedScope ?? strategy?.scope ?? 'platform'
  /** 项目策略模板（新建项目级策略或编辑模板）不配置通知接收人；项目运行时策略正常配置 */
  const isTemplate = strategy ? strategy.is_template : currentScope === 'project'

  /** 当前生效范围下的可选内置告警规则 */
  const scopedAlertTypes = useMemo(
    () => alertTypes.filter((item) => item.scope === currentScope),
    [alertTypes, currentScope],
  )

  /** 切换生效范围时移除不属于新范围的已选规则；切换为项目策略模板时同步清空接收人 */
  const handleScopeChange = (nextScope: AlertScope) => {
    if (!strategy && nextScope === 'project') {
      form.setFieldValue('receiver_ids', [])
    }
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

  return (
    <>
      <AlertStrategyBasicSection
        sectionId={sectionIds?.basic}
        strategy={strategy}
        hideScope={hideScope}
        namePlaceholder={namePlaceholder}
        onScopeChange={handleScopeChange}
      />

      <AlertStrategyRulesSection
        sectionId={sectionIds?.rules}
        form={form}
        scopedAlertTypes={scopedAlertTypes}
        alertTypeMap={alertTypeMap}
        typesLoading={typesLoading}
      />

      <AlertStrategyChannelsSection
        sectionId={sectionIds?.channels}
        form={form}
        strategy={strategy}
        userSelectEnabled={userSelectEnabled && !isTemplate}
        hideReceivers={isTemplate}
        memberProjectId={memberProjectId}
      />
    </>
  )
}
