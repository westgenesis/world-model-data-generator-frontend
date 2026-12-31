import { useQuery } from '@tanstack/react-query'
import { Alert, Button } from 'antd'
import { Activity, AlertTriangle, CheckCircle2, Layers, TrendingUp, XCircle } from 'lucide-react'
import { useMemo } from 'react'
import { ingestTaskStatisticsQueryOptions } from '@/api/ingestion'
import type { StatItem } from '@/components/StatCard'
import { StatGrid } from '@/components/StatCard'
import { EMPTY_TEXT, formatNumber } from '@/lib/format'
import { formatIngestError } from '../ingest-error'

interface IngestTaskStatsBarProps {
  /** 可选项目 ID；未指定时统计当前用户可见的全部项目 */
  projectId?: number
}

/**
 * 格式化今日完成较昨日变化的辅助说明
 * @param today - 今日完成数
 * @param yesterday - 昨日完成数
 * @returns 可读对比文案
 */
const formatTodayDelta = (today: number, yesterday: number): string => {
  const diff = today - yesterday
  if (diff === 0) return `昨日 ${formatNumber(yesterday)}（持平）`
  return `昨日 ${formatNumber(yesterday)}（${diff > 0 ? `+${formatNumber(diff)}` : formatNumber(diff)}）`
}

/**
 * 数据接入任务统计指标栏（接口：GET /v1/ingest-tasks/statistics）
 * 严格展示服务端实时聚合数据，不从当前分页自行计算，也不自动轮询
 * @param props - 可选项目筛选范围
 */
export const IngestTaskStatsBar = ({ projectId }: IngestTaskStatsBarProps) => {
  const statsQuery = useQuery(ingestTaskStatisticsQueryOptions(projectId))
  const stats = statsQuery.data

  const items = useMemo<StatItem[]>(
    () => [
      {
        key: 'running',
        label: '运行中',
        value: stats?.running,
        tone: 'info',
        icon: <Activity size={16} strokeWidth={1.75} aria-hidden />,
        sub: '待处理 / 上传 / 核验',
      },
      {
        key: 'completed_today',
        label: '今日完成',
        value: stats?.completed_today,
        tone: 'success',
        icon: <CheckCircle2 size={16} strokeWidth={1.75} aria-hidden />,
        sub: stats ? formatTodayDelta(stats.completed_today, stats.completed_yesterday) : undefined,
      },
      {
        key: 'success_rate',
        label: '当日成功率',
        value: stats ? (stats.success_rate === null ? EMPTY_TEXT : stats.success_rate) : undefined,
        fractionDigits: 2,
        unit: stats && stats.success_rate !== null ? '%' : undefined,
        tone: 'purple',
        icon: <TrendingUp size={16} strokeWidth={1.75} aria-hidden />,
        sub: stats
          ? stats.success_rate === null
            ? '今日暂无终态任务'
            : '仅统计今日完成与失败'
          : undefined,
      },
      {
        key: 'warning_count',
        label: '核验告警',
        value: stats?.warning_count,
        tone: 'warning',
        icon: <AlertTriangle size={16} strokeWidth={1.75} aria-hidden />,
        sub: '存在目录或完整性告警',
      },
      {
        key: 'failed',
        label: '累计失败',
        value: stats?.failed,
        tone: 'danger',
        icon: <XCircle size={16} strokeWidth={1.75} aria-hidden />,
        sub: '支持重试检测或删除',
      },
      {
        key: 'total',
        label: '累计任务',
        value: stats?.total,
        tone: 'default',
        icon: <Layers size={16} strokeWidth={1.75} aria-hidden />,
        sub: stats ? `累计完成 ${formatNumber(stats.completed)}` : undefined,
      },
    ],
    [stats],
  )

  if (statsQuery.isError) {
    return (
      <Alert
        type="warning"
        showIcon
        className="mb-4"
        title={formatIngestError(statsQuery.error, '任务统计数据加载失败')}
        action={
          <Button size="small" onClick={() => void statsQuery.refetch()}>
            重试
          </Button>
        }
      />
    )
  }

  return <StatGrid items={items} loading={statsQuery.isPending} />
}
