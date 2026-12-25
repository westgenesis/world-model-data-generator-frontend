import type { Pose } from '../opendrive/geometry'
import type { RoadNetwork } from '../opendrive/types'
import type { Keyframe } from './edit'
import { withHeadings } from './edit'
import type { ResolvedPose } from './resolve'
import { resolvePosition } from './resolve'
import type { SimulatedEventMark } from './simulate'
import { simulateScenario } from './simulate'
import { sampleClothoid, sampleNurbs } from './trajectory-shapes'
import type { OscPosition, Scenario } from './types'

/** 实体运动：关键帧及其来源 */
export interface EntityMotion {
  /** 来源轨迹在文档中的序号；编辑器尚未创建轨迹时为 undefined */
  trajectoryIndex?: number
  /** 轨迹是否由编辑器管理 */
  managed: boolean
  /** 是否来自 Storyboard 行为预仿真（非显式 Polyline 关键帧） */
  simulated?: boolean
  /** 行为预仿真期间该实体触发的事件时刻 */
  simEvents?: SimulatedEventMark[]
  /** 按时刻排序、带朝向的关键帧（世界坐标） */
  keyframes: Required<Keyframe>[]
  /** 提示：导入轨迹的时间语义与编辑器不完全一致时说明原因 */
  notice?: string
}

/** 位置是否显式指定了朝向（WorldPosition 带 h，或其他位置带 Orientation） */
const hasExplicitHeading = (pos: OscPosition): boolean =>
  pos.kind === 'world' ? pos.h !== undefined : pos.kind !== 'unsupported' && !!pos.orientation

/**
 * 为每个实体提取关键帧。
 * 优先使用编辑器管理的轨迹，其次使用只属于该实体的导入折线轨迹；都没有时只有初始位置一帧。
 * @param scenario - 场景
 * @param network - 路网（用于解析车道坐标顶点）
 * @param initPoses - 已解析的初始位姿
 * @returns 实体名 → 运动
 */
export const buildMotions = (
  scenario: Scenario,
  network: RoadNetwork | undefined,
  initPoses: ReadonlyMap<string, ResolvedPose>,
  simDuration?: number,
): Map<string, EntityMotion> => {
  const result = new Map<string, EntityMotion>()
  const explicitKeys = new Map<string, Required<Keyframe>[]>()

  for (const entity of scenario.entities) {
    const own = scenario.trajectories.filter(
      (t) => t.actors.length === 1 && t.actors[0] === entity.name,
    )
    const traj = own.find((t) => t.managed) ?? own[0]
    const init = initPoses.get(entity.name)

    if (!traj) {
      result.set(entity.name, {
        managed: false,
        keyframes: init ? [{ t: 0, x: init.x, y: init.y, h: init.hdg }] : [],
      })
      continue
    }

    const notices: string[] = []
    if (!traj.startsAtZero) notices.push('该轨迹由条件触发，回放时按仿真开始计时')
    if (!traj.absoluteTiming && !traj.managed)
      notices.push('顶点时刻为相对时间，回放时按绝对时间处理')

    const applyTiming = (rawT: number) => rawT * traj.timingScale + traj.timingOffset
    let points: Keyframe[] = []

    if (traj.shapeKind === 'clothoid' && traj.clothoid) {
      const p = resolvePosition(traj.clothoid.position, network, initPoses)
      if (p) {
        const sampled = sampleClothoid({
          curvature: traj.clothoid.curvature,
          curvatureDot: traj.clothoid.curvatureDot,
          length: traj.clothoid.length,
          startTime:
            traj.clothoid.startTime !== undefined
              ? applyTiming(traj.clothoid.startTime)
              : undefined,
          stopTime:
            traj.clothoid.stopTime !== undefined ? applyTiming(traj.clothoid.stopTime) : undefined,
          position: p,
        })
        points = sampled
      } else {
        notices.push('Clothoid 轨迹起点位置无法解析')
      }
    } else if (traj.shapeKind === 'nurbs' && traj.nurbs) {
      const cps = traj.nurbs.controlPoints
        .map((cp) => {
          const p = resolvePosition(cp.position, network, initPoses)
          if (!p) return undefined
          return {
            x: p.x,
            y: p.y,
            weight: cp.weight,
            time: cp.time !== undefined ? applyTiming(cp.time) : undefined,
          }
        })
        .filter((x): x is NonNullable<typeof x> => !!x)
      if (cps.length < traj.nurbs.controlPoints.length) {
        notices.push('部分 NURBS 控制点位置无法解析，已跳过')
      }
      points = sampleNurbs(traj.nurbs.order, cps, traj.nurbs.knots)
    } else {
      const untimed = traj.vertices.some((v) => v.time === undefined)
      if (untimed) notices.push('部分顶点没有时刻，已按 5 m/s 估算')

      let lastT = traj.timingOffset
      let prev: Pose | undefined
      for (const v of traj.vertices) {
        const p = resolvePosition(v.position, network, initPoses)
        if (!p) continue
        const dist = prev ? Math.hypot(p.x - prev.x, p.y - prev.y) : 0
        const t =
          v.time !== undefined ? applyTiming(v.time) : prev ? lastT + dist / 5 : traj.timingOffset
        points.push({ t, x: p.x, y: p.y, h: hasExplicitHeading(v.position) ? p.hdg : undefined })
        prev = p
        lastT = t
      }
      if (points.length < traj.vertices.length) notices.push('部分顶点的位置无法解析，已跳过')
    }

    // 若 Trajectory/@closed="true" 且首尾未闭合，自动补尾回首
    if (traj.closed && points.length >= 2) {
      const firstPt = points[0]
      const lastPt = points[points.length - 1]
      const closeDist = Math.hypot(firstPt.x - lastPt.x, firstPt.y - lastPt.y)
      if (closeDist > 0.1) {
        const prevPt = points[points.length - 2]
        const segDt = Math.max(0.05, lastPt.t - prevPt.t)
        const segDist = Math.hypot(lastPt.x - prevPt.x, lastPt.y - prevPt.y)
        const speed = segDist > 0.05 ? segDist / segDt : 5
        points.push({ t: lastPt.t + closeDist / Math.max(speed, 0.5), x: firstPt.x, y: firstPt.y })
      }
    }

    const keyframes = withHeadings(
      points.sort((a, b) => a.t - b.t),
      init?.hdg ?? 0,
    )
    explicitKeys.set(entity.name, keyframes)
    result.set(entity.name, {
      trajectoryIndex: traj.shapeKind === 'polyline' ? traj.index : undefined,
      managed: traj.managed,
      keyframes,
      notice: notices.join('；') || undefined,
    })
  }

  // 对无显式折线轨迹但有初始速度或 Storyboard 动作的实体执行确定性行为预仿真
  const duration = simDuration ?? scenario.stopTime ?? 20
  const simulated = simulateScenario(scenario, network, initPoses, explicitKeys, duration)
  for (const [name, track] of simulated) {
    result.set(name, {
      managed: false,
      simulated: true,
      simEvents: track.events,
      keyframes: track.keyframes,
    })
  }

  return result
}

