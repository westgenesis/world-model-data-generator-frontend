import { Alert, App, Button, Descriptions, InputNumber, Slider, Tag, Tooltip } from 'antd'
import { ChevronLeft, ChevronRight, Copy, FolderOpen } from 'lucide-react'
import type { SeedFrame, SeedPreview } from '@/api/seeds'
import { SectionCard } from '@/components/SectionCard'
import { EMPTY_TEXT, formatBytes, formatNumber } from '@/lib/format'
import { SeedPreviewImage } from '../components/SeedPreviewImage'
import { formatCameraLabel, formatFrameOffset, formatFrameTimestamp } from '../seed-helpers'

interface CameraFrameStageCardProps {
  /** 种子 ID */
  seedId: number
  /** 当前选中的相机键 */
  camera: string
  /** 当前相机的首帧预览信息 */
  previewMeta?: SeedPreview
  /** MinIO 帧目录前缀 */
  prefix?: string
  /** 当前相机帧列表（按毫秒时间戳升序） */
  frames: SeedFrame[]
  /** 是否正在加载帧清单 */
  loading: boolean
  /** 当前定位帧索引（0-based） */
  activeIndex: number
  /** 变更定位帧索引回调 */
  onChangeIndex: (index: number) => void
}

/**
 * 相机帧清单顶部舞台卡：左侧展示当前相机首帧预览图，右侧提供帧索引控制条与当前帧元数据详情
 * @param props - 种子、相机、帧列表与当前选中索引
 */
