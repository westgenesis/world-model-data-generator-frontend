import dayjs from 'dayjs'
import { TaskCameraKey } from '@/constants/enums'
import { EMPTY_TEXT, formatDuration, formatNumber } from '@/lib/format'

/** 常见相机编号键与中文视角名称的兜底映射 */
const EXTRA_CAMERA_LABELS: Record<string, string> = {
  image_0: '前视主摄 (0)',
  image_1: '前视宽角 (1)',
  image_2: '左前侧视 (2)',
  image_3: '右前侧视 (3)',
  image_4: '左后侧视 (4)',
  image_5: '右后侧视 (5)',
  front_wide: '前视广角',
  front_main: '前视主摄',
  lidar: '点云帧 (BEV)',
}

/** 模态键英文到中文的兜底映射（兼容后端已译中文键与原始英文键） */
const MODALITY_KEY_LABELS: Record<string, string> = {
  图像: '图像',
  点云: '点云',
  标签: '标签',
  GNSS: 'GNSS',
  道路线: '道路线',
  标定: '标定',
  camera: '图像',
  cameras: '图像',
  video: '图像',
  video6: '6 路图像',
  lidar: '点云',
  gnss: 'GNSS',
  gnssimu: 'GNSS/IMU',
  gt: '真值标注',
  roadline: '道路线',
  calib: '标定',
  calibration: '标定',
}

/** 字节单位（按 1024 进制向上换算） */
const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'] as const

/**
 * 获取种子展示名称（无名称时给出友好兜底）
 * @param name - 后端返回的种子名称
 * @returns 展示名称
 */
export const getSeedDisplayName = (name: string | null | undefined): string =>
  name?.trim() || '未命名片段'

/**
 * 从标签项中提取可展示文案（兼容字符串、数字及对象格式）
 * @param tag - 后端 tags 数组元素
 * @returns 可展示文案；无法解析时返回 null
 */
