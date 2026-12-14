import type { Seed } from '@/api/seeds'
import { SeedDataType } from '@/constants/enums'
import { EMPTY_TEXT, formatDuration, formatNumber } from '@/lib/format'

/**
 * 判断数据类型是否为已定义枚举值
 * @param value - 后端返回的 data_type
 */
export const isKnownSeedDataType = (value: string): value is SeedDataType =>
  (SeedDataType.values as readonly string[]).includes(value)

/**
 * 获取种子展示名称（无名称时给出友好兜底）
 * @param seed - 种子记录
 */
export const getSeedDisplayName = (seed: Pick<Seed, 'name'>): string =>
  seed.name?.trim() || '未命名片段'

/**
 * 从标签项中提取可展示文案（兼容字符串及对象格式）
 * @param tag - 后端 tags 数组元素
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
 */
export const extractSeedTagLabels = (tags: unknown[] | null | undefined): string[] =>
  (tags ?? []).map(extractSeedTagLabel).filter((item): item is string => item !== null)

/**
 * 格式化时长与帧数复合信息（如 `02:47 · 1,670 帧`）
 * @param durationSec - 时长（秒）
 * @param frames - 帧数
 */
export const formatSeedDurationAndFrames = (
  durationSec: number | null,
  frames: number | null,
): string => {
  const parts: string[] = []
  if (durationSec !== null) parts.push(formatDuration(durationSec))
  if (frames !== null) parts.push(`${formatNumber(frames)} 帧`)
  return parts.length > 0 ? parts.join(' · ') : EMPTY_TEXT
}
