import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { AlertLevel, AlertScope, MessageCategory } from '@/constants/enums'
import { getJson, sendJson } from '@/lib/http'
import { envelope } from './common'

export type {
  AlertParamFieldKind,
  AlertParamOption,
  AlertParamOptionValue,
  AlertRuleParamIssue,
  NormalizedAlertParamField,
} from './alert-params'
export {
  areRuleParamsEqual,
  normalizeAlertParamFields,
  resolveEffectiveRuleParams,
  resolveRuleDefaultParams,
  summarizeRuleCondition,
  validateAlertRuleParams,
} from './alert-params'
export {
  toAlertStrategyCreateInput,
  toAlertStrategyFormValues,
  toAlertStrategyUpdateInput,
} from './alert-strategy-form'

/* --------------------------------- 数据模型 --------------------------------- */

/** 后端时间字段：仅用于展示格式化 */
const dateTime = z.string()

/** HH:mm 时间格式正则（00:00 ~ 23:59） */
const TIME_HH_MM_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

/** 告警规则标识正则（对应后端 AlertStrategyRuleCreate.type_code） */
const RULE_TYPE_CODE_PATTERN = /^[a-z][a-z0-9_.-]{2,63}$/

/** 告警统计 schema（对应后端 AlertStatistics） */
export const alertStatisticsSchema = z.object({
  /** 策略总数（含运行时策略与项目模板） */
  strategies: z.number().int(),
  /** 已启用策略数 */
  enabled_strategies: z.number().int(),
  /** 运行时策略数 */
  runtime_strategies: z.number().int(),
  /** 项目策略模板数 */
  templates: z.number().int(),
  /** 触发记录总数 */
  total: z.number().int(),
  /** 今日触发记录数 */
  today: z.number().int(),
  /** 告警中（firing）记录数 */
  firing: z.number().int(),
  /** 已恢复（resolved）记录数 */
  resolved: z.number().int(),
  /** 待处置（open）记录数 */
  open: z.number().int(),
  /** 紧急（urgent）记录数 */
  urgent: z.number().int(),
  /** 重要（important）记录数 */
  important: z.number().int(),
  /** 提示（notice）记录数 */
  notice: z.number().int(),
})

/** 告警统计 */
export type AlertStatistics = z.infer<typeof alertStatisticsSchema>

/** 允许接收消息的时间段（weekdays 使用 ISO 星期：1=周一，7=周日） */
export const alertTimeWindowSchema = z.object({
  weekdays: z
    .array(z.number().int().min(1).max(7), '请选择星期')
    .min(1, '请至少选择一天')
    .max(7, '最多选择 7 天'),
  start: z.string('请输入开始时间').regex(TIME_HH_MM_PATTERN, '请输入 HH:mm 格式时间'),
  end: z.string('请输入结束时间').regex(TIME_HH_MM_PATTERN, '请输入 HH:mm 格式时间'),
})

/** 允许接收消息的时间段 */
export type AlertTimeWindow = z.infer<typeof alertTimeWindowSchema>

/** 接口返回的接收时段（宽松解析：时间可能带秒，回显时再规范为 HH:mm） */
const alertTimeWindowResponseSchema = z.object({
  weekdays: z.array(z.number().int()).default([]),
  start: z.string(),
  end: z.string(),
})

/** 单个通知渠道配置（windows 为空表示全天可收） */
export const alertChannelSettingSchema = z.object({
  enabled: z
    .boolean()
    .nullish()
    .transform((v) => v ?? false),
  windows: z
    .array(alertTimeWindowResponseSchema)
    .nullish()
    .transform((v) => v ?? []),
})

/** 单个通知渠道配置 */
export type AlertChannelSetting = z.infer<typeof alertChannelSettingSchema>

/** 策略级渠道配置（站内信不受 windows 限制，永远立即投递） */
export const alertChannelSettingsSchema = z.object({
  inapp: alertChannelSettingSchema.nullish(),
  email: alertChannelSettingSchema.nullish(),
})

/** 策略级渠道配置 */
export type AlertChannelSettings = z.infer<typeof alertChannelSettingsSchema>