export const extractSeedTagLabel = (tag: unknown): string | null => {
  if (typeof tag === 'string') return tag.trim() || null
  if (typeof tag === 'number') return String(tag)
  if (tag && typeof tag === 'object') {
    const record = tag as Record<string, unknown>
    const value = record.value ?? record.label ?? record.name
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return null
}

/**
 * 提取种子全部有效标签文本
 * @param tags - 种子标签数组
 * @returns 去空后的标签字符串数组
 */
export const extractSeedTagLabels = (tags: unknown[] | null | undefined): string[] =>
  (tags ?? []).map(extractSeedTagLabel).filter((item): item is string => item !== null)

/**
 * 格式化时长与帧数复合信息（如 `02:47 · 1,670 帧`）
 * @param durationSec - 时长（秒）
 * @param frames - 帧数
 * @returns 格式化文案
 */
export const formatSeedDurationAndFrames = (
  durationSec: number | null | undefined,
  frames: number | null | undefined,
): string => {
  const parts: string[] = []
  if (durationSec !== null && durationSec !== undefined) parts.push(formatDuration(durationSec))
  if (frames !== null && frames !== undefined) parts.push(`${formatNumber(frames)} 帧`)
  return parts.length > 0 ? parts.join(' · ') : EMPTY_TEXT
}

/**
 * 将后端 modality 对象解析为适合徽标展示的中文项列表
 * @param modality - 传感器构成对象（键可能为中文或英文，fps 透传）
 * @returns 模态展示项（如 `6 路图像`、`点云`、`GNSS`）
 */
export const formatModalityBadges = (
  modality: Record<string, unknown> | null | undefined,
): string[] => {
  if (!modality) return []
  const badges: string[] = []
  for (const [rawKey, rawValue] of Object.entries(modality)) {
    if (
      rawKey === 'fps' ||
      rawKey === 'pointScale' ||
      rawValue === null ||
      rawValue === undefined ||
      rawValue === false
    ) {
      continue
    }
    const label = MODALITY_KEY_LABELS[rawKey] ?? rawKey
    if (typeof rawValue === 'number') {
      if (rawValue <= 0) continue
      if (label === '图像') {
        badges.push(`${rawValue} 路图像`)
      } else {
        badges.push(`${label} ${rawValue}`)
      }
    } else if (typeof rawValue === 'string') {
      const trimmed = rawValue.trim()
      if (!trimmed) continue
      badges.push(trimmed === 'true' ? label : `${label}：${trimmed}`)
    } else if (rawValue === true) {
      badges.push(label)
    } else if (Array.isArray(rawValue) && rawValue.length > 0) {
      badges.push(`${label} (${rawValue.length})`)
    } else if (typeof rawValue === 'object') {
      badges.push(label)
    }
  }
  return badges
}

/**
 * 将相机键格式化为友好的中文视角名称
 * @param camera - 后端返回的相机键（如 `front_wide_120fov`、`camera_image_0`、`lidar`）
 * @returns 友好展示文案
 */
export const formatCameraLabel = (camera: string): string => {
  const normalized = camera.startsWith('camera_') ? camera.slice('camera_'.length) : camera
  const withPrefix = `camera_${normalized}`
  const matchedTaskCamera = TaskCameraKey.items.find((item) => item.value === withPrefix)
  if (matchedTaskCamera) return matchedTaskCamera.label
  return EXTRA_CAMERA_LABELS[normalized] ?? EXTRA_CAMERA_LABELS[camera] ?? camera
}

/**
 * 将字节数拆分为数值与单位（供 StatCard 数字动画展示）
 * @param bytes - 字节数
 * @returns 拆分后的数值、单位与小数位
 */
export const splitBytesForStat = (
  bytes: number | null | undefined,
): { value: number; unit: string; fractionDigits: number } => {
  if (bytes === null || bytes === undefined || bytes <= 0) {
    return { value: 0, unit: 'B', fractionDigits: 0 }
  }
  let value = bytes
  let unitIndex = 0
  while (value >= 1024 && unitIndex < BYTE_UNITS.length - 1) {
    value /= 1024
    unitIndex += 1
  }
  const fractionDigits = unitIndex === 0 || value >= 100 ? 0 : 1
  return {
    value: Number(value.toFixed(fractionDigits)),
    unit: BYTE_UNITS[unitIndex] ?? 'B',
    fractionDigits,
  }
}

/**
 * 格式化帧毫秒时间戳（`YYYY-MM-DD HH:mm:ss.SSS`）
 * @param ts - 毫秒时间戳
 * @returns 可读时间字符串
 */
export const formatFrameTimestamp = (ts: number | null | undefined): string => {
  if (ts === null || ts === undefined || !Number.isFinite(ts)) return EMPTY_TEXT
  return dayjs(ts).format('YYYY-MM-DD HH:mm:ss.SSS')
}

/**
 * 计算当前帧相对首帧的时间偏移（如 `+0.00s`、`+12.35s`）
 * @param ts - 当前帧毫秒时间戳
 * @param firstTs - 首帧毫秒时间戳
 * @returns 相对偏移字符串
 */
export const formatFrameOffset = (ts: number, firstTs: number | undefined): string => {
  if (firstTs === undefined) return EMPTY_TEXT
  const diffSec = Math.max(0, (ts - firstTs) / 1000)
  return `+${diffSec.toFixed(2)}s`
}

/**
 * 从种子 lineage 字典中提取来源 scene 种子 ID（用于 control 详情页跳转源片段）
 * @param lineage - SeedDetail.lineage 字段
 * @returns 来源 scene 种子数值 ID；无法解析时返回 null
 */
export const extractSourceSeedId = (
  lineage: Record<string, unknown> | null | undefined,
): number | null => {
  if (!lineage) return null
  const raw = lineage.source_seed_id
  if (typeof raw === 'number' && Number.isInteger(raw) && raw > 0) return raw
  if (typeof raw === 'string' && /^\d+$/.test(raw)) return Number(raw)
  return null
}
