/**
 * OpenSCENARIO 轻量级确定性预仿真器（方案 A）：
 * 针对无显式 FollowTrajectoryAction 的行为驱动实体，按固定时间步（dt = 0.05 s）推进：
 * - 沿 OpenDRIVE 车道巡航与路口连接道衔接（支持 AssignRouteAction 选路与默认直行）
 * - SpeedAction（step / linear / sinusoidal / cubic，支持 time / rate / distance）
 * - LaneChangeAction（绝对 / 相对目标车道，平滑横向变道与航向偏角）
 * - 触发器：SimulationTimeCondition、TrafficSignalCondition、ReachPositionCondition、
 *   TraveledDistanceCondition、SpeedCondition，支持 AND/OR、delay 与 rising/falling/none 边沿。
 */
import type { Pose } from '../opendrive/geometry'
import type { RoadTravelState, RouteTarget } from '../opendrive/navigate'
import { advanceOnRoad, laneCenterTAt, travelStateToPose } from '../opendrive/navigate'
import type { RoadNetwork } from '../opendrive/types'
import type { Keyframe } from './edit-base'
import type { ResolvedPose } from './resolve'
import { resolvePosition } from './resolve'
import type { ConditionTracker } from './simulate-triggers'
import {
  evalExplicitPose,
  evalShape,
  evalShapeDeriv,
  evalTrigger,
  makeTrackers,
} from './simulate-triggers'
import type { OscDynamics, OscEvent, OscManeuverGroup, OscStoryAction, Scenario } from './types'

/** 仿真过程中某实体触发的事件记录（供时间轴与属性面板展示） */
export interface SimulatedEventMark {
  t: number
  name: string
}

/** 单个实体的仿真结果 */
export interface SimulatedEntityTrack {
  keyframes: Required<Keyframe>[]
  events: SimulatedEventMark[]
}

interface ActiveSpeed {
  startTime: number
  duration: number
  startSpeed: number
  targetSpeed: number
  shape: OscDynamics['shape']
}

interface ActiveLaneChange {
  startTime: number
  duration: number
  fromLaneId: number
  toLaneId: number
  fromOffset: number
  toOffset: number
  shape: OscDynamics['shape']
}

