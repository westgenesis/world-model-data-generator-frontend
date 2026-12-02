import { useQuery } from '@tanstack/react-query'
import { Archive, FolderKanban, Play, Users } from 'lucide-react'
import { projectStatsQueryOptions } from '@/api/projects'
import { StatGrid } from '@/components/StatCard'

/** 统计卡片图标尺寸与线宽，与页面其他图标保持一致 */
const ICON_SIZE = 16

/** 项目统计卡（接口：GET /v1/projects/stats） */
export const ProjectStats = () => {
  const { data, isPending } = useQuery(projectStatsQueryOptions)
  const total = data?.total

  return (
    <StatGrid
      loading={isPending}
      items={[
        {
          key: 'total',
          label: '项目总数',
          value: data?.total,
          icon: <FolderKanban size={ICON_SIZE} strokeWidth={1.75} />,
        },
        {
          key: 'active',
          label: '进行中',
          tone: 'success',
          value: data?.active,
          icon: <Play size={ICON_SIZE} strokeWidth={1.75} />,
          ratio: total ? (data?.active ?? 0) / total : undefined,
        },
        {
          key: 'archived',
          label: '已归档',
          tone: 'default',
          value: data?.archived,
          icon: <Archive size={ICON_SIZE} strokeWidth={1.75} />,
          ratio: total ? (data?.archived ?? 0) / total : undefined,
        },
        {
          key: 'member_total',
          label: '参与人数',
          tone: 'info',
          value: data?.member_total,
          icon: <Users size={ICON_SIZE} strokeWidth={1.75} />,
        },
      ]}
    />
  )
}
