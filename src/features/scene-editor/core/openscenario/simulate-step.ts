/**
 * OpenSCENARIO 预仿真单步推进与动作派发（拆自 simulate.ts 以保持单文件职责清晰）。
 */
import type { Pose } from '../opendrive/geometry'
import type { RoadTravelState, RouteTarget } from '../opendrive/navigate'
import { advanceOnRoad, laneCenterTAt, travelStateToPose } from '../opendrive/navigate'
import type { RoadNetwork } from '../opendrive/types'
import type { Keyframe } from './edit-base'
import type { ResolvedPose } from './resolve'
import { resolvePosition } from './resolve'
import { evalExplicitPose, evalShape, evalShapeDeriv } from './simulate-triggers'
import type { OscDynamics, OscStoryAction } from './types'

/** 仿真过程中某实体触发的事件记录（供时间轴与属性面板展示） */
export interface SimulatedEventMark {
  t: number
  name: string
}

export interface ActiveSpeed {
  startTime: number
  duration: number
  startSpeed: number
  targetSpeed: number
  shape: OscDynamics['shape']
}

export interface ActiveLaneChange {
  startTime: number
  duration: number
  fromLaneId: number
  toLaneId: number
  fromOffset: number
  toOffset: number
  shape: OscDynamics['shape']
}

export interface EntityRuntime {
  name: string
  x: number
  y: number
  hdg: number
  speed: number
  traveled: number
  standStillTime: number
  road?: RoadTravelState
  route?: RouteTarget[]
  routeIndex: number
  activeSpeed?: ActiveSpeed
  activeLaneChange?: ActiveLaneChange
  /** 若实体已有显式轨迹关键帧，按关键帧驱动（仍参与条件检测） */
  explicitKeys?: Required<Keyframe>[]
  samples: Required<Keyframe>[]
  events: SimulatedEventMark[]
  moved: boolean
}

const shiftLane = (laneId: number, dLane: number) => {
  const next = laneId + dLane
  if (laneId < 0 && next >= 0) return next + 1
  if (laneId > 0 && next <= 0) return next - 1
  return next
}

/**
 * 将单个 Storyboard 动作应用到目标实体运行时状态
 * @param ent - 实体运行时状态
 * @param action - 动作定义
 * @param t - 当前仿真时刻（秒）
 * @param network - 路网
 * @param entities - 全部实体运行时表
 * @param poseSnapshot - 当前步位姿快照
 */
export const applyAction = (
  ent: EntityRuntime,
  action: OscStoryAction,
  t: number,
  network: RoadNetwork | undefined,
  entities: ReadonlyMap<string, EntityRuntime>,
  poseSnapshot: ReadonlyMap<string, ResolvedPose>,
) => {
  switch (action.kind) {
    case 'speed': {
      let targetSpeed: number
      if (action.target.kind === 'absolute') {
        targetSpeed = Math.max(0, action.target.value)
      } else {
        const refSpeed = entities.get(action.target.entityRef)?.speed ?? 0
        targetSpeed = Math.max(
          0,
          action.target.valueType === 'factor'
            ? refSpeed * action.target.value
            : refSpeed + action.target.value,
        )
      }
      const dyn = action.dynamics
      let duration = 0
      if (dyn.shape !== 'step') {
        if (dyn.dimension === 'time') duration = Math.max(0, dyn.value)
        else if (dyn.dimension === 'rate') {
          duration = Math.abs(targetSpeed - ent.speed) / Math.max(Math.abs(dyn.value), 1e-3)
        } else {
          duration = (2 * Math.max(0, dyn.value)) / Math.max(ent.speed + targetSpeed, 0.2)
        }
      }
      if (duration <= 1e-6 || dyn.shape === 'step') {
        ent.speed = targetSpeed
        ent.activeSpeed = undefined
      } else {
        ent.activeSpeed = {
          startTime: t,
          duration,
          startSpeed: ent.speed,
          targetSpeed,
          shape: dyn.shape,
        }
      }
      break
    }
    case 'laneChange': {
      if (!ent.road || !network) break
      const toLaneId =
        action.target.kind === 'absolute'
          ? action.target.laneId
          : shiftLane(
              entities.get(action.target.entityRef)?.road?.laneId ?? ent.road.laneId,
              action.target.dLane,
            )
      const road = network.roads.find((r) => r.id === ent.road?.roadId)
      const fromT = road ? (laneCenterTAt(road, ent.road.laneId, ent.road.s) ?? 0) : 0
      const toT = road ? (laneCenterTAt(road, toLaneId, ent.road.s) ?? fromT) : fromT
      const dyn = action.dynamics
      let duration = 0
      if (dyn.shape !== 'step') {
        if (dyn.dimension === 'time') duration = Math.max(0, dyn.value)
        else if (dyn.dimension === 'rate') {
          duration = Math.abs(toT - fromT) / Math.max(Math.abs(dyn.value), 1e-3)
        } else {
          duration = Math.max(0, dyn.value) / Math.max(ent.speed, 0.5)
        }
      }
      if (duration <= 1e-6 || dyn.shape === 'step') {
        ent.road = { ...ent.road, laneId: toLaneId, offset: action.targetOffset }
        ent.activeLaneChange = undefined
      } else {
        ent.activeLaneChange = {
          startTime: t,
          duration,
          fromLaneId: ent.road.laneId,
          toLaneId,
          fromOffset: ent.road.offset,
          toOffset: action.targetOffset,
          shape: dyn.shape,
        }
      }
      break
    }
    case 'laneOffset': {
      if (!ent.road) break
      const targetOffset =
        action.target.kind === 'absolute'
          ? action.target.value
          : (entities.get(action.target.entityRef)?.road?.offset ?? 0) + action.target.value
      const delta = Math.abs(targetOffset - ent.road.offset)
      let duration = 0
      if (action.shape !== 'step' && delta > 1e-4) {
        const acc = Math.max(action.maxLateralAcc ?? 1.5, 0.1)
        duration = Math.sqrt((2 * delta) / acc)
      }
      if (duration <= 1e-6 || action.shape === 'step') {
        ent.road = { ...ent.road, offset: targetOffset }
        ent.activeLaneChange = undefined
      } else {
        ent.activeLaneChange = {
          startTime: t,
          duration,
          fromLaneId: ent.road.laneId,
          toLaneId: ent.road.laneId,
          fromOffset: ent.road.offset,
          toOffset: targetOffset,
          shape: action.shape,
        }
      }
      break
    }
    case 'assignRoute': {
      const targets: RouteTarget[] = []
      for (const wp of action.waypoints) {
        if (wp.kind === 'lane') {
          targets.push({ roadId: wp.roadId, laneId: wp.laneId, s: wp.s })
        } else if (wp.kind === 'road') {
          targets.push({ roadId: wp.roadId, s: wp.s })
        }
      }
      if (targets.length) {
        ent.route = targets
        ent.routeIndex = 0
      }
      break
    }
    case 'teleport': {
      const p = resolvePosition(action.position, network, poseSnapshot)
      if (!p) break
      ent.x = p.x
      ent.y = p.y
      ent.hdg = p.hdg
      if (p.road && network) {
        const road = network.roads.find((r) => r.id === p.road?.roadId)
        const centerT = road ? (laneCenterTAt(road, p.road.laneId, p.road.s) ?? p.road.t) : p.road.t
        ent.road = {
          roadId: p.road.roadId,
          laneId: p.road.laneId,
          s: p.road.s,
          offset: p.road.t - centerT,
        }
      } else {
        ent.road = undefined
      }
      break
    }
  }
}

