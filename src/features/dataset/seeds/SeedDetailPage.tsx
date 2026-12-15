import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { Button, Result, Skeleton } from 'antd'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { seedDetailQueryOptions, seedOverviewQueryOptions } from '@/api/seeds'
import { isHttpStatus } from '@/lib/http'
import { SeedBatchTagModal } from './components/SeedBatchTagModal'
import { SeedBasicAndCompositionCards } from './detail/SeedBasicAndCompositionCards'
import { SeedDetailHeader } from './detail/SeedDetailHeader'
import { SeedStatsAndLineageCards } from './detail/SeedStatsAndLineageCards'
import { SeedTagsAndPreviewCards } from './detail/SeedTagsAndPreviewCards'
import { extractSourceSeedId, getSeedDisplayName } from './seed-helpers'

const routeApi = getRouteApi('/_app/dataset/seed/$seedId/')

interface SeedDetailViewProps {
  /** 种子数字 ID（可能非法，需做校验） */
  seedId: number
}

/**
 * 种子详情视图（接口：GET /api/v1/seeds/{seed_id}/overview，M4 六卡布局，统一支持 scene 与 control）
 * @param props - 种子数字 ID
 */
export const SeedDetailView = ({ seedId }: SeedDetailViewProps) => {
  const validId = Number.isInteger(seedId) && seedId > 0
  const [tagOpen, setTagOpen] = useState(false)

  const {
    data: overview,
    isPending,
    error,
    refetch,
  } = useQuery(seedOverviewQueryOptions(validId ? seedId : undefined, validId))

  /** control 类型种子补查行详情以提取 lineage.source_seed_id 用于跳转来源 scene 片段 */
  const { data: controlDetail } = useQuery(
    seedDetailQueryOptions(
      validId ? seedId : undefined,
      validId && overview?.data_type === 'control',
    ),
  )

  if (!validId || (error && isHttpStatus(error, 404))) {
    return (
      <Result
        status="404"
        title="种子片段不存在"
        subTitle="该种子片段可能已被移除或访问链接有误"
        extra={
          <Link to="/dataset/seed">
            <Button type="primary">返回种子数据列表</Button>
          </Link>
        }
      />
    )
  }

  if (isPending) {
    return (
      <div className="space-y-4">
        <Skeleton.Button active size="small" shape="round" className="!w-28" />
        <div className="rounded-2xl border border-line bg-card p-6 shadow-card">
          <Skeleton active avatar={{ shape: 'square', size: 44 }} paragraph={{ rows: 3 }} />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-line bg-card p-5 shadow-card">
            <Skeleton active paragraph={{ rows: 4 }} />
          </div>
          <div className="rounded-xl border border-line bg-card p-5 shadow-card">
            <Skeleton active paragraph={{ rows: 4 }} />
          </div>
        </div>
      </div>
    )
  }

  if (error || !overview) {
    return (
      <Result
        status="error"
        title="种子详情加载失败"
        subTitle="请检查网络连接或稍后重试"
        extra={
          <div className="flex justify-center gap-2">
            <Button onClick={() => void refetch()}>重试</Button>
            <Link to="/dataset/seed">
              <Button type="primary">返回种子数据列表</Button>
            </Link>
          </div>
        }
      />
    )
  }

  const sourceSeedId =
    overview.data_type === 'control' ? extractSourceSeedId(controlDetail?.lineage) : null

  return (
    <div className="space-y-4">
      <div>
        <Link to="/dataset/seed">
          <Button
            type="text"
            size="small"
            icon={<ArrowLeft size={15} strokeWidth={1.75} aria-hidden />}
            className="-ms-1.5"
          >
            返回种子数据列表
          </Button>
        </Link>
      </div>

      <SeedDetailHeader
        overview={overview}
        sourceSeedId={sourceSeedId}
        onOpenTag={() => setTagOpen(true)}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <SeedBasicAndCompositionCards basic={overview.basic} composition={overview.composition} />

        <SeedTagsAndPreviewCards
          seedId={overview.seed_id}
          dataType={overview.data_type}
          sceneTags={overview.scene_tags}
          previews={overview.preview}
          lidarPreview={overview.lidar_preview}
          onOpenTag={() => setTagOpen(true)}
        />

        <SeedStatsAndLineageCards callStats={overview.call_stats} lineage={overview.lineage} />
      </div>

      <SeedBatchTagModal
        open={tagOpen}
        seedIds={[overview.seed_id]}
        targetLabel={getSeedDisplayName(overview.name)}
        onClose={() => setTagOpen(false)}
      />
    </div>
  )
}

/** 种子详情路由页（参数：seedId） */
export const SeedDetailPage = () => {
  const { seedId } = routeApi.useParams()
  return <SeedDetailView seedId={Number(seedId)} />
}
