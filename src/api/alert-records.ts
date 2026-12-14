import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import {
  AlertDeliveryStatus,
  AlertHandleAction,
  AlertHandling,
  AlertLevel,
  AlertRecordStatus,
  MessageCategory,
} from '@/constants/enums'
import { getJson, sendJson } from '@/lib/http'
import type { PageParams } from './common'
import { envelope, pagedSchema } from './common'

/** 告警模块根 queryKey（与 alerts.ts 保持一致） */
const ALERTS_ROOT_KEY = ['alerts'] as const

/** 后端时间字段：仅用于展示格式化 */
const dateTime = z.string()

/* --------------------------------- 数据模型 --------------------------------- */

/** 告警记录列表项（对应后端 AlertRecordListItem；正文、快照、处置备注仅详情返回） */
export const alertRecordListItemSchema = z.object({
  record_id: z.number().int(),
  strategy_name: z.string(),
  type_code: z.string(),
  category: z.enum(MessageCategory.values),
  category_label: z.string(),
  level: z.enum(AlertLevel.values),
  level_label: z.string(),
  object_type: z.string().nullable(),
  object_id: z.number().int().nullable(),
  object_name: z.string().nullable(),
  title: z.string(),
  status: z.enum(AlertRecordStatus.values),
  status_label: z.string(),
  handling: z.enum(AlertHandling.values),
  handling_label: z.string(),
  triggered_at: dateTime,
  handler_name: z
    .string()
    .nullable()
    .transform((v) => v ?? ''),
})

/** 告警记录列表项 */
export type AlertRecordListItem = z.infer<typeof alertRecordListItemSchema>

/** 告警记录详情（对应后端 AlertRecordItem；策略被删后仍带当时的名称快照） */
export const alertRecordItemSchema = alertRecordListItemSchema.extend({
  strategy_id: z.number().int().nullable(),
  strategy_version: z.number().int(),
  rule_id: z.number().int().nullable(),
  project_id: z.number().int().nullable(),
  fingerprint: z.string(),
  object_code: z.string().nullable(),
  content: z.string(),
  resolved_at: dateTime.nullable(),
  event_id: z.number().int().nullable(),
  snapshot: z.record(z.string(), z.unknown()).nullable(),
  handled_by: z.number().int().nullable(),
  handling_note: z.string().nullable(),
  handled_at: dateTime.nullable(),
  created_at: dateTime,
  updated_at: dateTime,
})

/** 告警记录详情 */
export type AlertRecordItem = z.infer<typeof alertRecordItemSchema>

/** 单条通知投递明细（对应后端 AlertNotificationItem） */
export const alertNotificationItemSchema = z.object({
  notification_id: z.number().int(),
  record_id: z.number().int(),
  receiver_id: z.number().int(),
  receiver_name: z.string(),
  receiver_account: z.string(),
  receiver_email: z.string().nullable(),
  receiver_phone: z.string().nullable(),
  channel: z.string(),
  channel_label: z.string(),
  status: z.enum(AlertDeliveryStatus.values),
  status_label: z.string(),
  attempts: z.number().int(),
  last_error: z.string().nullable(),
  message_id: z.number().int().nullable(),
  scheduled_at: dateTime,
  sent_at: dateTime.nullable(),
  created_at: dateTime,
})

/** 单条通知投递明细 */
export type AlertNotificationItem = z.infer<typeof alertNotificationItemSchema>

/* --------------------------------- 表单 / 请求 --------------------------------- */

/** 处置告警记录表单校验 schema（对应后端 AlertHandleRequest） */
export const alertHandleFormSchema = z.object({
  action: z.enum(AlertHandleAction.values, '请选择处置动作'),
  note: z.string().max(500, '处置备注不超过 500 个字符').default(''),
})

/** 处置告警记录表单值 */
export type AlertHandleFormValues = z.infer<typeof alertHandleFormSchema>

