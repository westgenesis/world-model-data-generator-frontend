import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import type { MessageListItem } from '@/api/messages'
import type { AppPath } from '@/config/navigation'
import { EMPTY_TEXT, formatDateTime } from '@/lib/format'

dayjs.extend(relativeTime)

/** 常见关联对象类型的中文名称映射 */
const OBJECT_TYPE_LABELS: Record<string, string> = {
  project: '项目',
  user: '用户',
  account: '用户',
  department: '部门',
  role: '角色',
  permission: '权限',
  user_grant: '临时授权',
  alert: '告警',
  alert_strategy: '告警策略',
  alert_record: '告警记录',
  audit: '审计日志',
  log: '日志',
  setting: '系统配置',
  config: '系统配置',
  dataset: '数据集',
  data_category: '数据分类',
  seed: '种子数据',
  synthetic: '合成数据',
  task: '任务',
  system: '系统',
}

/** 关联对象跳转目标 */
export type MessageObjectLink =
  | { to: '/user-service/projects/$projectId'; params: { projectId: string } }
  | { to: Exclude<AppPath, '/user-service/projects/$projectId' | '/scene-editor/$sceneId'> }

/** 仅按对象类型即可跳转的路由映射 */
const STATIC_OBJECT_ROUTES: Record<
  string,
  Exclude<AppPath, '/user-service/projects/$projectId' | '/scene-editor/$sceneId'>
> = {
  user: '/user-service/users',
  account: '/user-service/users',
  department: '/user-service/departments',
  role: '/user-service/permissions',
  permission: '/user-service/permissions',
  user_grant: '/user-service/permissions',
  audit: '/user-service/logs',
  log: '/user-service/logs',
  alert: '/user-service/alerts',
  alert_strategy: '/user-service/alerts',
  alert_record: '/user-service/alerts',
  setting: '/user-service/config',
  config: '/user-service/config',
  dataset: '/dataset/categories',
  data_category: '/dataset/categories',
  seed: '/dataset/seed',
  synthetic: '/dataset/synthetic',
  task: '/data-gen/tasks',
}

/**
 * 获取关联对象类型的中文展示名
 * @param objectType - 后端返回的对象类型标识
 * @returns 映射后的中文名称，未命中时回退原值
 */
export const getObjectTypeLabel = (objectType: string | null | undefined): string | null => {
  if (!objectType) return null
  return OBJECT_TYPE_LABELS[objectType.toLowerCase()] ?? objectType
}

/**
 * 格式化消息关联对象展示文本
 * @param item - 含关联对象字段的消息项
 * @returns 如 `项目 · 自动驾驶雨雾场景合成（PRJ-01）`；无关联对象时返回占位符
 */
export const formatMessageObject = (
  item: Pick<MessageListItem, 'object_type' | 'object_id' | 'object_code' | 'object_name'>,
): string => {
  const typeLabel = getObjectTypeLabel(item.object_type)
  const name = item.object_name?.trim() || null
  const code = item.object_code?.trim() || null
  const idText = item.object_id !== null ? String(item.object_id) : null

  const target =
    name && code && name !== code ? `${name}（${code}）` : (name ?? code ?? idText ?? '')

  if (typeLabel && target) return `${typeLabel} · ${target}`
  if (typeLabel) return typeLabel
  if (target) return target
  return EMPTY_TEXT
}

/**
 * 解析关联对象对应的站内跳转路由
 * @param item - 含关联对象字段的消息项
 * @returns 可跳转的路由配置；无对应页面时返回 null
 */
export const resolveMessageObjectLink = (
  item: Pick<MessageListItem, 'object_type' | 'object_id'>,
): MessageObjectLink | null => {
  const type = item.object_type?.toLowerCase()
  if (!type) return null
  if (type === 'project') {
    if (item.object_id !== null) {
      return {
        to: '/user-service/projects/$projectId',
        params: { projectId: String(item.object_id) },
      }
    }
    return { to: '/user-service/projects' }
  }
  const target = STATIC_OBJECT_ROUTES[type]
  return target ? { to: target } : null
}

/**
 * 格式化顶栏通知的相对时间（超过 7 天回退为具体日期时间）
 * @param value - ISO 时间字符串
 * @returns 如 `5 分钟前` 或 `09-14 10:22`
 */
export const formatRelativeMessageTime = (value: string | null | undefined): string => {
  if (!value) return EMPTY_TEXT
  const parsed = dayjs(value)
  if (!parsed.isValid()) return EMPTY_TEXT
  if (Math.abs(dayjs().diff(parsed, 'day')) >= 7) {
    return formatDateTime(value, 'MM-DD HH:mm')
  }
  return parsed.fromNow()
}
