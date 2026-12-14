import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import type { MessageStatus } from '@/constants/enums'
import { AlertLevel, MessageCategory, MessageSource } from '@/constants/enums'
import { getJson, sendJson } from '@/lib/http'
import type { PageParams } from './common'
import { envelope, pagedSchema } from './common'

/* --------------------------------- 数据模型 --------------------------------- */

/** 后端时间字段：仅用于展示格式化 */
const dateTime = z.string()

/** 单次批量标记已读的最大条数（对应后端 MessageReadRequest.ids maxItems） */
export const MAX_MARK_READ_BATCH = 200

/** 站内信列表项 schema（对应后端 MessageListItem，不含正文） */
export const messageListItemSchema = z.object({
  message_id: z.number().int(),
  title: z.string(),
  category: z.enum(MessageCategory.values),
  category_label: z.string(),
  level: z.enum(AlertLevel.values),
  level_label: z.string(),
  source: z.enum(MessageSource.values),
  source_label: z.string(),
  object_type: z.string().nullable(),
  object_id: z.number().int().nullable(),
  object_code: z.string().nullable(),
  object_name: z.string().nullable(),
  record_id: z.number().int().nullable(),
  notification_id: z.number().int().nullable(),
  is_read: z.boolean(),
  read_at: dateTime.nullable(),
  created_at: dateTime,
})

/** 站内信列表项 */
export type MessageListItem = z.infer<typeof messageListItemSchema>

/** 站内信详情 schema（对应后端 MessageItem，含正文） */
export const messageItemSchema = messageListItemSchema.extend({
  content: z.string(),
})

/** 站内信详情 */
export type MessageItem = z.infer<typeof messageItemSchema>

/** 消息中心统计 schema（对应后端 MessageStatistics） */
export const messageStatisticsSchema = z.object({
  total: z.number().int().nonnegative(),
  unread: z.number().int().nonnegative(),
  today: z.number().int().nonnegative(),
  urgent: z.number().int().nonnegative(),
  important: z.number().int().nonnegative(),
  retention_days: z.number().int().nonnegative(),
})

/** 消息中心统计 */
export type MessageStatistics = z.infer<typeof messageStatisticsSchema>

/** 未读数 / 标记已读影响行数 schema（对应后端 MessageUnread / MessageReadResult） */
export const messageCountSchema = z.object({
  count: z.number().int().nonnegative(),
})

/** 未读数或标记已读结果 */
export type MessageCountResult = z.infer<typeof messageCountSchema>

/* --------------------------------- 查询参数 --------------------------------- */

/** 站内信筛选参数（与 GET /api/v1/messages 查询参数一致） */
export interface MessageFilterParams {
  category?: MessageCategory
  level?: AlertLevel
  status?: MessageStatus
  source?: MessageSource
  keyword?: string
  unreadOnly?: boolean
}

/** 站内信分页列表查询参数 */
export interface MessageListParams extends MessageFilterParams, PageParams {}

/** 顶栏通知无限滚动查询参数 */
export interface MessageInfiniteParams {
  /** 只看未读 */
  unreadOnly?: boolean
  /** 每页条数 */
  size?: number
}

/** 顶栏通知每页默认条数 */
export const BELL_PAGE_SIZE = 10

/* ---------------------------------- 查询 ---------------------------------- */

/** 站内信模块 queryKey，标记已读后统一失效（同时刷新顶栏红点、滚动列表、统计卡片与消息表） */
export const MESSAGES_QUERY_KEY = ['messages'] as const

/**
 * 站内信分页列表查询配置（接口：GET /api/v1/messages）
 * @param params - 筛选与分页参数
 */
export const messageListQueryOptions = (params: MessageListParams) =>
  queryOptions({
    queryKey: [...MESSAGES_QUERY_KEY, 'list', params],
    queryFn: () =>
      getJson('v1/messages', envelope(pagedSchema(messageListItemSchema)), {
        category: params.category,
        level: params.level,
        status: params.status,
        source: params.source,
        keyword: params.keyword,
        unread_only: params.unreadOnly || undefined,
        page: params.page,
        size: params.pageSize,
      }),
    placeholderData: keepPreviousData,
  })

/**
 * 顶栏消息通知无限滚动查询配置（接口：GET /api/v1/messages）
 * @param params - 只看未读与每页条数
 * @param enabled - 仅在弹出层展开时拉取
 */
export const messageInfiniteQueryOptions = (params: MessageInfiniteParams = {}, enabled = true) => {
  const unreadOnly = params.unreadOnly ?? false
  const size = params.size ?? BELL_PAGE_SIZE
  return infiniteQueryOptions({
    queryKey: [...MESSAGES_QUERY_KEY, 'infinite', { unreadOnly, size }],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      getJson('v1/messages', envelope(pagedSchema(messageListItemSchema)), {
        unread_only: unreadOnly || undefined,
        page: pageParam,
        size,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.page * lastPage.size < lastPage.total ? lastPage.page + 1 : undefined,
    enabled,
  })
}

/** 未读消息数查询配置（接口：GET /api/v1/messages/unread-count，每分钟轮询） */
export const messageUnreadCountQueryOptions = queryOptions({
  queryKey: [...MESSAGES_QUERY_KEY, 'unread-count'],
  queryFn: () => getJson('v1/messages/unread-count', envelope(messageCountSchema)),
  refetchInterval: 60_000,
})

/** 消息中心统计查询配置（接口：GET /api/v1/messages/statistics） */
export const messageStatisticsQueryOptions = queryOptions({
  queryKey: [...MESSAGES_QUERY_KEY, 'statistics'],
  queryFn: () => getJson('v1/messages/statistics', envelope(messageStatisticsSchema)),
})

/**
 * 消息详情查询配置（接口：GET /api/v1/messages/{message_id}）
 * @param messageId - 消息 ID
 * @param enabled - 是否启用查询（抽屉关闭时不请求）
 */
export const messageDetailQueryOptions = (messageId: number | undefined, enabled = true) =>
  queryOptions({
    queryKey: [...MESSAGES_QUERY_KEY, 'detail', messageId],
    queryFn: () => getJson(`v1/messages/${messageId}`, envelope(messageItemSchema)),
    enabled: enabled && messageId !== undefined,
  })

/* --------------------------------- 写操作 --------------------------------- */

/**
 * 标记消息为已读（接口：POST /api/v1/messages/read，单条或批量，单次最多 200 条）
 * @param ids - 消息 ID 列表
 * @returns 标记已读影响的行数
 */
export const markMessagesRead = (ids: number[]): Promise<MessageCountResult> =>
  sendJson('post', 'v1/messages/read', { ids }, envelope(messageCountSchema))

/**
 * 全部标记为已读（接口：POST /api/v1/messages/read-all）
 * @returns 操作结果
 */
export const markAllMessagesRead = (): Promise<MessageCountResult> =>
  sendJson('post', 'v1/messages/read-all', undefined, envelope(messageCountSchema))
