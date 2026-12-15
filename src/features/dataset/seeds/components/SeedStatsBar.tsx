import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Clock, Film, HardDrive, Layers, SlidersHorizontal } from 'lucide-react'
import { seedStatsQueryOptions } from '@/api/seeds'
import { StatGrid } from '@/components/StatCard'
import { splitBytesForStat } from '../seed-helpers'

/** 统计卡片图标尺寸 */
const ICON_SIZE = 16

interface SeedStatsBarProps {
  /** 当前项目 ID；为空时统计全部可见片段 */
  projectId?: number
  /** 当前选中的数据集 ID；为空时不限数据集 */
  datasetId?: number
}

/**
 * 种子数据顶部统计卡（接口：GET /api/v1/seeds/stats，M4 六卡）
 * 随项目与左侧数据集筛选同步收敛
 * @param props - 项目与数据集筛选参数
 */
export const SeedStatsBar = ({ projectId, datasetId }: SeedStatsBarProps) => {
  const { data, isPending } = useQuery(
    seedStatsQueryOptions({ project_id: projectId, dataset_id: datasetId }),
  )

  const total = data?.total ?? 0
  const capacity = splitBytesForStat(data?.size_bytes_total)

  return (
    <StatGrid
      loading={isPending}
      items={[
        {
          key: 'total',
          label: '片段总数',
          value: data?.total,
          tone: 'default',
          icon: <Layers size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
        },
        {
          key: 'scene_count',
          label: 'scene 片段',
          value: data?.scene_count,
          tone: 'info',
          ratio: total > 0 ? (data?.scene_count ?? 0) / total : undefined,
          icon: <Film size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
        },
        {
          key: 'control_count',
          label: 'control 片段',
          value: data?.control_count,
          tone: 'purple',
          ratio: total > 0 ? (data?.control_count ?? 0) / total : undefined,
          icon: <SlidersHorizontal size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
        },
        {
          key: 'completed',
          label: '处理完成',
          value: data?.completed,
          tone: 'success',
          ratio: total > 0 ? (data?.completed ?? 0) / total : undefined,
          icon: <CheckCircle2 size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
        },
        {
          key: 'processing',
          label: '处理中',
          value: data?.processing,
          tone: 'warning',
          ratio: total > 0 ? (data?.processing ?? 0) / total : undefined,
          icon: <Clock size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
        },
        {
          key: 'size_bytes_total',
          label: '总容量',
          value: data ? capacity.value : undefined,
          fractionDigits: capacity.fractionDigits,
          unit: data ? capacity.unit : undefined,
          tone: 'default',
          sub: '含已入库有效产物',
          icon: <HardDrive size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
        },
      ]}
    />
  )
}
