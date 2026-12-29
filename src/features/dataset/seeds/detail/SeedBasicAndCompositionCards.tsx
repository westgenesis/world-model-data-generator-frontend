import { App, Button, Descriptions, Tag, Tooltip } from 'antd'
import { Copy } from 'lucide-react'
import type { SeedBasic, SeedComposition } from '@/api/seeds'
import { SectionCard } from '@/components/SectionCard'
import { EMPTY_TEXT, formatBytes, formatDuration, formatNumber } from '@/lib/format'
import { formatModalityBadges } from '../seed-helpers'

interface SeedBasicAndCompositionCardsProps {
  /** 基础信息卡数据 */
  basic: SeedBasic
  /** 数据构成卡数据 */
  composition: SeedComposition
}

/**
 * 格式化标定文件计数摘要（如 `12 份（相机内参 6 份 · 相机外参 6 份）`）
 * @param calibration - 后端标定文件计数对象
 */
const formatCalibrationText = (calibration: SeedBasic['calibration']): string => {
  if (!calibration || calibration.total === null) return EMPTY_TEXT
  const details: string[] = []
  if (calibration.camera_intrinsics !== null) {
    details.push(`相机内参 ${calibration.camera_intrinsics} 份`)
  }
  if (calibration.camera_to_vehicle !== null) {
    details.push(`相机外参 ${calibration.camera_to_vehicle} 份`)
  }
  return details.length > 0
    ? `${calibration.total} 份（${details.join(' · ')}）`
    : `${calibration.total} 份`
}

/**
 * 种子详情页第 1 行两卡：基础信息 + 数据构成
 * @param props - basic 与 composition 字段
 */
export const SeedBasicAndCompositionCards = ({
  basic,
  composition,
}: SeedBasicAndCompositionCardsProps) => {
  const { message } = App.useApp()
  const modalityBadges = formatModalityBadges(composition.modality)

  const handleCopySourceRef = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      void message.success('已复制源原始资产路径')
    } catch {
      void message.error('复制失败，请手动选中复制')
    }
  }

  const durationText =
    composition.duration_sec !== null
      ? `${formatDuration(composition.duration_sec)}（${formatNumber(composition.duration_sec, 1)} 秒）`
      : EMPTY_TEXT

  const framesText = (() => {
    if (composition.frames === null && composition.fps === null) return EMPTY_TEXT
    const parts: string[] = []
    if (composition.frames !== null) parts.push(`${formatNumber(composition.frames)} 帧`)
    if (composition.fps !== null) parts.push(`@ ${composition.fps} fps`)
    return parts.join(' ')
  })()

  return (
    <>
      <SectionCard title="基础信息" className="h-full">
        <Descriptions column={1} size="small" styles={{ label: { width: 112 } }}>
          <Descriptions.Item label="归属数据集">
            {basic.dataset ? (
              <span className="font-medium text-fg">
                {basic.dataset.name}{' '}
                <span className="font-mono text-xs text-fg-3 tabular-nums">
                  （ID {basic.dataset.id}）
                </span>
              </span>
            ) : (
              <span className="text-fg-3">未归类</span>
            )}
          </Descriptions.Item>

          <Descriptions.Item label="来源接入任务">
            {basic.ingest_task?.job_id || basic.ingest_task?.name ? (
              <span className="inline-flex flex-wrap items-center gap-2">
                {basic.ingest_task.name && (
                  <span className="font-medium text-fg">{basic.ingest_task.name}</span>
                )}
                {basic.ingest_task.job_id && (
                  <span className="font-mono text-xs text-fg-2">{basic.ingest_task.job_id}</span>
                )}
                {basic.ingest_task.status && (
                  <Tag className="me-0 text-xs">{basic.ingest_task.status}</Tag>
                )}
              </span>
            ) : (
              <span className="text-fg-3">{EMPTY_TEXT}</span>
            )}
          </Descriptions.Item>

          <Descriptions.Item label="源原始资产">
            {basic.ingest_task?.source_ref ? (
              <div className="flex items-center gap-1.5">
                <Tooltip title={basic.ingest_task.source_ref}>
                  <span className="max-w-[320px] truncate font-mono text-xs text-fg-2">
                    {basic.ingest_task.source_ref}
                  </span>
                </Tooltip>
                <Button
                  type="text"
                  size="small"
                  aria-label="复制源原始资产路径"
                  icon={<Copy size={13} strokeWidth={1.75} />}
                  onClick={() => void handleCopySourceRef(basic.ingest_task!.source_ref!)}
                />
              </div>
            ) : (
              <span className="text-fg-3">{EMPTY_TEXT}</span>
            )}
          </Descriptions.Item>

          <Descriptions.Item label="传感器配置">
            {basic.sensor_config || <span className="text-fg-3">{EMPTY_TEXT}</span>}
          </Descriptions.Item>

          <Descriptions.Item label="标定文件">
            <span className="tabular-nums">{formatCalibrationText(basic.calibration)}</span>
          </Descriptions.Item>
        </Descriptions>
      </SectionCard>

      <SectionCard title="数据构成" sub="种子数据为逐帧图片与点云帧，不含视频" className="h-full">
        <Descriptions column={1} size="small" styles={{ label: { width: 100 } }}>
          <Descriptions.Item label="模态">
            {modalityBadges.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {modalityBadges.map((badge) => (
                  <Tag key={badge} className="me-0 text-xs">
                    {badge}
                  </Tag>
                ))}
              </div>
            ) : (
              <span className="text-fg-3">{EMPTY_TEXT}</span>
            )}
          </Descriptions.Item>

          <Descriptions.Item label="时长">
            <span className="tabular-nums">{durationText}</span>
          </Descriptions.Item>

          <Descriptions.Item label="帧数 / 帧率">
            <span className="tabular-nums">{framesText}</span>
          </Descriptions.Item>

          <Descriptions.Item label="分辨率">
            <span className="font-mono tabular-nums">{composition.resolution || EMPTY_TEXT}</span>
          </Descriptions.Item>

          <Descriptions.Item label="点云规模">
            <span className="tabular-nums">{composition.point_scale_per_frame || EMPTY_TEXT}</span>
          </Descriptions.Item>

          <Descriptions.Item label="文件大小">
            <span className="tabular-nums">{formatBytes(composition.size_bytes)}</span>
          </Descriptions.Item>
        </Descriptions>
      </SectionCard>
    </>
  )
}