/** 处置告警记录请求体（对应 POST /api/v1/alerts/records/{record_id}/handle） */
export interface AlertHandleInput {
  action: AlertHandleAction
  note?: string | null
}

/** 告警记录列表筛选参数（对应 GET /api/v1/alerts/records） */
export interface AlertRecordFilterParams {
  /** 触发状态：firing / resolved */
  status?: AlertRecordStatus
  /** 处置状态：open / ack / closed / ignored */
  handling?: AlertHandling
  /** 告警级别：urgent / important / notice */
  level?: AlertLevel
  /** 按告警类型筛选 */
  type_code?: string
  /** 按策略筛选 */
  strategy_id?: number
  /** 按项目筛选 */
  project_id?: number
  /** 按业务对象类型筛选 */
  object_type?: string
  /** 按业务对象 ID 筛选 */
  object_id?: number
  /** 触发时间起（含），ISO 8601 */
  start?: string
  /** 触发时间止（含），ISO 8601 */
  end?: string
}

/** 告警记录分页查询参数 */
export type AlertRecordListParams = AlertRecordFilterParams & PageParams

/**
 * 判断告警记录当前是否支持继续人工处置（待处置 / 已确认）
 * @param handling - 人工处置状态
 */
export const isAlertRecordHandleable = (handling: AlertHandling): boolean =>
  handling === 'open' || handling === 'ack'

/* ---------------------------------- 查询 ---------------------------------- */

/**
 * 告警触发记录分页查询配置（接口：GET /api/v1/alerts/records）
 * @param params - 筛选条件与分页参数
 */
export const alertRecordListQueryOptions = (params: AlertRecordListParams) =>
  queryOptions({
    queryKey: [...ALERTS_ROOT_KEY, 'records', 'list', params],
    queryFn: () =>
      getJson('v1/alerts/records', envelope(pagedSchema(alertRecordListItemSchema)), {
        status: params.status,
        handling: params.handling,
        level: params.level,
        type_code: params.type_code,
        strategy_id: params.strategy_id,
        project_id: params.project_id,
        object_type: params.object_type,
        object_id: params.object_id,
        start: params.start,
        end: params.end,
        page: params.page,
        size: params.pageSize,
      }),
    placeholderData: keepPreviousData,
  })

/**
 * 告警记录详情查询配置（接口：GET /api/v1/alerts/records/{record_id}）
 * @param recordId - 告警记录 ID
 * @param enabled - 是否启用查询
 */
export const alertRecordDetailQueryOptions = (recordId: number | undefined, enabled = true) =>
  queryOptions({
    queryKey: [...ALERTS_ROOT_KEY, 'records', 'detail', recordId],
    queryFn: () => getJson(`v1/alerts/records/${recordId}`, envelope(alertRecordItemSchema)),
    enabled: enabled && recordId !== undefined,
  })

/**
 * 告警记录投递明细查询配置（接口：GET /api/v1/alerts/records/{record_id}/notifications）
 * @param recordId - 告警记录 ID
 * @param enabled - 是否启用查询
 */
export const alertRecordNotificationsQueryOptions = (
  recordId: number | undefined,
  enabled = true,
) =>
  queryOptions({
    queryKey: [...ALERTS_ROOT_KEY, 'records', 'notifications', recordId],
    queryFn: () =>
      getJson(
        `v1/alerts/records/${recordId}/notifications`,
        envelope(z.array(alertNotificationItemSchema)),
      ),
    enabled: enabled && recordId !== undefined,
  })

/* --------------------------------- 写操作 --------------------------------- */

/**
 * 处置告警记录（接口：POST /api/v1/alerts/records/{record_id}/handle）
 * @param recordId - 告警记录 ID
 * @param input - 处置动作与备注
 * @returns 处置后的告警记录详情
 */
export const handleAlertRecord = (
  recordId: number,
  input: AlertHandleInput,
): Promise<AlertRecordItem> =>
  sendJson('post', `v1/alerts/records/${recordId}/handle`, input, envelope(alertRecordItemSchema))