/** 内置告警类型与默认参数（对应后端 AlertTypeInfo） */
export const alertTypeInfoSchema = z.object({
  /** 告警类型唯一标识 */
  code: z.string(),
  /** 告警类型名称 */
  name: z.string(),
  /** 所属业务模块名称 */
  module: z.string(),
  /** 消息与告警分类 */
  category: z.enum(MessageCategory.values),
  /** 适用生效范围 */
  scope: z.enum(AlertScope.values),
  /** 默认投递渠道标识列表 */
  default_channels: z.array(z.string()),
  /** 默认规则参数 */
  default_params: z.record(z.string(), z.unknown()),
  /** 规则参数 Schema 描述，按字段驱动动态参数配置表单 */
  param_schema: z.record(z.string(), z.unknown()),
  /** 状态对应的告警级别映射（如 states 选项值 → notice / important / urgent） */
  state_levels: z.record(z.string(), z.enum(AlertLevel.values)).optional(),
})

/** 内置告警类型 */
export type AlertTypeInfo = z.infer<typeof alertTypeInfoSchema>

/** 告警策略下拉/模板选项（对应后端 AlertStrategyOption） */
export const alertStrategyOptionSchema = z.object({
  strategy_id: z.number().int(),
  name: z.string(),
  description: z
    .string()
    .nullable()
    .optional()
    .transform((v) => v ?? null),
})

/** 告警策略下拉/模板选项 */
export type AlertStrategyOption = z.infer<typeof alertStrategyOptionSchema>

/** 告警策略列表项（对应后端 AlertStrategySummaryItem，不带 rules） */
export const alertStrategySummarySchema = z.object({
  strategy_id: z.number().int(),
  name: z.string(),
  description: z.string().nullable(),
  scope: z.enum(AlertScope.values),
  scope_label: z.string(),
  is_template: z.boolean(),
  project_id: z.number().int().nullable(),
  channel_settings: alertChannelSettingsSchema,
  receiver_ids: z.array(z.number().int()),
  version: z.number().int(),
  enabled: z.boolean(),
  created_by: z.number().int().nullable(),
  created_at: dateTime,
  updated_at: dateTime,
})

/** 告警策略列表项 */
export type AlertStrategySummary = z.infer<typeof alertStrategySummarySchema>

/** 策略内单条告警规则详情（对应后端 AlertStrategyRuleItem） */
export const alertStrategyRuleItemSchema = z.object({
  rule_id: z.number().int().optional(),
  type_code: z.string(),
  /** 规则级别：仅展示用，宽松解析避免后端新增级别导致整份详情解析失败 */
  level: z.string().nullish(),
  level_label: z.string().nullish(),
  params: z
    .record(z.string(), z.unknown())
    .nullish()
    .transform((v) => v ?? {}),
  channel_settings: alertChannelSettingsSchema.nullish(),
  receiver_ids: z.array(z.number().int()).nullish(),
  mandatory: z.boolean().optional(),
  cooldown_minutes: z.number().int().optional(),
  enabled: z.boolean().optional(),
})

/** 策略内单条告警规则详情 */
export type AlertStrategyRuleItem = z.infer<typeof alertStrategyRuleItemSchema>

/** 告警策略详情（对应后端 AlertStrategyItem：头部 + 规则列表） */
export const alertStrategyItemSchema = alertStrategySummarySchema.extend({
  rules: z
    .array(alertStrategyRuleItemSchema)
    .nullish()
    .transform((v) => v ?? []),
})

/** 告警策略详情 */
export type AlertStrategyItem = z.infer<typeof alertStrategyItemSchema>

/* --------------------------------- 表单 / 请求 --------------------------------- */

/** 策略规则表单项（当前阶段仅配置 type_code 与 params，其余字段暂不使用） */
export const alertStrategyRuleFormSchema = z.object({
  type_code: z
    .string('请选择告警规则')
    .trim()
    .min(1, '请选择告警规则')
    .regex(RULE_TYPE_CODE_PATTERN, '告警规则标识格式不正确'),
  params: z.record(z.string(), z.unknown()).optional(),
})

/** 策略规则表单项 */
export type AlertStrategyRuleFormValue = z.infer<typeof alertStrategyRuleFormSchema>

