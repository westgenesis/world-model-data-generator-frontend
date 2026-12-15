import type { Seed, SeedControl, SeedDetail, SeedScene } from '@/api/seeds'
import { SeedDataType } from '@/constants/enums'
import {
  extractSeedTagLabels,
  formatModalityBadges,
  formatSeedDurationAndFrames,
  getSeedDisplayName as getDisplayNameFromRaw,
} from '@/features/dataset/seeds/seed-helpers'
import { EMPTY_TEXT, formatBytes, formatNumber } from '@/lib/format'

export { extractSeedTagLabels, formatModalityBadges, formatSeedDurationAndFrames }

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
  getDisplayNameFromRaw(seed.name)

/**
 * 判断种子对象是否为 scene 列表项
 * @param seed - 种子对象
 */
export const isSeedScene = (seed: Seed): seed is SeedScene =>
  seed.data_type === 'scene' && 'slice_count' in seed

/**
 * 判断种子对象是否为 control 列表项
 * @param seed - 种子对象
 */
export const isSeedControl = (seed: Seed): seed is SeedControl =>
  seed.data_type === 'control' && 'source_seed_name' in seed

/**
 * 判断种子对象是否为行详情接口返回（SeedDetail）
 * @param seed - 种子对象
 */
export const isSeedDetail = (seed: Seed): seed is SeedDetail => 'size_bytes' in seed

/**
 * 生成种子单选卡片的辅助元信息列表（适配 scene 列表项、control 列表项与详情回显）
 * @param seed - 种子对象
 * @returns 键值对形式的展示摘要
 */
export const getSeedMetaSummaries = (seed: Seed): string[] => {
  if (isSeedControl(seed)) {
    const sourceText =
      seed.source_seed_name?.trim() ||
      (seed.source_seed_id !== null ? `种子 ${seed.source_seed_id}` : EMPTY_TEXT)
    return [`来源 scene：${sourceText}`, `被引用：${formatNumber(seed.reference_count)} 次`]
  }

  if (isSeedScene(seed)) {
    const items: string[] = [
      `时长 / 帧数：${formatSeedDurationAndFrames(seed.duration_sec, seed.frames)}`,
    ]
    if (seed.project_name) items.push(`所属项目：${seed.project_name}`)
    items.push(`被引用：${formatNumber(seed.reference_count)} 次`)
    return items
  }

  if (isSeedDetail(seed)) {
    return [
      `时长 / 帧数：${formatSeedDurationAndFrames(seed.duration_sec, seed.frames)}`,
      `体积：${formatBytes(seed.size_bytes)}`,
    ]
  }

  return []
}
