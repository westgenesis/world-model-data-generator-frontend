import { useQuery } from '@tanstack/react-query'
import { Archive, CheckCircle2, Clock, ListTodo, Play, XCircle } from 'lucide-react'
import { taskStatsQueryOptions } from '@/api/tasks'
import { StatGrid } from '@/components/StatCard'
import { formatWaitDuration } from '../task-format'

/** 统计卡片图标尺寸，与页面其他图标保持一致 */
const ICON_SIZE = 16

interface TaskStatsBarProps {
  /** 当前项目 ID；为空时统计全部可见任务 */
  projectId?: number
}

/**
 * 任务管理顶部统计卡（接口：GET /api/v1/tasks/stats）
 * @param props - 项目作用域参数
 */
export const TaskStatsBar = ({ projectId }: TaskStatsBarProps) => {
  const { data, isPending } = useQuery(taskStatsQueryOptions(projectId))
  const total = data?.total ?? 0

  const queuedSub =
    data && data.queued > 0
      ? `平均等待 ${formatWaitDuration(data.queued_avg_wait_sec)}`
      : '当前无排队任务'

  return (
    <StatGrid
      loading={isPending}
      items={[
        {
          key: 'total',
          label: '全部任务',
          value: data?.total,
          tone: 'default',
          icon: <ListTodo size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
        },
        {
          key: 'running',
          label: '运行中',
          value: data?.running,
          tone: 'info',
          ratio: total > 0 ? (data?.running ?? 0) / total : undefined,
          icon: <Play size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
        },
        {
          key: 'queued',
          label: '排队中',
          value: data?.queued,
          tone: 'warning',
          sub: queuedSub,
          icon: <Clock size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
        },
        {
          key: 'completed',
          label: '已完成',
          value: data?.completed,
          tone: 'success',
          ratio: total > 0 ? (data?.completed ?? 0) / total : undefined,
          icon: <CheckCircle2 size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
        },
        {
          key: 'failed_terminated',
          label: '失败 / 终止',
          value: data?.failed_terminated,
          tone: 'danger',
          ratio: total > 0 ? (data?.failed_terminated ?? 0) / total : undefined,
          icon: <XCircle size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
        },
        {
          key: 'archived',
          label: '已归档',
          value: data?.archived,
          tone: 'default',
          sub: '只读，可被血缘引用',
          icon: <Archive size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
        },
      ]}
    />
  )
}
