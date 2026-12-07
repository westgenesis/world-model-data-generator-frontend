import type { Keyframe } from '../core/openscenario/edit'

/** 标尺候选步长（秒），从高倍放大到全景覆盖 */
const TICK_STEPS = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60] as const

/** 标尺刻度间最小像素间距 */
const MIN_TICK_GAP_PX = 56

/** 单个帧间隔在最大缩放时的目标像素宽度 */
const MAX_PX_PER_FRAME = 44

/** 最大每秒像素数下限（保证 10fps 下也能清晰展开单帧） */
const MIN_MAX_PX_PER_SEC = 440

/** 缩放倍率硬上限，避免极端时长导致超宽 DOM 布局异常 */
const MAX_ZOOM_CAP = 200

/**
 * 选择合适的标尺刻度间隔
 * @param pxPerSec - 每秒像素数
 * @returns 刻度间隔（秒）
 */
export const tickStep = (pxPerSec: number): number =>
  TICK_STEPS.find((s) => s * pxPerSec >= MIN_TICK_GAP_PX) ?? 60

/**
 * 格式化标尺刻度文本（消除浮点误差）
 * @param t - 时刻（秒）
 * @param step - 当前步长（秒）
 * @returns 显示文本
 */
export const formatTick = (t: number, step: number): string => {
  if (Math.abs(t) < 1e-9) return '0s'
  if (step < 0.1) return `${t.toFixed(2)}s`
  if (step < 1) return `${t.toFixed(1)}s`
  return `${Math.round(t)}s`
}

export interface TimelineMetrics {
  /** 1× 缩放时的每秒像素数（刚好铺满视口） */
  basePxPerSec: number
  /** 允许的最大缩放倍率 */
  maxZoom: number
  /** 夹紧后的当前缩放倍率 */
  zoom: number
  /** 当前每秒像素数 */
  pxPerSec: number
  /** 轨道总像素宽度 */
  trackWidth: number
}

/**
 * 计算时间轴缩放与轨道宽度参数
 * @param viewportWidth - 轨道可视区宽度（px）
 * @param span - 时间轴总时长（秒）
 * @param fps - 当前帧率
 * @param zoom - 请求缩放倍率（>= 1）
 * @returns 缩放与尺寸参数
 */
export const computeTimelineMetrics = (
  viewportWidth: number,
  span: number,
  fps: number,
  zoom: number,
): TimelineMetrics => {
  const safeSpan = Math.max(span, 1)
  const safeWidth = Math.max(viewportWidth, 0)
  const basePxPerSec = safeWidth > 0 ? safeWidth / safeSpan : 1
  const maxPxPerSec = Math.max(MIN_MAX_PX_PER_SEC, fps * MAX_PX_PER_FRAME)
  const maxZoom =
    safeWidth > 0 ? Math.min(MAX_ZOOM_CAP, Math.max(1, maxPxPerSec / basePxPerSec)) : 1
  const clampedZoom = Math.min(maxZoom, Math.max(1, zoom))
  const pxPerSec = basePxPerSec * clampedZoom
  const trackWidth = Math.max(safeWidth, Math.ceil(safeSpan * pxPerSec))
  return { basePxPerSec, maxZoom, zoom: clampedZoom, pxPerSec, trackWidth }
}

/**
 * 缩放时计算新的横向滚动位置，使锚点时刻在视口内保持同一屏幕位置
 * @param newPxPerSec - 缩放后的每秒像素数
 * @param anchorTime - 锚点时刻（秒）
 * @param anchorOffsetPx - 锚点距轨道视口左边缘的像素偏移
 * @param maxScroll - 最大横向滚动距离（px）
 * @returns 新的 scrollLeft
 */
export const computeAnchoredScroll = (
  newPxPerSec: number,
  anchorTime: number,
  anchorOffsetPx: number,
  maxScroll: number,
): number => {
  if (maxScroll <= 0) return 0
  const target = anchorTime * newPxPerSec - anchorOffsetPx
  return Math.min(maxScroll, Math.max(0, target))
}

/**
 * 仅生成当前横向可视区内的标尺刻度（含左右各 1 格缓冲）
 * @param scrollLeft - 横向滚动距离（px）
 * @param viewportWidth - 轨道可视区宽度（px）
 * @param span - 总时长（秒）
 * @param pxPerSec - 每秒像素数
 * @param step - 刻度步长（秒）
 * @returns 可见刻度时刻数组
 */
