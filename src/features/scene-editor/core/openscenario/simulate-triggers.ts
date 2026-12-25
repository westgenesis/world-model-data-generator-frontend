/**
 * 仿真触发器与动力学曲线求值辅助：拆自 simulate.ts 以保持单文件职责清晰。
 */
import type { Pose } from '../opendrive/geometry'
import type { RoadNetwork } from '../opendrive/types'
import type { Keyframe } from './edit-base'
import type { ResolvedPose } from './resolve'
import { resolvePosition } from './resolve'
import { signalStateAt } from './signals'
import type { OscCondition, OscDynamics, OscRule, OscTrigger, Scenario } from './types'

/** 触发器求值所需的实体只读快照 */
export interface TriggerEntityView {
  x: number
  y: number
  hdg: number
  speed: number
  traveled: number
  /** 连续静止时长（秒，供 StandStillCondition 使用） */
  standStillTime: number
}

/** 故事板元素生命周期快照（供 StoryboardElementStateCondition 使用） */
export interface StoryboardStateView {
  running: ReadonlySet<string>
  complete: ReadonlySet<string>
}

/** 单个条件的边沿与延迟追踪器 */
export interface ConditionTracker {
  prevRaw: boolean
  firedAt?: number
}

/** 计算归一化过渡曲线值 f(u) */
export const evalShape = (shape: OscDynamics['shape'], u: number): number => {
  const c = Math.min(1, Math.max(0, u))
  switch (shape) {
    case 'step':
      return 1
    case 'linear':
      return c
    case 'sinusoidal':
      return 0.5 * (1 - Math.cos(Math.PI * c))
    case 'cubic':
      return c * c * (3 - 2 * c)
  }
}

/** 计算归一化过渡曲线导数 f'(u) */
export const evalShapeDeriv = (shape: OscDynamics['shape'], u: number): number => {
  const c = Math.min(1, Math.max(0, u))
  switch (shape) {
    case 'step':
      return 0
    case 'linear':
      return 1
    case 'sinusoidal':
      return 0.5 * Math.PI * Math.sin(Math.PI * c)
    case 'cubic':
      return 6 * c * (1 - c)
  }
}

/** 显式轨迹按时刻线性插值（避免与 motion.ts 循环依赖） */
export const evalExplicitPose = (keyframes: Required<Keyframe>[], t: number): Pose | undefined => {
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
  return { x: a.x + (b.x - a.x) * r, y: a.y + (b.y - a.y) * r, hdg: a.h }
}

const compareRule = (lhs: number, rule: OscRule, rhs: number): boolean => {
  switch (rule) {
    case 'greaterThan':
      return lhs > rhs + 1e-9
    case 'greaterOrEqual':
      return lhs >= rhs - 1e-9
    case 'lessThan':
      return lhs < rhs - 1e-9
    case 'lessOrEqual':
      return lhs <= rhs + 1e-9
    case 'equalTo':
      return Math.abs(lhs - rhs) < 1e-6
    case 'notEqualTo':
      return Math.abs(lhs - rhs) >= 1e-6
  }
}

export const makeTrackers = (trigger: OscTrigger | undefined): ConditionTracker[][] =>
  (trigger ?? []).map((group) => group.map(() => ({ prevRaw: false })))

