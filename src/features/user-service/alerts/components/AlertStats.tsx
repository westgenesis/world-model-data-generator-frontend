import { useQuery } from '@tanstack/react-query'
import {
  CalendarDays,
  CircleAlert,
  ClockAlert,
  ShieldCheck,
  Siren,
  TriangleAlert,
} from 'lucide-react'
import { alertStatisticsQueryOptions } from '@/api/alerts'
import { StatGrid } from '@/components/StatCard'
import { EMPTY_TEXT, formatNumber } from '@/lib/format'

/** 统计卡片图标尺寸与线宽，与页面其他图标保持一致 */
const ICON_SIZE = 16

/** 告警与通知统计指标（接口：GET /api/v1/alerts/statistics） */
export const AlertStats = () => {
  const { data, isPending } = useQuery(alertStatisticsQueryOptions)
  const total = data?.total ?? 0

  /**
   * 生成「占触发总数比例」的辅助说明
   * @param value - 指标值
   * @returns 如 `占触发总数 12.5%`
   */
  const shareOfTotal = (value?: number) =>
    data ? `占触发总数 ${formatNumber(((value ?? 0) / (total || 1)) * 100, 1)}%` : EMPTY_TEXT

  return (
    <StatGrid
      loading={isPending}
      items={[
        {
          key: 'enabled_strategies',
          label: '启用策略',
          tone: 'success',
          value: data?.enabled_strategies,
          icon: <ShieldCheck size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
          sub: data
            ? `共 ${formatNumber(data.strategies)} 条 · 运行 ${formatNumber(data.runtime_strategies)} / 模板 ${formatNumber(data.templates)}`
            : EMPTY_TEXT,
        },
        {
          key: 'firing',
          label: '告警中',
          tone: 'danger',
          value: data?.firing,
          icon: <Siren size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
          sub: data
            ? `累计 ${formatNumber(data.total)} · 已恢复 ${formatNumber(data.resolved)}`
            : EMPTY_TEXT,
        },
        {
          key: 'open',
          label: '待处置',
          tone: 'warning',
          value: data?.open,
          icon: <ClockAlert size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
          sub: shareOfTotal(data?.open),
        },
        {
          key: 'today',
          label: '今日触发',
          tone: 'info',
          value: data?.today,
          icon: <CalendarDays size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
          sub: shareOfTotal(data?.today),
        },
        {
          key: 'urgent',
          label: '紧急告警',
          tone: 'danger',
          value: data?.urgent,
          icon: <CircleAlert size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
          sub: shareOfTotal(data?.urgent),
        },
        {
          key: 'important',
          label: '重要告警',
          tone: 'warning',
          value: data?.important,
          icon: <TriangleAlert size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
          sub: data ? `提示级别 ${formatNumber(data.notice)} 条` : EMPTY_TEXT,
        },
      ]}
    />
  )
}