export const visibleTicks = (
  scrollLeft: number,
  viewportWidth: number,
  span: number,
  pxPerSec: number,
  step: number,
): number[] => {
  if (pxPerSec <= 0 || step <= 0) return [0]
  const startT = Math.max(0, scrollLeft / pxPerSec - step)
  const endT = Math.min(span, (scrollLeft + Math.max(viewportWidth, 0)) / pxPerSec + step)
  const firstIdx = Math.max(0, Math.floor(startT / step))
  const lastIdx = Math.min(Math.floor(span / step), Math.ceil(endT / step))
  const result: number[] = []
  for (let i = firstIdx; i <= lastIdx; i++) {
    // 用乘法后四舍五入规避 0.1 * 3 = 0.30000000000000004
    const t = Math.round(i * step * 1e6) / 1e6
    if (t <= span + 1e-6) result.push(t)
  }
  return result
}

/** 可见关键帧标记（密集区域会把相邻帧合并计数，放大后自动展开） */
export interface VisibleKeyframe {
  /** 在原始 keyframes 数组中的下标 */
  index: number
  /** 显示时刻（拖动中为临时时刻） */
  t: number
  /** 该标记代表的帧数（1 表示单帧，>1 表示附近有折叠的密集帧） */
  clusterCount: number
}

export interface CollectKeyframesOptions {
  pxPerSec: number
  viewStartT: number
  viewEndT: number
  /** 相邻非固定关键帧之间的最小像素间隔 */
  minGapPx: number
  /** 选中关键帧下标（若在可视区则强制保留） */
  selectedIndex?: number
  /** 正在拖动的关键帧临时位置 */
  dragOverride?: { index: number; t: number }
}

/** 二分查找首个 t >= target 的下标 */
const lowerBound = (keys: readonly Pick<Keyframe, 't'>[], target: number): number => {
  let lo = 0
  let hi = keys.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (keys[mid].t < target) lo = mid + 1
    else hi = mid
  }
  return lo
}

/** 二分查找首个 t > target 的下标 */
const upperBound = (keys: readonly Pick<Keyframe, 't'>[], target: number): number => {
  let lo = 0
  let hi = keys.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (keys[mid].t <= target) lo = mid + 1
    else hi = mid
  }
  return lo
}

/**
 * 裁剪并按屏幕像素密度抽稀可见关键帧，避免密集轨迹在低缩放下堆叠成色块并导致 DOM 暴涨。
 * 始终保留首帧、末帧、选中帧和拖动中的帧；放大到相邻帧间距 >= minGapPx 时全部展示。
 * @param keyframes - 按时刻升序排列的关键帧
 * @param opts - 可视区与抽稀参数
 * @returns 可见关键帧列表与是否存在密集折叠
 */
export const collectVisibleKeyframes = (
  keyframes: readonly Pick<Keyframe, 't'>[],
  opts: CollectKeyframesOptions,
): { items: VisibleKeyframe[]; hasDense: boolean } => {
  const n = keyframes.length
  if (n < 2 || opts.pxPerSec <= 0) return { items: [], hasDense: false }

  const { pxPerSec, viewStartT, viewEndT, minGapPx, selectedIndex, dragOverride } = opts
  const startIdx = Math.max(0, lowerBound(keyframes, viewStartT))
  const endIdx = Math.min(n, upperBound(keyframes, viewEndT))

  const items: VisibleKeyframe[] = []
  let hasDense = false
  let lastKeptX = -Infinity

  for (let i = startIdx; i < endIdx; i++) {
    if (dragOverride && dragOverride.index === i) continue
    const t = keyframes[i].t
    const x = t * pxPerSec
    const pinned = i === 0 || i === n - 1 || i === selectedIndex
    if (pinned || x - lastKeptX >= minGapPx) {
      items.push({ index: i, t, clusterCount: 1 })
      lastKeptX = x
    } else if (items.length > 0) {
      items[items.length - 1].clusterCount += 1
      hasDense = true
    }
  }

  if (dragOverride && dragOverride.index >= 0 && dragOverride.index < n) {
    items.push({ index: dragOverride.index, t: dragOverride.t, clusterCount: 1 })
  }

  return { items, hasDense }
}