/** 求值单个条件的瞬时原始布尔值 */
const evalConditionRaw = (
  cond: OscCondition,
  t: number,
  scenario: Scenario,
  network: RoadNetwork | undefined,
  entities: ReadonlyMap<string, TriggerEntityView>,
  poseSnapshot: ReadonlyMap<string, ResolvedPose>,
  storyboardStates?: StoryboardStateView,
): boolean => {
  const d = cond.detail
  switch (d.kind) {
    case 'simTime':
      return compareRule(t, d.rule, d.value)
    case 'trafficSignal': {
      const state = signalStateAt(
        scenario.trafficSignalControllers,
        scenario.initSignalStates,
        d.signalId,
        t,
      )
      return state.lamp === d.lamp
    }
    case 'storyboardState': {
      if (!storyboardStates || !d.elementRef) return false
      const st = d.state
      if (st === 'startTransition' || st === 'runningState') {
        return (
          storyboardStates.running.has(d.elementRef) || storyboardStates.complete.has(d.elementRef)
        )
      }
      if (st === 'endTransition' || st === 'completeState') {
        return storyboardStates.complete.has(d.elementRef)
      }
      if (st === 'standbyState') {
        return (
          !storyboardStates.running.has(d.elementRef) &&
          !storyboardStates.complete.has(d.elementRef)
        )
      }
      return false
    }
    case 'reachPosition': {
      const target = resolvePosition(d.position, network, poseSnapshot)
      if (!target || !d.entities.length) return false
      const check = (name: string) => {
        const e = entities.get(name)
        return !!e && Math.hypot(e.x - target.x, e.y - target.y) <= d.tolerance
      }
      return d.rule === 'all' ? d.entities.every(check) : d.entities.some(check)
    }
    case 'traveledDistance': {
      if (!d.entities.length) return false
      const check = (name: string) => (entities.get(name)?.traveled ?? 0) >= d.value - 1e-6
      return d.rule === 'all' ? d.entities.every(check) : d.entities.some(check)
    }
    case 'standStill': {
      if (!d.entities.length) return false
      const check = (name: string) => (entities.get(name)?.standStillTime ?? 0) >= d.duration - 1e-6
      return d.rule === 'all' ? d.entities.every(check) : d.entities.some(check)
    }
    case 'speed': {
      if (!d.entities.length) return false
      const check = (name: string) => {
        const e = entities.get(name)
        return !!e && compareRule(e.speed, d.cmp, d.value)
      }
      return d.rule === 'all' ? d.entities.every(check) : d.entities.some(check)
    }
    case 'distance': {
      const target = resolvePosition(d.position, network, poseSnapshot)
      if (!target || !d.entities.length) return false
      const check = (name: string) => {
        const e = entities.get(name)
        return !!e && compareRule(Math.hypot(e.x - target.x, e.y - target.y), d.cmp, d.value)
      }
      return d.rule === 'all' ? d.entities.every(check) : d.entities.some(check)
    }
    case 'relativeDistance': {
      const ref = entities.get(d.entityRef)
      if (!ref || !d.entities.length) return false
      const check = (name: string) => {
        const e = entities.get(name)
        if (!e) return false
        const dx = ref.x - e.x
        const dy = ref.y - e.y
        const dist =
          d.distanceType === 'longitudinal'
            ? Math.abs(dx * Math.cos(e.hdg) + dy * Math.sin(e.hdg))
            : d.distanceType === 'lateral'
              ? Math.abs(-dx * Math.sin(e.hdg) + dy * Math.cos(e.hdg))
              : Math.hypot(dx, dy)
        return compareRule(dist, d.cmp, d.value)
      }
      return d.rule === 'all' ? d.entities.every(check) : d.entities.some(check)
    }
    case 'unsupported':
      return false
  }
}

/** 结合边沿（rising/falling/none）与延迟（delay）求值整个 Trigger */
export const evalTrigger = (
  trigger: OscTrigger | undefined,
  trackers: ConditionTracker[][],
  t: number,
  scenario: Scenario,
  network: RoadNetwork | undefined,
  entities: ReadonlyMap<string, TriggerEntityView>,
  poseSnapshot: ReadonlyMap<string, ResolvedPose>,
  storyboardStates?: StoryboardStateView,
): boolean => {
  if (!trigger || !trigger.length) return true
  let triggerHit = false

  for (let gi = 0; gi < trigger.length; gi++) {
    const group = trigger[gi]
    let groupOk = true
    for (let ci = 0; ci < group.length; ci++) {
      const cond = group[ci]
      const tr = trackers[gi][ci]
      const raw = evalConditionRaw(
        cond,
        t,
        scenario,
        network,
        entities,
        poseSnapshot,
        storyboardStates,
      )

      let condActive = false
      if (cond.edge === 'none') {
        if (raw) {
          if (tr.firedAt === undefined) tr.firedAt = t
          condActive = t >= tr.firedAt + cond.delay - 1e-9
        } else {
          tr.firedAt = undefined
        }
      } else {
        const rising = !tr.prevRaw && raw
        const falling = tr.prevRaw && !raw
        const matched =
          (cond.edge === 'rising' && rising) ||
          (cond.edge === 'falling' && falling) ||
          (cond.edge === 'risingOrFalling' && (rising || falling))
        if (matched) tr.firedAt = t
        if (tr.firedAt !== undefined && t >= tr.firedAt + cond.delay - 1e-9) {
          condActive = true
          tr.firedAt = undefined
        }
      }

      tr.prevRaw = raw
      if (!condActive) groupOk = false
    }
    if (groupOk) triggerHit = true
  }
  return triggerHit
}
