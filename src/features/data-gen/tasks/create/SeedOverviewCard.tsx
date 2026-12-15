import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Skeleton, Tag } from 'antd'
import { seedOverviewQueryOptions } from '@/api/seeds'
import { EnumTag } from '@/components/EnumTag'
import { SeedDataType, SeedStatus } from '@/constants/enums'
import { EMPTY_TEXT, formatBytes, formatDuration, formatNumber } from '@/lib/format'

interface SeedOverviewCardProps {
  /** 已选中的种子 ID */
  seedId: number
}

/**
 * 任务创建页精简种子概览指标卡（接口：GET /api/v1/seeds/{seed_id}/overview）
 * 仅展示归属数据集、时长/帧数/分辨率、传感器配置与场景标签，不加载首帧预览图
 * @param props.seedId - 选中的种子 ID
 */
export const SeedOverviewCard = ({ seedId }: SeedOverviewCardProps) => {
  const {
    data: overview,
    isPending,
    isError,
    refetch,
  } = useQuery(seedOverviewQueryOptions(seedId, true))

  if (isPending) {
    return (
      <div className="rounded-xl border border-line bg-sunken/40 p-4">
        <Skeleton active paragraph={{ rows: 2 }} />
      </div>
    )
  }

  if (isError || !overview) {
    return (
      <Alert
        type="warning"
        showIcon
        title="种子概览信息加载失败"
        description="暂时无法获取该种子的构成摘要，你仍可重试加载或继续配置任务。"
        action={
          <Button size="small" onClick={() => void refetch()}>
            重试
          </Button>
        }
      />
    )
  }

  const { basic, composition, scene_tags: sceneTags } = overview

  const timingSummary = (() => {
    const parts: string[] = []
    if (composition.duration_sec !== null) parts.push(formatDuration(composition.duration_sec))
    if (composition.frames !== null) parts.push(`${formatNumber(composition.frames)} 帧`)
    if (composition.fps !== null) parts.push(`${composition.fps} fps`)
    return parts.length > 0 ? parts.join(' · ') : EMPTY_TEXT
  })()

  const resolutionSummary = (() => {
    const parts: string[] = []
    if (composition.resolution) parts.push(composition.resolution)
    if (composition.size_bytes !== null) parts.push(formatBytes(composition.size_bytes))
    return parts.length > 0 ? parts.join(' · ') : EMPTY_TEXT
  })()

  return (
    <div className="space-y-3 rounded-xl border border-line bg-sunken/40 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-fg">种子概览</span>
        <span className="font-mono text-xs text-fg-3 tabular-nums">ID {overview.seed_id}</span>
        <EnumTag enumDef={SeedStatus} value={overview.status} />
        <EnumTag enumDef={SeedDataType} value={overview.data_type} />
      </div>

      {/* 精简 4 列核心指标 */}
      <dl className="grid gap-3 rounded-lg border border-line bg-card p-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-xs text-fg-3">归属种子数据集</dt>
          <dd className="mt-1 truncate text-sm font-medium text-fg">
            {basic.dataset ? basic.dataset.name : '未归类'}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-fg-3">时长 / 帧数 / 帧率</dt>
          <dd className="mt-1 text-sm font-medium text-fg tabular-nums">{timingSummary}</dd>
        </div>
        <div>
          <dt className="text-xs text-fg-3">分辨率 / 体积</dt>
          <dd className="mt-1 text-sm font-medium text-fg tabular-nums">{resolutionSummary}</dd>
        </div>
        <div>
          <dt className="text-xs text-fg-3">传感器配置</dt>
          <dd
            className="mt-1 truncate text-sm font-medium text-fg"
            title={basic.sensor_config ?? undefined}
          >
            {basic.sensor_config || EMPTY_TEXT}
          </dd>
        </div>
      </dl>

      {sceneTags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-fg-3">场景标签：</span>
          {sceneTags.map((tag, index) => (
            <Tag
              key={`${tag}-${index}`}
              color={tag.startsWith('长尾-') ? 'warning' : undefined}
              className="me-0 text-xs"
            >
              {tag}
            </Tag>
          ))}
        </div>
      )}
    </div>
  )
}
