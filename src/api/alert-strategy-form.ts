import type {
  AlertStrategyCreateInput,
  AlertStrategyFormValues,
  AlertStrategyItem,
  AlertStrategyRuleCreateInput,
  AlertStrategyRuleFormValue,
  AlertStrategySummary,
  AlertStrategyUpdateInput,
  AlertTypeInfo,
  NormalizedAlertChannelSettings,
} from './alerts'
import { resolveEffectiveRuleParams } from './alert-params'

/**
 * 将接口时间规范为 HH:mm（后端可能返回 HH:mm:ss）
 * @param value - 原始时间字符串
 */
const toHourMinute = (value: string) => value.slice(0, 5)

/**
 * 将策略摘要或详情转换为表单初始值
 * @param source - 策略摘要或详情对象
 * @returns 表单值
 */
export const toAlertStrategyFormValues = (
  source: AlertStrategySummary | AlertStrategyItem,
): AlertStrategyFormValues => ({
  name: source.name,
  description: source.description ?? '',
  scope: source.scope,
  inapp_enabled: Boolean(source.channel_settings.inapp?.enabled),
  email_enabled: Boolean(source.channel_settings.email?.enabled),
  email_windows: (source.channel_settings.email?.windows ?? []).map((w) => ({
    weekdays: w.weekdays,
    start: toHourMinute(w.start),
    end: toHourMinute(w.end),
  })),
  receiver_ids: source.receiver_ids,
  rules:
    'rules' in source
      ? source.rules.map((rule) => ({
          type_code: rule.type_code,
          params: rule.params,
        }))
      : [],
})

/**
 * 将表单值中的规则列表转换为接口请求格式（自动补齐内置类型的 default_params 未改动项）
 * @param rules - 表单中的规则列表
 * @param typeMap - 内置告警类型字典
 * @returns 仅包含 type_code 与 params 的规则数组
 */
const serializeStrategyRules = (
  rules: AlertStrategyRuleFormValue[],
  typeMap?: ReadonlyMap<string, AlertTypeInfo>,
): AlertStrategyRuleCreateInput[] =>
  rules.map((rule) => ({
    type_code: rule.type_code,
    params: resolveEffectiveRuleParams(typeMap?.get(rule.type_code), rule.params),
  }))

/**
 * 将表单中的渠道开关与时段转换为后端 AlertChannelSettings
 * @param values - 策略表单值
 * @returns 规范化的渠道配置对象
 */
const serializeChannelSettings = (
  values: Pick<AlertStrategyFormValues, 'inapp_enabled' | 'email_enabled' | 'email_windows'>,
): NormalizedAlertChannelSettings => ({
  inapp: {
    enabled: values.inapp_enabled,
    windows: [],
  },
  email: {
    enabled: values.email_enabled,
    windows: values.email_enabled ? values.email_windows : [],
  },
})

/**
 * 表单值 → 新增告警策略请求体
 * @param values - 校验通过的表单值
 * @param typeMap - 内置告警类型字典
 * @returns 新增请求体
 */
export const toAlertStrategyCreateInput = (
  values: AlertStrategyFormValues,
  typeMap?: ReadonlyMap<string, AlertTypeInfo>,
): AlertStrategyCreateInput => ({
  name: values.name.trim(),
  description: values.description.trim() || null,
  scope: values.scope,
  channel_settings: serializeChannelSettings(values),
  // 项目级新建策略为项目策略模板，不配置通知接收人
  receiver_ids: values.scope === 'project' ? [] : values.receiver_ids,
  rules: serializeStrategyRules(values.rules, typeMap),
})

/**
 * 表单值 → 修改告警策略请求体
 * @param values - 校验通过的表单值
 * @param typeMap - 内置告警类型字典
 * @param options - 附加转换选项（项目策略模板强制清空 receiver_ids）
 * @returns 修改请求体
 */
export const toAlertStrategyUpdateInput = (
  values: AlertStrategyFormValues,
  typeMap?: ReadonlyMap<string, AlertTypeInfo>,
  options?: { isTemplate?: boolean },
): AlertStrategyUpdateInput => ({
  name: values.name.trim(),
  description: values.description.trim() || null,
  channel_settings: serializeChannelSettings(values),
  receiver_ids: options?.isTemplate ? [] : values.receiver_ids,
  rules: serializeStrategyRules(values.rules, typeMap),
})