/**
 * 单步推进单个仿真实体（更新速度、车道巡航/变道/偏移与静止计时）
 * @param ent - 实体运行时状态
 * @param t - 当前时刻（秒）
 * @param dt - 步长（秒）
 * @param network - 路网
 */
export const stepEntity = (
  ent: EntityRuntime,
  t: number,
  dt: number,
  network: RoadNetwork | undefined,
) => {
  if (ent.explicitKeys) {
    const p: Pose | undefined = evalExplicitPose(ent.explicitKeys, t)
    if (p) {
      const stepDist = Math.hypot(p.x - ent.x, p.y - ent.y)
      ent.traveled += stepDist
      ent.speed = dt > 1e-6 ? stepDist / dt : 0
      ent.standStillTime = ent.speed < 0.05 ? ent.standStillTime + dt : 0
      ent.x = p.x
      ent.y = p.y
      ent.hdg = p.hdg
    }
    return
  }

  // 1. 更新速度曲线（取步内平均速度积分位移，保证匀变速距离精确）
  const prevSpeed = ent.speed
  if (ent.activeSpeed) {
    const as = ent.activeSpeed
    const u = as.duration > 0 ? (t - as.startTime) / as.duration : 1
    ent.speed = as.startSpeed + (as.targetSpeed - as.startSpeed) * evalShape(as.shape, u)
    if (u >= 1) {
      ent.speed = as.targetSpeed
      ent.activeSpeed = undefined
    }
  }
  const avgSpeed = (prevSpeed + ent.speed) / 2
  const dist = Math.max(0, avgSpeed * dt)
  ent.standStillTime = ent.speed < 0.05 && !ent.activeLaneChange ? ent.standStillTime + dt : 0

  // 2. 更新位置：路网车道推进 或 平面直线推进
  if (ent.road && network) {
    const adv = advanceOnRoad(network, ent.road, dist, ent.route, ent.routeIndex)
    ent.road = adv.state
    ent.routeIndex = adv.routeIndex
    ent.traveled += adv.moved
    if (adv.moved > 1e-4) ent.moved = true

    let lateralVelT = 0
    if (ent.activeLaneChange) {
      const lc = ent.activeLaneChange
      const u = lc.duration > 0 ? (t - lc.startTime) / lc.duration : 1
      const road = network.roads.find((r) => r.id === ent.road?.roadId)
      const fromCenter = road ? laneCenterTAt(road, lc.fromLaneId, ent.road.s) : undefined
      const toCenter = road ? laneCenterTAt(road, lc.toLaneId, ent.road.s) : undefined
      if (fromCenter !== undefined && toCenter !== undefined) {
        const startT = fromCenter + lc.fromOffset
        const endT = toCenter + lc.toOffset
        const curT = startT + (endT - startT) * evalShape(lc.shape, u)
        ent.road = { ...ent.road, laneId: lc.fromLaneId, offset: curT - fromCenter }
        lateralVelT =
          lc.duration > 0 ? ((endT - startT) * evalShapeDeriv(lc.shape, u)) / lc.duration : 0
        ent.moved = true
      }
      if (u >= 1) {
        ent.road = { ...ent.road, laneId: lc.toLaneId, offset: lc.toOffset }
        ent.activeLaneChange = undefined
        lateralVelT = 0
      }
    }

    const pose = travelStateToPose(network, ent.road, lateralVelT, ent.speed)
    if (pose) {
      ent.x = pose.x
      ent.y = pose.y
      ent.hdg = pose.hdg
    }
  } else if (dist > 1e-6) {
    ent.x += dist * Math.cos(ent.hdg)
    ent.y += dist * Math.sin(ent.hdg)
    ent.traveled += dist
    ent.moved = true
  }
}