export const CameraFrameStageCard = ({
  seedId,
  camera,
  previewMeta,
  prefix,
  frames,
  loading,
  activeIndex,
  onChangeIndex,
}: CameraFrameStageCardProps) => {
  const { message } = App.useApp()
  const total = frames.length
  const safeIndex = total > 0 ? Math.min(Math.max(0, activeIndex), total - 1) : 0
  const activeFrame = frames[safeIndex]
  const firstTs = frames[0]?.ts
  const cameraLabel = formatCameraLabel(camera)
  const hasPreviewImage = Boolean(previewMeta?.first_url) || total > 0

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      void message.success(`已复制${label}`)
    } catch {
      void message.error('复制失败，请手动选中复制')
    }
  }

  return (
    <SectionCard
      title={`${cameraLabel} · 首帧预览与帧索引定位`}
      sub={camera}
      extra={
        prefix && (
          <div className="flex items-center gap-1.5 text-xs text-fg-2">
            <FolderOpen size={14} strokeWidth={1.75} className="text-fg-3" aria-hidden />
            <Tooltip title={`MinIO 帧前缀：${prefix}`}>
              <span className="max-w-[260px] truncate font-mono">{prefix}</span>
            </Tooltip>
            <Button
              type="text"
              size="small"
              aria-label="复制帧目录前缀"
              icon={<Copy size={13} strokeWidth={1.75} />}
              onClick={() => void copyText(prefix, '帧目录前缀')}
            />
          </div>
        )
      }
    >
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        {/* 左侧：当前相机首帧预览图 */}
        <div className="overflow-hidden rounded-xl border border-line bg-sunken/40">
          <SeedPreviewImage
            seedId={seedId}
            camera={camera}
            src={previewMeta?.first_url}
            available={hasPreviewImage}
            className="aspect-video w-full"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-card px-3 py-2 text-xs">
            <span className="font-medium text-fg">首帧预览图</span>
            <span className="font-mono text-fg-3 tabular-nums">
              {previewMeta?.first_ts !== null && previewMeta?.first_ts !== undefined
                ? `ts ${previewMeta.first_ts}`
                : firstTs !== undefined
                  ? `ts ${firstTs}`
                  : EMPTY_TEXT}
            </span>
          </div>
        </div>

        {/* 右侧：帧索引控制条 + 当前帧元数据 */}
        <div className="flex min-w-0 flex-col gap-4">
          <div className="rounded-xl border border-line bg-sunken/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-fg">帧索引控制</span>
                <Tag color="processing" className="me-0 font-mono tabular-nums">
                  {total > 0 ? `${safeIndex + 1} / ${formatNumber(total)}` : '0 / 0'}
                </Tag>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="small"
                  disabled={loading || total === 0 || safeIndex <= 0}
                  icon={<ChevronLeft size={14} strokeWidth={1.75} />}
                  onClick={() => onChangeIndex(Math.max(0, safeIndex - 1))}
                >
                  上一帧
                </Button>
                <Button
                  size="small"
                  disabled={loading || total === 0 || safeIndex >= total - 1}
                  icon={<ChevronRight size={14} strokeWidth={1.75} />}
                  iconPlacement="end"
                  onClick={() => onChangeIndex(Math.min(total - 1, safeIndex + 1))}
                >
                  下一帧
                </Button>
                <div className="flex items-center gap-1.5 text-xs text-fg-2">
                  <span>跳转</span>
                  <InputNumber
                    aria-label="跳转帧号"
                    size="small"
                    min={1}
                    max={Math.max(1, total)}
                    disabled={loading || total === 0}
                    value={total > 0 ? safeIndex + 1 : undefined}
                    className="w-20"
                    onChange={(val) => {
                      if (typeof val === 'number' && Number.isInteger(val)) {
                        onChangeIndex(Math.min(Math.max(0, val - 1), total - 1))
                      }
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="mt-3 px-1">
              <Slider
                min={1}
                max={Math.max(1, total)}
                disabled={loading || total <= 1}
                value={total > 0 ? safeIndex + 1 : 1}
                tooltip={{
                  formatter: (val) => {
                    const frame = val ? frames[val - 1] : undefined
                    return frame ? `第 ${val} 帧 · ${formatFrameOffset(frame.ts, firstTs)}` : ''
                  },
                }}
                onChange={(val) => onChangeIndex(Math.min(Math.max(0, val - 1), total - 1))}
              />
              <div className="flex justify-between font-mono text-[11px] text-fg-3 tabular-nums">
                <span>帧 1</span>
                {total > 2 && <span>帧 {Math.ceil(total / 2)}</span>}
                <span>帧 {formatNumber(total)}</span>
              </div>
            </div>
          </div>

          <Descriptions size="small" column={{ xs: 1, sm: 2 }} bordered>
            <Descriptions.Item label="毫秒时间戳">
              <span className="font-mono tabular-nums">
                {activeFrame ? activeFrame.ts : EMPTY_TEXT}
              </span>
            </Descriptions.Item>
            <Descriptions.Item label="相对首帧偏移">
              <span className="font-mono tabular-nums">
                {activeFrame ? formatFrameOffset(activeFrame.ts, firstTs) : EMPTY_TEXT}
              </span>
            </Descriptions.Item>
            <Descriptions.Item label="格式化时间">
              <span className="font-mono tabular-nums">
                {activeFrame ? formatFrameTimestamp(activeFrame.ts) : EMPTY_TEXT}
              </span>
            </Descriptions.Item>
            <Descriptions.Item label="单帧大小">
              <span className="tabular-nums">
                {activeFrame ? formatBytes(activeFrame.size) : EMPTY_TEXT}
              </span>
            </Descriptions.Item>
            <Descriptions.Item label="对象 Key" span={2}>
              {activeFrame ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs break-all text-fg-2">{activeFrame.key}</span>
                  <Button
                    type="text"
                    size="small"
                    aria-label="复制当前帧对象 Key"
                    icon={<Copy size={13} strokeWidth={1.75} />}
                    onClick={() => void copyText(activeFrame.key, '当前帧对象 Key')}
                  />
                </div>
              ) : (
                EMPTY_TEXT
              )}
            </Descriptions.Item>
          </Descriptions>

          <Alert
            type="info"
            showIcon
            title="当前预览接口提供逐相机首帧图像；下方帧清单按毫秒时间戳升序展示该相机全部帧元数据，点击任意行可同步定位并复制对象 Key。"
          />
        </div>
      </div>
    </SectionCard>
  )
}