interface EntityRuntime {
  name: string
  x: number
  y: number
  hdg: number
  speed: number
  traveled: number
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

interface EventRuntime {
  event: OscEvent
  fired: boolean
  trackers: ConditionTracker[][]
}

interface GroupRuntime {
  group: OscManeuverGroup
  actStarted: boolean
  actTrackers: ConditionTracker[][]
  events: EventRuntime[]
}

const DT = 0.05
const SAMPLE_INTERVAL = 0.1

const shiftLane = (laneId: number, dLane: number) => {
  const next = laneId + dLane
  if (laneId < 0 && next >= 0) return next + 1
  if (laneId > 0 && next <= 0) return next - 1
  return next
}

/** 将 StoryAction 应用到单个实体 */
const applyAction = (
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

/** 构造用于条件求值的位姿快照 */
const snapshotPoses = (entities: ReadonlyMap<string, EntityRuntime>): Map<string, ResolvedPose> => {
  const map = new Map<string, ResolvedPose>()
  for (const [name, e] of entities) {
    map.set(name, { x: e.x, y: e.y, hdg: e.hdg })
  }
  return map
}

/** 单步推进单个仿真实体 */
const stepEntity = (
  ent: EntityRuntime,
  t: number,
  dt: number,
  network: RoadNetwork | undefined,
) => {
  if (ent.explicitKeys) {
    const p: Pose | undefined = evalExplicitPose(ent.explicitKeys, t)
    if (p) {
      ent.traveled += Math.hypot(p.x - ent.x, p.y - ent.y)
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

/**
 * 对场景执行确定性离散预仿真，返回无显式轨迹但存在运动行为的实体轨迹与事件标记
 * @param scenario - 解析后的场景
 * @param network - OpenDRIVE 路网
 * @param initPoses - 实体初始位姿
 * @param explicitKeys - 已有显式折线轨迹的实体关键帧
 * @param duration - 仿真时长（秒）
 * @returns 实体名 → 仿真轨迹与事件
 */
export const simulateScenario = (
  scenario: Scenario,
  network: RoadNetwork | undefined,
  initPoses: ReadonlyMap<string, ResolvedPose>,
  explicitKeys: ReadonlyMap<string, Required<Keyframe>[]>,
  duration: number,
): Map<string, SimulatedEntityTrack> => {
  const result = new Map<string, SimulatedEntityTrack>()
  if (duration <= 0) return result

  // 快速跳过：没有任何初速度且没有任何行为动作组时无需仿真
  const hasAnyBehavior =
    scenario.maneuverGroups.length > 0 ||
    Array.from(scenario.initSpeeds.values()).some((v) => v > 1e-4)
  if (!hasAnyBehavior) return result

  const entities = new Map<string, EntityRuntime>()
  for (const e of scenario.entities) {
    const init = initPoses.get(e.name)
    if (!init) continue
    const keys = explicitKeys.get(e.name)
    let roadState: RoadTravelState | undefined
    if (init.road && network) {
      const road = network.roads.find((r) => r.id === init.road?.roadId)
      const centerT = road ? laneCenterTAt(road, init.road.laneId, init.road.s) : undefined
      if (centerT !== undefined && init.road.laneId !== 0) {
        roadState = {
          roadId: init.road.roadId,
          laneId: init.road.laneId,
          s: init.road.s,
          offset: init.road.t - centerT,
        }
      }
    }
    entities.set(e.name, {
      name: e.name,
      x: init.x,
      y: init.y,
      hdg: init.hdg,
      speed: Math.max(0, scenario.initSpeeds.get(e.name) ?? 0),
      traveled: 0,
      road: roadState,
      routeIndex: 0,
      explicitKeys: keys && keys.length >= 2 ? keys : undefined,
      samples: [{ t: 0, x: init.x, y: init.y, h: init.hdg }],
      events: [],
      moved: false,
    })
  }

  const groups: GroupRuntime[] = scenario.maneuverGroups.map((g) => ({
    group: g,
    actStarted: !g.actStartTrigger,
    actTrackers: makeTrackers(g.actStartTrigger),
    events: g.events.map((ev) => ({
      event: ev,
      fired: false,
      trackers: makeTrackers(ev.startTrigger),
    })),
  }))

  const steps = Math.ceil(duration / DT)
  let nextSampleT = SAMPLE_INTERVAL

  for (let step = 0; step <= steps; step++) {
    const t = Math.min(duration, Number((step * DT).toFixed(6)))
    if (step > 0) {
      const prevT = Number(((step - 1) * DT).toFixed(6))
      const stepDt = t - prevT
      for (const ent of entities.values()) stepEntity(ent, t, stepDt, network)
    }

    // 评估触发器并派发动作
    const snap = snapshotPoses(entities)
    const triggeredEntities = new Set<string>()
    for (const gr of groups) {
      if (!gr.actStarted) {
        if (
          evalTrigger(
            gr.group.actStartTrigger,
            gr.actTrackers,
            t,
            scenario,
            network,
            entities,
            snap,
          )
        ) {
          gr.actStarted = true
        } else {
          continue
        }
      }
      for (const er of gr.events) {
        if (er.fired) continue
        if (evalTrigger(er.event.startTrigger, er.trackers, t, scenario, network, entities, snap)) {
          er.fired = true
          for (const actor of gr.group.actors) {
            const ent = entities.get(actor)
            if (!ent || ent.explicitKeys) continue
            for (const act of er.event.actions) {
              applyAction(ent, act, t, network, entities, snap)
            }
            ent.events.push({ t, name: er.event.name })
            triggeredEntities.add(actor)
          }
        }
      }
    }

    // 采样关键帧：定时采样 + 事件触发瞬间 + 结束帧
    const shouldSample = step > 0 && (t >= nextSampleT - 1e-6 || step === steps)
    if (shouldSample) nextSampleT += SAMPLE_INTERVAL
    if (shouldSample || triggeredEntities.size > 0) {
      for (const ent of entities.values()) {
        if (ent.explicitKeys) continue
        if (!shouldSample && !triggeredEntities.has(ent.name)) continue
        const last = ent.samples[ent.samples.length - 1]
        if (last && Math.abs(last.t - t) < 1e-6) {
          ent.samples[ent.samples.length - 1] = { t, x: ent.x, y: ent.y, h: ent.hdg }
        } else {
          ent.samples.push({ t, x: ent.x, y: ent.y, h: ent.hdg })
        }
      }
    }
  }

  for (const [name, ent] of entities) {
    if (ent.explicitKeys) continue
    if (ent.moved || ent.events.length > 0) {
      result.set(name, { keyframes: ent.samples, events: ent.events })
    }
  }
  return result
}
