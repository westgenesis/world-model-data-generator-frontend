import { Link } from '@tanstack/react-router'
import { Alert, Button, Tag } from 'antd'
import { ArrowUpRight, Images, Sprout, Tags } from 'lucide-react'
import type { SeedOverview } from '@/api/seeds'
import { EnumTag } from '@/components/EnumTag'
import { SeedDataType, SeedStatus } from '@/constants/enums'
import { EMPTY_TEXT, formatBytes, formatDateTime } from '@/lib/format'
import { getSeedDisplayName } from '../seed-helpers'

interface SeedDetailHeaderProps {
  /** 种子详情六卡概览 */
  overview: SeedOverview
  /** 若为 control 种子且查到来源 scene ID，则高亮展示跳转入口 */
  sourceSeedId: number | null
  /** 打开打标签弹窗 */
  onOpenTag: () => void
}

/**
 * 种子详情页头部卡片：展示片段名称、状态、形态、数据集徽标、核心元信息及快捷操作
 * @param props - 种子概览、来源 scene ID 与打标回调
 */
export const SeedDetailHeader = ({ overview, sourceSeedId, onOpenTag }: SeedDetailHeaderProps) => {
  const displayName = getSeedDisplayName(overview.name)
  const hasPreviewCameras = overview.preview.length > 0
  const showFramesAction = overview.data_type === 'scene' && hasPreviewCameras

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-line bg-card p-5 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3.5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Sprout size={20} strokeWidth={1.75} aria-hidden />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-lg font-semibold text-fg">{displayName}</h1>
                <EnumTag enumDef={SeedStatus} value={overview.status} />
                <EnumTag enumDef={SeedDataType} value={overview.data_type} />
                {overview.basic.dataset && (
                  <Tag className="me-0">{overview.basic.dataset.name}</Tag>
                )}
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-fg-2">
                <span>
                  片段 ID：
                  <strong className="font-mono font-medium text-fg tabular-nums">
                    {overview.seed_id}
                  </strong>
                </span>
                <span>
                  所属项目：
                  <strong className="font-medium text-fg">
                    {overview.project_name || EMPTY_TEXT}
                  </strong>
                </span>
                <span>
                  创建人：
                  <strong className="font-medium text-fg">
                    {overview.created_by || EMPTY_TEXT}
                  </strong>
                </span>
                <span>
                  创建时间：
                  <strong className="font-medium text-fg tabular-nums">
                    {formatDateTime(overview.created_at)}
                  </strong>
                </span>
                <span>
                  容量：
                  <strong className="font-medium text-fg tabular-nums">
                    {formatBytes(overview.composition.size_bytes)}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button icon={<Tags size={15} strokeWidth={1.75} aria-hidden />} onClick={onOpenTag}>
              打标签
            </Button>
            {showFramesAction && (
              <Link to="/dataset/seed/$seedId/frames" params={{ seedId: String(overview.seed_id) }}>
                <Button type="primary" icon={<Images size={15} strokeWidth={1.75} aria-hidden />}>
                  查看相机帧清单
                </Button>
              </Link>
            )}
          </div>
        </div>
      </div>

      {overview.data_type === 'control' && (
        <Alert
          type="info"
          showIcon
          title="当前为 control 数据片段"
          description={
            <div className="flex flex-wrap items-center gap-2">
              <span>
                由原始 scene 种子解析得到，用于场景增强泛化；标签、被引用与血缘均独立维护。
              </span>
              {sourceSeedId !== null && (
                <Link
                  to="/dataset/seed/$seedId"
                  params={{ seedId: String(sourceSeedId) }}
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  <span>查看来源 scene 片段（ID {sourceSeedId}）</span>
                  <ArrowUpRight size={13} strokeWidth={1.75} aria-hidden />
                </Link>
              )}
            </div>
          }
        />
      )}
    </div>
  )
}
