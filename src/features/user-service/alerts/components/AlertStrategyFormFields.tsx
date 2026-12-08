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
  /** 是否启用所属项目下拉请求 */
  projectSelectEnabled?: boolean
  /** 是否隐藏生效范围与所属项目选择（项目详情内联配置时范围与项目固定为当前项目） */
  hideScope?: boolean
  /** 策略名称输入占位提示 */
  namePlaceholder?: string
  /** 可选区块锚点 ID，供抽屉顶部分步导航平滑定位 */
  sectionIds?: AlertStrategySectionIds
  /** 固定绑定的项目 ID（项目详情 · 告警策略配置传入，优先于表单中的 project_id） */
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
  projectSelectEnabled = true,
  hideScope = false,
  namePlaceholder = '例如：平台安全基线告警策略',
  sectionIds,
  memberProjectId,
}: AlertStrategyFormFieldsProps) => {
  const watchedScope = Form.useWatch('scope', form)
  const currentScope: AlertScope =
    watchedScope ?? strategy?.scope ?? (memberProjectId !== undefined ? 'project' : 'platform')
  const watchedProjectId = Form.useWatch('project_id', form)
  /** 项目级策略下实际用于限定项目成员列表的项目 ID */
  const effectiveProjectId =
    currentScope === 'project'
      ? (memberProjectId ?? strategy?.project_id ?? watchedProjectId ?? undefined)
      : undefined

  /** 当前生效范围下的可选内置告警规则 */
  const scopedAlertTypes = useMemo(
    () => alertTypes.filter((item) => item.scope === currentScope),
    [alertTypes, currentScope],
  )

  /** 切换生效范围时清理不匹配的规则、所属项目与通知接收人 */
  const handleScopeChange = (nextScope: AlertScope) => {
    if (!strategy) {
      form.setFieldValue('receiver_ids', [])
      if (nextScope === 'platform') {
        form.setFieldValue('project_id', undefined)
      }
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

  /** 切换所属项目时清空已选通知接收人，避免保留非新项目成员 */
  const handleProjectChange = () => {
    form.setFieldValue('receiver_ids', [])
  }

  return (
    <>
      <AlertStrategyBasicSection
        sectionId={sectionIds?.basic}
        strategy={strategy}
        currentScope={currentScope}
        hideScope={hideScope}
        projectSelectEnabled={projectSelectEnabled}
        namePlaceholder={namePlaceholder}
        onScopeChange={handleScopeChange}
        onProjectChange={handleProjectChange}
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
        currentScope={currentScope}
        userSelectEnabled={userSelectEnabled}
        memberProjectId={effectiveProjectId}
      />
    </>
  )
}