/** 按最短角路径在两个航向角之间线性插值 */
const lerpAngle = (a: number, b: number, r: number): number => {
  let d = ((((b - a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI
  if (d < -Math.PI) d += 2 * Math.PI
  return a + d * r
}

/**
 * 按时刻对关键帧线性插值（OpenSCENARIO Polyline 语义）。首帧之前、末帧之后保持不动；
 * 行为仿真轨迹启用 smoothHeading 时按最短角路径平滑插值朝向，保证弯道与变道 60fps 顺滑转向。
 * @param keyframes - 已排序、带朝向的关键帧
 * @param t - 时刻（秒）
 * @param smoothHeading - 是否平滑插值朝向（显式折线保持段起始朝向与 esmini 一致）
 * @returns 位姿；没有关键帧时返回 undefined
 */
export const poseAt = (
  keyframes: Required<Keyframe>[],
  t: number,
  smoothHeading = false,
): Pose | undefined => {
  if (!keyframes.length) return undefined
  const first = keyframes[0]
  const last = keyframes[keyframes.length - 1]
  if (t <= first.t) return { x: first.x, y: first.y, hdg: first.h }
  if (t >= last.t) return { x: last.x, y: last.y, hdg: last.h }
  let lo = 0
  let hi = keyframes.length - 2
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (keyframes[mid].t <= t) lo = mid
    else hi = mid - 1
  }
  const a = keyframes[lo]
  const b = keyframes[lo + 1]
  const r = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1
  return {
    x: a.x + (b.x - a.x) * r,
    y: a.y + (b.y - a.y) * r,
    hdg: smoothHeading ? lerpAngle(a.h, b.h, r) : a.h,
  }
}

/** 段速度 */
export interface SegmentSpeed {
  /** 平均速度（m/s）；时长为 0 时为 Infinity */
  speed: number
  /** 与上一段相比变化超过 15% */
  jump: boolean
}

/**
 * 计算各段平均速度，并标记速度突变
 * @param keyframes - 已排序的关键帧
 * @returns 第 i 项对应第 i → i+1 段
 */
export const segmentSpeeds = (keyframes: Keyframe[]): SegmentSpeed[] => {
  const result: SegmentSpeed[] = []
  for (let i = 0; i < keyframes.length - 1; i++) {
    const a = keyframes[i]
    const b = keyframes[i + 1]
    const dt = b.t - a.t
    const speed = dt > 0 ? Math.hypot(b.x - a.x, b.y - a.y) / dt : Infinity
    const prev = result[i - 1]?.speed
    const jump =
      prev !== undefined &&
      Number.isFinite(prev) &&
      Number.isFinite(speed) &&
      Math.abs(speed - prev) > Math.max(prev, speed, 0.5) * 0.15
    result.push({ speed, jump })
  }
  return result
}

/**
 * 把时刻吸附到帧
 * @param t - 时刻（秒）
 * @param fps - 帧率
 * @returns 吸附后的时刻
 */
export const snapToFrame = (t: number, fps: number) => Math.max(0, Math.round(t * fps) / fps)

/**
 * 将弧度朝向归一化到 (-180, 180] 的角度，避免出现 -0
 * @param rad - 朝向（弧度）
 * @returns 朝向（度）
 */
export const headingToDeg = (rad: number): number => {
  let deg = ((rad * 180) / Math.PI) % 360
  if (deg > 180) deg -= 360
  if (deg <= -180) deg += 360
  return Math.abs(deg) < 1e-9 ? 0 : deg
}
