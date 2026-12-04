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
 * 过短的段与原地停留段不生成箭头，长段按固定屏幕间距均匀分布。
 * @param keyframes - 关键帧列表
 * @param px - 一个屏幕像素对应的世界长度（米）
 * @returns 箭头列表
 */
export const computeTrajectoryArrows = (
  keyframes: readonly Pick<Keyframe, 'x' | 'y'>[],
  px: number,
): TrajectoryArrow[] => {
  if (keyframes.length < 2 || px <= 0) return []
  const arrows: TrajectoryArrow[] = []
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
