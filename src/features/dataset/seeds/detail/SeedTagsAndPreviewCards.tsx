import { Link } from '@tanstack/react-router'
import { App, Button, Empty, Tag, Tooltip } from 'antd'
import { Copy, Images, Radar, Tags } from 'lucide-react'
import type { SeedPreview } from '@/api/seeds'
import { SectionCard } from '@/components/SectionCard'
import type { SeedDataType } from '@/constants/enums'
import { EMPTY_TEXT } from '@/lib/format'
import { SeedPreviewImage } from '../components/SeedPreviewImage'
import { formatCameraLabel, formatFrameTimestamp } from '../seed-helpers'

interface SeedTagsAndPreviewCardsProps {
  /** 种子 ID */
  seedId: number
  /** 种子形态（scene / control） */
  dataType: SeedDataType
  /** 场景标签列表 */
  sceneTags: string[]
  /** 逐相机首帧预览列表 */
  previews: SeedPreview[]
  /** 点云首帧预览（BEV 源） */
  lidarPreview: SeedPreview | null
  /** 点击打标签按钮回调 */
  onOpenTag: () => void
}

/**
 * 种子详情页第 2 行两卡：场景标签 + 首帧预览（6 路多视角图像帧 + 点云首帧元数据）
 * @param props - 标签、相机首帧与点云首帧信息
 */
export const SeedTagsAndPreviewCards = ({
  seedId,
  dataType,
  sceneTags,
  previews,
  lidarPreview,
  onOpenTag,
}: SeedTagsAndPreviewCardsProps) => {
  const { message } = App.useApp()

  const handleCopyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      void message.success('已复制首帧链接')
    } catch {
      void message.error('复制失败，请手动选中复制')
    }
  }

  return (
    <>
      <SectionCard
        title="场景标签"
        sub="全局标签，来自「场景标签」"
        className="h-full"
        extra={
          <Button
            size="small"
            icon={<Tags size={13} strokeWidth={1.75} aria-hidden />}
            onClick={onOpenTag}
          >
            打标签
          </Button>
        }
      >
        {sceneTags.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {sceneTags.map((tag, index) => (
              <Tag
                key={`${tag}-${index}`}
                color={tag.startsWith('长尾-') ? 'warning' : undefined}
                className="me-0 px-2.5 py-0.5 text-xs"
              >
                {tag}
              </Tag>
            ))}
          </div>
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无场景标签" />
        )}
      </SectionCard>

      <SectionCard
        title="首帧预览"
        sub="多视角图像帧 + 点云帧"
        className="h-full"
        extra={
          dataType === 'scene' &&
          previews.length > 0 && (
            <Link to="/dataset/seed/$seedId/frames" params={{ seedId: String(seedId) }}>
              <Button
                type="primary"
                size="small"
                icon={<Images size={13} strokeWidth={1.75} aria-hidden />}
              >
                相机帧清单
              </Button>
            </Link>
          )
        }
      >
        {previews.length === 0 && !lidarPreview ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              dataType === 'control'
                ? 'control 片段暂无图像首帧预览'
                : '暂无首帧预览产物（待处理完成或 MinIO 未配置）'
            }
          />
        ) : (
          <div className="space-y-3">
            {previews.length > 0 && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {previews.map((item) => {
                  const hasFrame = Boolean(item.first_url)
                  const label = formatCameraLabel(item.camera)
                  return (
                    <div
                      key={item.camera}
                      className="overflow-hidden rounded-lg border border-line bg-sunken/40"
                    >
                      <SeedPreviewImage
                        seedId={seedId}
                        camera={item.camera}
                        src={item.first_url}
                        available={hasFrame}
                        className="aspect-video w-full"
                      />
                      <div className="flex items-center justify-between gap-1.5 border-t border-line bg-card px-2.5 py-1.5">
                        <div className="min-w-0">
                          <Tooltip title={`${label}（${item.camera}）`}>
                            <div className="truncate text-xs font-medium text-fg">{label}</div>
                          </Tooltip>
                          <div className="truncate font-mono text-[11px] text-fg-3 tabular-nums">
                            {item.first_ts !== null ? `ts ${item.first_ts}` : '无首帧'}
                          </div>
                        </div>
                        {dataType === 'scene' && (
                          <Link
                            to="/dataset/seed/$seedId/frames"
                            params={{ seedId: String(seedId) }}
                            search={{ camera: item.camera }}
                            className="shrink-0 text-xs font-medium text-primary hover:underline"
                          >
                            帧清单
                          </Link>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {lidarPreview && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-sunken/50 px-3 py-2.5 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-purple-soft text-purple">
                    <Radar size={15} strokeWidth={1.75} aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <div className="font-medium text-fg">点云首帧（BEV 预览源）</div>
                    <Tooltip title={lidarPreview.first_url ?? undefined}>
                      <div className="truncate font-mono text-[11px] text-fg-3 tabular-nums">
                        {lidarPreview.first_ts !== null
                          ? formatFrameTimestamp(lidarPreview.first_ts)
                          : lidarPreview.first_url || EMPTY_TEXT}
                      </div>
                    </Tooltip>
                  </div>
                </div>
                {lidarPreview.first_url && (
                  <Button
                    size="small"
                    type="text"
                    icon={<Copy size={13} strokeWidth={1.75} />}
                    onClick={() => void handleCopyUrl(lidarPreview.first_url!)}
                  >
                    复制链接
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </SectionCard>
    </>
  )
}
