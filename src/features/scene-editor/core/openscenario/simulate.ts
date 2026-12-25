/**
 * OpenSCENARIO 轻量级确定性预仿真器（方案 A）：
 * 针对无显式 FollowTrajectoryAction 的行为驱动实体，按固定时间步（dt = 0.05 s）推进：
 * - 沿 OpenDRIVE 车道巡航与路口连接道衔接（支持 AssignRouteAction 选路与默认直行）
 * - SpeedAction / LaneChangeAction / LaneOffsetAction / TeleportAction
 * - 触发器：SimulationTimeCondition、TrafficSignalCondition、StoryboardElementStateCondition、
 *   ReachPositionCondition、TraveledDistanceCondition、StandStillCondition、SpeedCondition 等。
 */
import type { RoadTravelState } from '../opendrive/navigate'
import { laneCenterTAt } from '../opendrive/navigate'
import type { RoadNetwork } from '../opendrive/types'
import type { Keyframe } from './edit-base'
import type { ResolvedPose } from './resolve'
import type { EntityRuntime, SimulatedEventMark } from './simulate-step'
import { applyAction, stepEntity } from './simulate-step'
import type { ConditionTracker, StoryboardStateView } from './simulate-triggers'
import { evalTrigger, makeTrackers } from './simulate-triggers'
import type { OscEvent, OscManeuverGroup, Scenario } from './types'

export type { SimulatedEventMark } from './simulate-step'

/** 单个实体的仿真结果 */
export interface SimulatedEntityTrack {
  keyframes: Required<Keyframe>[]
  events: SimulatedEventMark[]
}

interface EventRuntime {
  event: OscEvent
  fired: boolean
  completedAt?: number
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

/** 构造用于条件求值的位姿快照 */
const snapshotPoses = (entities: ReadonlyMap<string, EntityRuntime>): Map<string, ResolvedPose> => {
  const map = new Map<string, ResolvedPose>()
  for (const [name, e] of entities) {
    map.set(name, { x: e.x, y: e.y, hdg: e.hdg })
  }
  return map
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
      standStillTime: 0,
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

  const runningElements = new Set<string>()
  const completeElements = new Set<string>()
  const storyboardStates: StoryboardStateView = {
    running: runningElements,
    complete: completeElements,
  }

  const steps = Math.ceil(duration / DT)
  let nextSampleT = SAMPLE_INTERVAL

  for (let step = 0; step <= steps; step++) {
    const t = Math.min(duration, Number((step * DT).toFixed(6)))
    if (step > 0) {
      const prevT = Number(((step - 1) * DT).toFixed(6))
      const stepDt = t - prevT
      for (const ent of entities.values()) stepEntity(ent, t, stepDt, network)
    }

    // 更新已触发事件的完成态（供 StoryboardElementStateCondition 链式触发）
    for (const gr of groups) {
      for (const er of gr.events) {
        if (!er.fired || er.completedAt !== undefined) continue
        const anyActive = gr.group.actors.some((actor) => {
          const ent = entities.get(actor)
          return !!(ent?.activeSpeed || ent?.activeLaneChange)
        })
        if (!anyActive) {
          er.completedAt = t
          if (er.event.name) {
            runningElements.delete(er.event.name)
            completeElements.add(er.event.name)
          }
        }
      }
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
            storyboardStates,
          )
        ) {
          gr.actStarted = true
          if (gr.group.name) runningElements.add(gr.group.name)
        } else {
          continue
        }
      }
      for (const er of gr.events) {
        if (er.fired) continue
        if (
          evalTrigger(
            er.event.startTrigger,
            er.trackers,
            t,
            scenario,
            network,
            entities,
            snap,
            storyboardStates,
          )
        ) {
          er.fired = true
          if (er.event.name) runningElements.add(er.event.name)
          for (const actor of gr.group.actors) {
            const ent = entities.get(actor)
            if (!ent || ent.explicitKeys) continue
            for (const act of er.event.actions) {
              applyAction(ent, act, t, network, entities, snap)
            }
            ent.events.push({ t, name: er.event.name })
            triggeredEntities.add(actor)
          }
          // 瞬时动作（step / teleport / assignRoute）当步即进入完成态
          const stillActive = gr.group.actors.some((actor) => {
            const ent = entities.get(actor)
            return !!(ent?.activeSpeed || ent?.activeLaneChange)
          })
          if (!stillActive) {
            er.completedAt = t
            if (er.event.name) {
              runningElements.delete(er.event.name)
              completeElements.add(er.event.name)
            }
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
