/**
 * OpenSCENARIO 非折线轨迹形状求值器：
 * - Clothoid（回旋曲线 / 缓和曲线）：按 OpenSCENARIO 1.x 规范由起点位姿、初曲率、曲率变化率与弧长数值积分采样；
 * - Nurbs（非均匀有理 B 样条）：按 Cox-de Boor 递归求值控制点与节点向量，支持带权有理样条与时间插值。
 */
import { evalGeometry } from '../opendrive/geometry'
import type { Keyframe } from './edit-base'

/** Clothoid 形状描述（已解析参数） */
export interface ClothoidShape {
  curvature: number
  curvatureDot: number
  length: number
  startTime?: number
  stopTime?: number
  position: { x: number; y: number; hdg: number }
}

/** NURBS 控制点（已解析为世界坐标） */
export interface NurbsControlPoint {
  x: number
  y: number
  weight: number
  time?: number
}

/**
 * 将 OpenSCENARIO Clothoid 形状离散采样为世界坐标关键帧序列
 * @param shape - Clothoid 参数与起点位姿
 * @param defaultSpeed - 未指定 startTime/stopTime 时的默认速度（m/s）
 * @returns 带时刻与切线朝向的关键帧序列
 */
export const sampleClothoid = (shape: ClothoidShape, defaultSpeed = 5): Keyframe[] => {
  const len = Math.max(0, shape.length)
  if (len <= 1e-6) {
    return [
      {
        t: shape.startTime ?? 0,
        x: shape.position.x,
        y: shape.position.y,
        h: shape.position.hdg,
      },
    ]
  }
  const steps = Math.min(200, Math.max(8, Math.ceil(len / 0.5)))
  const t0 = shape.startTime ?? 0
  const hasStop = shape.stopTime !== undefined && shape.stopTime > t0
  const dtTotal = hasStop ? (shape.stopTime as number) - t0 : len / Math.max(defaultSpeed, 0.5)
  const curvEnd = shape.curvature + shape.curvatureDot * len
  const geom = {
    kind: 'spiral' as const,
    s: 0,
    x: shape.position.x,
    y: shape.position.y,
    hdg: shape.position.hdg,
    length: len,
    curvStart: shape.curvature,
    curvEnd,
  }
  const out: Keyframe[] = []
  for (let i = 0; i <= steps; i++) {
    const r = i / steps
    const p = evalGeometry(geom, len * r)
    out.push({ t: t0 + dtTotal * r, x: p.x, y: p.y, h: p.hdg })
  }
  return out
}

/** Cox-de Boor 计算 B 样条基函数 N_{i,p}(u) */
const bsplineBasis = (i: number, p: number, u: number, knots: readonly number[]): number => {
  if (p === 0) {
    const k0 = knots[i]
    const k1 = knots[i + 1]
    const atEnd = u === knots[knots.length - 1] && u === k1 && k0 < k1
    return (u >= k0 && u < k1) || atEnd ? 1 : 0
  }
  const d1 = knots[i + p] - knots[i]
  const d2 = knots[i + p + 1] - knots[i + 1]
  const left = d1 > 1e-12 ? ((u - knots[i]) / d1) * bsplineBasis(i, p - 1, u, knots) : 0
  const right =
    d2 > 1e-12 ? ((knots[i + p + 1] - u) / d2) * bsplineBasis(i + 1, p - 1, u, knots) : 0
  return left + right
}

/**
 * 将 OpenSCENARIO NURBS 轨迹采样为世界坐标关键帧序列
 * @param order - 样条阶数（阶数 = 次数 + 1，通常为 2..4）
 * @param controlPoints - 已解析到世界坐标的控制点列表
 * @param knots - 节点向量（长度应为 controlPoints.length + order；缺失或不足时自动生成均匀钳制节点）
 * @param defaultSpeed - 控制点无时间时的默认速度（m/s）
 * @returns 采样关键帧序列
 */
export const sampleNurbs = (
  order: number,
  controlPoints: readonly NurbsControlPoint[],
  knots: readonly number[],
  defaultSpeed = 5,
): Keyframe[] => {
  const n = controlPoints.length
  if (n === 0) return []
  if (n === 1) {
    return [{ t: controlPoints[0].time ?? 0, x: controlPoints[0].x, y: controlPoints[0].y }]
  }
  const k = Math.min(Math.max(2, Math.round(order)), n)
  const degree = k - 1

  // 若节点数不符合 OpenSCENARIO 规范（n + order），回退到标准均匀钳制节点向量
  let kv = knots
  if (kv.length !== n + k) {
    const interior = n - k
    kv = [
      ...Array.from({ length: k }, () => 0),
      ...Array.from({ length: interior }, (_, i) => (i + 1) / (interior + 1)),
      ...Array.from({ length: k }, () => 1),
    ]
  }

  const uMin = kv[degree]
  const uMax = kv[n]
  if (uMax <= uMin + 1e-12) {
    return controlPoints.map((cp, i) => ({ t: cp.time ?? i, x: cp.x, y: cp.y }))
  }

  const samples = Math.min(120, Math.max(16, (n - 1) * 10))
  const timed = controlPoints.filter((cp) => cp.time !== undefined)
  const hasTiming = timed.length >= 2
  const pts: { x: number; y: number; t?: number }[] = []

  for (let s = 0; s <= samples; s++) {
    const r = s / samples
    const u = uMin + (uMax - uMin) * r
    let wx = 0
    let wy = 0
    let wt = 0
    let wSum = 0
    for (let i = 0; i < n; i++) {
      const b = bsplineBasis(i, degree, u, kv)
      if (b <= 0) continue
      const w = b * Math.max(controlPoints[i].weight, 1e-6)
      wx += w * controlPoints[i].x
      wy += w * controlPoints[i].y
      if (hasTiming) wt += w * (controlPoints[i].time ?? 0)
      wSum += w
    }
    if (wSum > 1e-12) {
      pts.push({ x: wx / wSum, y: wy / wSum, t: hasTiming ? wt / wSum : undefined })
    }
  }

  // 若控制点未提供时间，则按弧长 / 默认速度推算单调时间
  const out: Keyframe[] = []
  let accT = controlPoints[0].time ?? 0
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]
    if (i > 0 && p.t === undefined) {
      const prev = pts[i - 1]
      accT += Math.hypot(p.x - prev.x, p.y - prev.y) / Math.max(defaultSpeed, 0.5)
    }
    const t = p.t ?? accT
    if (out.length === 0 || t > out[out.length - 1].t + 1e-6) {
      out.push({ t, x: p.x, y: p.y })
    }
  }
  return out
}
