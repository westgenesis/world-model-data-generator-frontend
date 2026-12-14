import { useQuery } from '@tanstack/react-query'
import { CalendarDays, CircleAlert, Clock, Inbox, Mail, TriangleAlert } from 'lucide-react'
import { messageStatisticsQueryOptions } from '@/api/messages'
import { StatGrid } from '@/components/StatCard'
import { EMPTY_TEXT, formatNumber } from '@/lib/format'

/** 统计卡片图标尺寸，与系统其他页面保持一致 */
const ICON_SIZE = 16

/** 消息中心统计指标卡片（接口：GET /api/v1/messages/statistics） */
export const MessageStats = () => {
  const { data, isPending } = useQuery(messageStatisticsQueryOptions)
  const total = data?.total ?? 0

  /**
   * 生成「占总数比例」的辅助说明
   * @param value - 指标值
   * @returns 如 `占总数 12.5%`
   */
  const shareOfTotal = (value?: number) =>
    data ? `占总数 ${formatNumber(((value ?? 0) / (total || 1)) * 100, 1)}%` : EMPTY_TEXT

  return (
    <StatGrid
      loading={isPending}
      items={[
        {
          key: 'total',
          label: '消息总数',
          value: data?.total,
          icon: <Inbox size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
          sub: data ? `已读 ${formatNumber(Math.max(0, data.total - data.unread))} 条` : EMPTY_TEXT,
        },
        {
          key: 'unread',
          label: '未读消息',
          tone: 'info',
          value: data?.unread,
          icon: <Mail size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
          sub: shareOfTotal(data?.unread),
        },
        {
          key: 'today',
          label: '今日新增',
          tone: 'success',
          value: data?.today,
          icon: <CalendarDays size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
          sub: shareOfTotal(data?.today),
        },
        {
          key: 'urgent',
          label: '紧急消息',
          tone: 'danger',
          value: data?.urgent,
          icon: <CircleAlert size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
          sub: shareOfTotal(data?.urgent),
        },
        {
          key: 'important',
          label: '重要消息',
          tone: 'warning',
          value: data?.important,
          icon: <TriangleAlert size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
          sub: shareOfTotal(data?.important),
        },
        {
          key: 'retention_days',
          label: '消息保留期',
          tone: 'default',
          value: data?.retention_days,
          unit: '天',
          icon: <Clock size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
          sub: '到期自动清理',
        },
      ]}
    />
  )
}
