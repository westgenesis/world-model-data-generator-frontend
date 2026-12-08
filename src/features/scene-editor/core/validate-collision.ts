/**
 * 实体二维有向包围盒（OBB）碰撞检测：
 * 沿仿真时长按固定步长（0.2 s）检测车辆、行人与非贴地静态障碍物之间是否发生空间重叠，
 * 辅助场景设计人员在导出前及时发现碰撞与穿模风险。
 */
import type { EntityMotion } from './openscenario/motion'
import { poseAt } from './openscenario/motion'
import type { ResolvedPose } from './openscenario/resolve'
import type { OscEntity, Scenario } from './openscenario/types'
import type { Issue } from './validate'

/** 贴地类静态物体（可被车辆压过，不计入碰撞） */
const GROUND_MISC = new Set(['crosswalk', 'roadmark', 'patch', 'parkingspace', 'trafficisland'])

interface Obb {
  cx: number
  cy: number
  /** 局部 +x 轴单位向量 */
  ux: number
  uy: number
  /** 局部 +y 轴单位向量 */
  vx: number
  vy: number
  hl: number
  hw: number
  /** 外接圆半径（粗筛） */
  radius: number
}

const makeObb = (entity: OscEntity, x: number, y: number, hdg: number): Obb => {
  const cos = Math.cos(hdg)
  const sin = Math.sin(hdg)
  const hl = Math.max(0.05, entity.length / 2)
  const hw = Math.max(0.05, entity.width / 2)
  return {
    cx: x + entity.centerX * cos,
    cy: y + entity.centerX * sin,
    ux: cos,
    uy: sin,
    vx: -sin,
    vy: cos,
    hl,
    hw,
    radius: Math.hypot(hl, hw),
  }
}

/** 2D 分离轴定理（SAT）判断两个有向矩形是否重叠 */
export const obbOverlap = (a: Obb, b: Obb): boolean => {
  const dx = b.cx - a.cx
  const dy = b.cy - a.cy
  const rSum = a.radius + b.radius
  if (dx * dx + dy * dy >= rSum * rSum) return false

  const axes: [number, number][] = [
    [a.ux, a.uy],
    [a.vx, a.vy],
    [b.ux, b.uy],
    [b.vx, b.vy],
  ]
  for (const [ax, ay] of axes) {
    const dist = Math.abs(dx * ax + dy * ay)
    const projA = a.hl * Math.abs(a.ux * ax + a.uy * ay) + a.hw * Math.abs(a.vx * ax + a.vy * ay)
    const projB = b.hl * Math.abs(b.ux * ax + b.uy * ay) + b.hw * Math.abs(b.vx * ax + b.vy * ay)
    if (dist >= projA + projB - 1e-4) return false
  }
  return true
}

const isCollidable = (e: OscEntity) =>
  e.kind !== 'misc' || !GROUND_MISC.has(e.category.toLowerCase())

/**
 * 检测场景中实体间的首次碰撞重叠时刻
 * @param scenario - 场景
 * @param poses - 初始位姿
 * @param motions - 实体运动轨迹（含显式关键帧与行为预仿真）
 * @returns 碰撞告警列表
 */
export const validateCollisions = (
  scenario: Scenario,
  poses: ReadonlyMap<string, ResolvedPose> | undefined,
  motions: ReadonlyMap<string, EntityMotion> | undefined,
): Issue[] => {
  if (!poses || !motions) return []
  const candidates = scenario.entities.filter(isCollidable)
  if (candidates.length < 2) return []

  let maxT = 0
  for (const e of candidates) {
    const last = motions.get(e.name)?.keyframes.at(-1)?.t ?? 0
    if (last > maxT) maxT = last
  }

  const dt = 0.2
  const steps = Math.min(600, Math.ceil(maxT / dt))
  const reported = new Set<string>()
  const issues: Issue[] = []

  for (let step = 0; step <= steps; step++) {
    const t = Number((step * dt).toFixed(2))
    const boxes: { entity: OscEntity; obb: Obb }[] = []
    for (const e of candidates) {
      const m = motions.get(e.name)
      const p =
        m && m.keyframes.length >= 2 ? poseAt(m.keyframes, t, !!m.simulated) : poses.get(e.name)
      if (!p) continue
      boxes.push({ entity: e, obb: makeObb(e, p.x, p.y, p.hdg) })
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]
        const b = boxes[j]
        const pairKey = `${a.entity.name}\0${b.entity.name}`
        if (reported.has(pairKey)) continue
        if (obbOverlap(a.obb, b.obb)) {
          reported.add(pairKey)
          issues.push({
            level: 'warning',
            message: `「${a.entity.name}」与「${b.entity.name}」在 t = ${t.toFixed(1)} s 发生碰撞重叠`,
            entity: a.entity.name,
            time: t,
          })
        }
      }
    }
  }
  return issues
}
