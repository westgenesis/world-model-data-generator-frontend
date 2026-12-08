import type { Keyframe } from '../../core/openscenario/edit'

/** 轨迹段上的方向箭头 */
export interface TrajectoryArrow {
  x: number
  y: number
  /** 朝向（弧度） */
  angle: number
}

/** 段内绘制箭头的最小屏幕长度（像素） */
const MIN_SEG_PX = 24
/** 沿长轨迹段每隔多少屏幕像素放一个方向箭头 */
const ARROW_STEP_PX = 80
/** 视为有效位移的最小世界距离（米） */
const MIN_SEG_DIST = 1e-3

/**
 * 计算轨迹各段的方向箭头位置与角度。
 * - 稀疏关键帧（dense=false）：按单段屏幕长度分布，跳过过短段与原地停留段；
 * - 密集/仿真轨迹（dense=true）：按累计弧长每隔固定屏幕间距放置一个切线箭头，避免短采样段不显示箭头。
 * @param keyframes - 关键帧列表
 * @param px - 一个屏幕像素对应的世界长度（米）
 * @param dense - 是否按累计弧长采样（适用于行为仿真等密集轨迹）
 * @returns 箭头列表
 */
export const computeTrajectoryArrows = (
  keyframes: readonly Pick<Keyframe, 'x' | 'y'>[],
  px: number,
  dense = false,
): TrajectoryArrow[] => {
  if (keyframes.length < 2 || px <= 0) return []
  const arrows: TrajectoryArrow[] = []

  if (dense) {
    const stepWorld = ARROW_STEP_PX * px
    let nextAt = stepWorld * 0.5
    let acc = 0
    for (let i = 0; i < keyframes.length - 1; i++) {
      const a = keyframes[i]
      const b = keyframes[i + 1]
      const dx = b.x - a.x
      const dy = b.y - a.y
      const dist = Math.hypot(dx, dy)
      if (dist <= MIN_SEG_DIST) continue
      const angle = Math.atan2(dy, dx)
      while (acc + dist >= nextAt) {
        const r = (nextAt - acc) / dist
        arrows.push({ x: a.x + dx * r, y: a.y + dy * r, angle })
        nextAt += stepWorld
      }
      acc += dist
    }
    return arrows
  }

  for (let i = 0; i < keyframes.length - 1; i++) {
    const a = keyframes[i]
    const b = keyframes[i + 1]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const dist = Math.hypot(dx, dy)
    if (dist <= MIN_SEG_DIST) continue
    const screenLen = dist / px
    if (screenLen < MIN_SEG_PX) continue
    const count = Math.max(1, Math.floor(screenLen / ARROW_STEP_PX))
    const angle = Math.atan2(dy, dx)
    for (let j = 0; j < count; j++) {
      const r = (j + 1) / (count + 1)
      arrows.push({ x: a.x + dx * r, y: a.y + dy * r, angle })
    }
  }
  return arrows
}

/** 画布上相邻关键帧手柄的最小屏幕间距（像素），过密时自动抽稀 */
const MIN_HANDLE_GAP_PX = 18

/**
 * 按屏幕像素距离对画布关键帧手柄与标签抽稀，避免数百帧密集轨迹叠成一团并拖慢重绘。
 * 始终保留首帧、末帧和当前选中帧；放大后自然展开全部关键帧。
 * @param keyframes - 关键帧列表
 * @param px - 一个屏幕像素对应的世界长度（米）
 * @param selectedKey - 选中关键帧下标
 * @param minGapPx - 最小屏幕间距（像素）
 * @returns 需渲染的 `{ keyframe, index }` 列表
 */
export const thinCanvasKeyframes = (
  keyframes: readonly Required<Keyframe>[],
  px: number,
  selectedKey?: number,
  minGapPx = MIN_HANDLE_GAP_PX,
): { keyframe: Required<Keyframe>; index: number }[] => {
  const n = keyframes.length
  if (n === 0 || px <= 0) return []
  const minDistSq = (minGapPx * px) ** 2
  const result: { keyframe: Required<Keyframe>; index: number }[] = []
  let lastX = Infinity
  let lastY = Infinity
  for (let i = 0; i < n; i++) {
    const k = keyframes[i]
    const pinned = i === 0 || i === n - 1 || i === selectedKey
    const dx = k.x - lastX
    const dy = k.y - lastY
    if (pinned || dx * dx + dy * dy >= minDistSq) {
      result.push({ keyframe: k, index: i })
      lastX = k.x
      lastY = k.y
    }
  }
  return result
}