/** 新增 / 编辑告警策略表单 schema（同时用于表单校验） */
export const alertStrategyFormSchema = z.object({
  name: z
    .string('请输入策略名称')
    .trim()
    .min(1, '请输入策略名称')
    .max(128, '策略名称不超过 128 个字符'),
  description: z.string().max(500, '策略描述不超过 500 个字符').default(''),
  scope: z.enum(AlertScope.values, '请选择生效范围'),
  /** 站内信通知开关（全天候立即投递，不受时段限制） */
  inapp_enabled: z.boolean().default(true),
  /** 邮件通知开关 */
  email_enabled: z.boolean().default(false),
  /** 邮件可接收时段；邮件关闭未挂载时回退为空数组，为空表示全天可收 */
  email_windows: z.array(alertTimeWindowSchema).max(10, '最多配置 10 个接收时段').default([]),
  /** 接收人用户 ID 列表 */
  receiver_ids: z.array(z.number().int()).max(200, '接收人最多选择 200 人').default([]),
  /** 告警规则列表（至少 1 条且不可重复） */
  rules: z
    .array(alertStrategyRuleFormSchema)
    .min(1, '请至少添加一条告警规则')
    .max(100, '最多添加 100 条告警规则')
    .refine(
      (rules) => {
        const codes = rules.map((r) => r.type_code).filter(Boolean)
        return new Set(codes).size === codes.length
      },
      { message: '同一策略下不能重复添加相同的告警规则' },
    ),
})

/** 新增 / 编辑告警策略表单值 */
export type AlertStrategyFormValues = z.infer<typeof alertStrategyFormSchema>

/** 规则创建 / 替换请求项（仅携带 type_code 和 params） */
export interface AlertStrategyRuleCreateInput {
  type_code: string
  params: Record<string, unknown>
}

/** 规范化后的策略渠道请求结构 */
export interface NormalizedAlertChannelSettings {
  inapp: { enabled: boolean; windows: AlertTimeWindow[] }
  email: { enabled: boolean; windows: AlertTimeWindow[] }
}

/** 新增告警策略请求体（对应后端 AlertStrategyCreate） */
export interface AlertStrategyCreateInput {
  name: string
  description: string | null
  scope: AlertScope
  channel_settings: NormalizedAlertChannelSettings
  receiver_ids: number[]
  rules: AlertStrategyRuleCreateInput[]
}

/** 修改告警策略请求体（对应后端 AlertStrategyUpdate，传入 rules 时整体替换规则列表） */
export interface AlertStrategyUpdateInput {
  name?: string | null
  description?: string | null
  channel_settings?: NormalizedAlertChannelSettings | null
  receiver_ids?: number[] | null
  enabled?: boolean | null
  rules?: AlertStrategyRuleCreateInput[] | null
}

/** 复制策略模板为指定项目运行时策略请求体（对应后端 AlertStrategyCopyRequest） */
export interface AlertStrategyCopyInput {
  project_id: number
  name?: string | null
  description?: string | null
  channel_settings?: NormalizedAlertChannelSettings | null
  receiver_ids?: number[] | null
}

/** 告警策略列表查询参数（对应 GET /api/v1/alerts/strategies） */
export interface AlertStrategyListParams {
  /** 生效范围：platform / project */
  scope?: AlertScope
  /** 按项目筛选 */
  project_id?: number
  /** 是否项目策略模板 */
  is_template?: boolean
  /** 启用 / 停用筛选 */
  enabled?: boolean
  /** 按编码或名称模糊匹配 */
  keyword?: string
}

/* ---------------------------------- 查询 ---------------------------------- */

/** 告警模块 queryKey，写操作成功后统一失效（同时刷新策略列表与统计卡片） */
export const ALERTS_QUERY_KEY = ['alerts'] as const

/** 告警统计查询配置（接口：GET /api/v1/alerts/statistics） */
export const alertStatisticsQueryOptions = queryOptions({
  queryKey: [...ALERTS_QUERY_KEY, 'statistics'],
  queryFn: () => getJson('v1/alerts/statistics', envelope(alertStatisticsSchema)),
})

/** 内置告警类型与默认参数查询配置（接口：GET /api/v1/alerts/types） */
export const alertTypesQueryOptions = queryOptions({
  queryKey: [...ALERTS_QUERY_KEY, 'types'],
  queryFn: () => getJson('v1/alerts/types', envelope(z.array(alertTypeInfoSchema))),
  staleTime: 5 * 60_000,
})

/**
 * 告警策略列表查询配置（接口：GET /api/v1/alerts/strategies）
 * @param params - 范围、项目、模板标识、启用状态与关键词筛选
 */
export const alertStrategyListQueryOptions = (params: AlertStrategyListParams = {}) =>
  queryOptions({
    queryKey: [...ALERTS_QUERY_KEY, 'strategies', 'list', params],
    queryFn: () =>
      getJson('v1/alerts/strategies', envelope(z.array(alertStrategySummarySchema)), {
        scope: params.scope,
        project_id: params.project_id,
        is_template: params.is_template,
        enabled: params.enabled,
        keyword: params.keyword,
      }),
    placeholderData: keepPreviousData,
  })

/**
 * 告警策略详情查询配置（接口：GET /api/v1/alerts/strategies/{strategy_id}）
 * @param strategyId - 策略 ID
 * @param enabled - 是否启用查询（抽屉关闭或新建场景不请求）
 */
export const alertStrategyDetailQueryOptions = (strategyId: number | undefined, enabled = true) =>
  queryOptions({
    queryKey: [...ALERTS_QUERY_KEY, 'strategies', 'detail', strategyId],
    queryFn: () => getJson(`v1/alerts/strategies/${strategyId}`, envelope(alertStrategyItemSchema)),
    enabled: enabled && strategyId !== undefined,
  })

/** 可选项目策略模板列表查询配置（接口：GET /api/v1/alerts/strategies/templates） */
export const alertStrategyTemplatesQueryOptions = queryOptions({
  queryKey: [...ALERTS_QUERY_KEY, 'strategies', 'templates'],
  queryFn: () =>
    getJson('v1/alerts/strategies/templates', envelope(z.array(alertStrategyOptionSchema))),
})

/**
 * 项目当前告警策略查询配置（接口：GET /api/v1/alerts/projects/{project_id}/strategy）
 * @param projectId - 项目 ID
 * @param enabled - 是否启用查询
 */
export const projectAlertStrategyQueryOptions = (projectId: number, enabled = true) =>
  queryOptions({
    queryKey: [...ALERTS_QUERY_KEY, 'projects', projectId, 'strategy'],
    queryFn: () =>
      getJson(
        `v1/alerts/projects/${projectId}/strategy`,
        envelope(alertStrategyItemSchema.nullable()),
      ),
    enabled: enabled && Number.isInteger(projectId) && projectId > 0,
  })

/* --------------------------------- 写操作 --------------------------------- */

/**
 * 新增告警策略（接口：POST /api/v1/alerts/strategies）
 * @param input - 策略头部与规则列表
 * @returns 新建后的策略详情
 */
export const createAlertStrategy = (input: AlertStrategyCreateInput): Promise<AlertStrategyItem> =>
  sendJson('post', 'v1/alerts/strategies', input, envelope(alertStrategyItemSchema))

/**
 * 修改告警策略（接口：PUT /api/v1/alerts/strategies/{strategy_id}）
 * @param strategyId - 策略 ID
 * @param input - 待更新的策略头部或完整规则列表
 * @returns 修改后的策略详情
 */
export const updateAlertStrategy = (
  strategyId: number,
  input: AlertStrategyUpdateInput,
): Promise<AlertStrategyItem> =>
  sendJson('put', `v1/alerts/strategies/${strategyId}`, input, envelope(alertStrategyItemSchema))

/**
 * 删除告警策略（接口：DELETE /api/v1/alerts/strategies/{strategy_id}）
 * @param strategyId - 策略 ID
 */
export const deleteAlertStrategy = (strategyId: number): Promise<void> =>
  sendJson('delete', `v1/alerts/strategies/${strategyId}`)

/**
 * 基于策略模板为指定项目生成/覆盖运行时告警策略（接口：POST /api/v1/alerts/strategies/{strategy_id}/copy）
 * @param templateStrategyId - 策略模板 ID
 * @param input - 目标项目 ID 及可选覆盖参数
 * @returns 生成后的项目运行时策略详情
 */
export const copyAlertStrategyToProject = (
  templateStrategyId: number,
  input: AlertStrategyCopyInput,
): Promise<AlertStrategyItem> =>
  sendJson(
    'post',
    `v1/alerts/strategies/${templateStrategyId}/copy`,
    input,
    envelope(alertStrategyItemSchema),
  )
