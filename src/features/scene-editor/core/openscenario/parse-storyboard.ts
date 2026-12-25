/**
 * OpenSCENARIO Storyboard 行为、触发器、环境与停止条件解析。
 * 从 parse.ts 拆出以保持单文件职责清晰。
 */
import { child, children } from '../xml'
import { PREFIX } from './edit-base'
import type { ParamTable } from './expression'
import { paramNum, paramStr } from './expression'
import { parseSignalLampState } from './signals'
import type {
  OscCondition,
  OscConditionDetail,
  OscDynamics,
  OscEnvironment,
  OscEvent,
  OscManeuverGroup,
  OscPosition,
  OscRule,
  OscStoryAction,
  OscTrigger,
} from './types'
import { EDITOR_STORY } from './types'

type PositionReader = (posEl: Element | undefined, params: ParamTable) => OscPosition
type ScopeResolver = (el: Element) => ParamTable

const readRule = (raw: string): OscRule => {
  switch (raw) {
    case 'greaterOrEqual':
    case 'lessThan':
    case 'lessOrEqual':
    case 'equalTo':
    case 'notEqualTo':
      return raw
    default:
      return 'greaterThan'
  }
}

const readEdge = (raw: string): OscCondition['edge'] => {
  if (raw === 'rising' || raw === 'falling' || raw === 'risingOrFalling') return raw
  return 'none'
}

const readDynamics = (el: Element | undefined, params: ParamTable): OscDynamics => {
  const shapeRaw = paramStr(el, 'dynamicsShape', params)
  const dimRaw = paramStr(el, 'dynamicsDimension', params)
  const shape: OscDynamics['shape'] =
    shapeRaw === 'linear' || shapeRaw === 'sinusoidal' || shapeRaw === 'cubic' ? shapeRaw : 'step'
  const dimension: OscDynamics['dimension'] =
    dimRaw === 'rate' || dimRaw === 'distance' ? dimRaw : 'time'
  return { shape, value: paramNum(el, 'value', params, 0), dimension }
}

/** 解析单个 Condition */
const readCondition = (
  el: Element,
  resolveScope: ScopeResolver,
  readPos: PositionReader,
): OscCondition => {
  const params = resolveScope(el)
  const name = paramStr(el, 'name', params)
  const delay = paramNum(el, 'delay', params, 0)
  const edge = readEdge(paramStr(el, 'conditionEdge', params))

  const byValue = child(el, 'ByValueCondition')
  if (byValue) {
    const inner = byValue.firstElementChild
    switch (inner?.tagName) {
      case 'SimulationTimeCondition':
        return {
          name,
          delay,
          edge,
          detail: {
            kind: 'simTime',
            value: paramNum(inner, 'value', params, 0),
            rule: readRule(paramStr(inner, 'rule', params)),
          },
        }
      case 'TrafficSignalCondition': {
        const rawState = paramStr(inner, 'state', params)
        return {
          name,
          delay,
          edge,
          detail: {
            kind: 'trafficSignal',
            signalId: paramStr(inner, 'name', params),
            rawState,
            lamp: parseSignalLampState(rawState),
          },
        }
      }
      case 'StoryboardElementStateCondition':
        return {
          name,
          delay,
          edge,
          detail: {
            kind: 'storyboardState',
            elementType: paramStr(inner, 'storyboardElementType', params),
            elementRef: paramStr(inner, 'storyboardElementRef', params),
            state: paramStr(inner, 'state', params),
          },
        }
      default:
        return {
          name,
          delay,
          edge,
          detail: { kind: 'unsupported', tag: inner?.tagName ?? 'ByValueCondition' },
        }
    }
  }

  const byEntity = child(el, 'ByEntityCondition')
  if (byEntity) {
    const trig = child(byEntity, 'TriggeringEntities')
    const rule = paramStr(trig, 'triggeringEntitiesRule', params) === 'all' ? 'all' : 'any'
    const entities = children(trig, 'EntityRef').map((r) =>
      paramStr(r, 'entityRef', resolveScope(r)),
    )
    const inner = child(byEntity, 'EntityCondition')?.firstElementChild
    let detail: OscConditionDetail
    switch (inner?.tagName) {
      case 'ReachPositionCondition':
        detail = {
          kind: 'reachPosition',
          entities,
          rule,
          position: readPos(child(inner, 'Position'), params),
          tolerance: paramNum(inner, 'tolerance', params, 1),
        }
        break
      case 'TraveledDistanceCondition':
        detail = {
          kind: 'traveledDistance',
          entities,
          rule,
          value: paramNum(inner, 'value', params, 0),
        }
        break
      case 'StandStillCondition':
        detail = {
          kind: 'standStill',
          entities,
          rule,
          duration: paramNum(inner, 'duration', params, 0),
        }
        break
      case 'SpeedCondition':
        detail = {
          kind: 'speed',
          entities,
          rule,
          value: paramNum(inner, 'value', params, 0),
          cmp: readRule(paramStr(inner, 'rule', params)),
        }
        break
      case 'DistanceCondition':
        detail = {
          kind: 'distance',
          entities,
          rule,
          position: readPos(child(inner, 'Position'), params),
          value: paramNum(inner, 'value', params, 0),
          cmp: readRule(paramStr(inner, 'rule', params)),
        }
        break
      case 'RelativeDistanceCondition': {
        const dtRaw = paramStr(inner, 'relativeDistanceType', params)
        const distanceType =
          dtRaw === 'longitudinal' || dtRaw === 'lateral' ? dtRaw : 'euclidianDistance'
        detail = {
          kind: 'relativeDistance',
          entities,
          rule,
          entityRef: paramStr(inner, 'entityRef', params),
          distanceType,
          value: paramNum(inner, 'value', params, 0),
          cmp: readRule(paramStr(inner, 'rule', params)),
        }
        break
      }
      default:
        detail = { kind: 'unsupported', tag: inner?.tagName ?? 'EntityCondition' }
    }
    return { name, delay, edge, detail }
  }

  return { name, delay, edge, detail: { kind: 'unsupported', tag: 'Condition' } }
}

/** 解析 StartTrigger / StopTrigger */
const readTrigger = (
  triggerEl: Element | undefined,
  resolveScope: ScopeResolver,
  readPos: PositionReader,
): OscTrigger | undefined => {
  if (!triggerEl) return undefined
  const groups = children(triggerEl, 'ConditionGroup')
    .map((g) => children(g, 'Condition').map((c) => readCondition(c, resolveScope, readPos)))
    .filter((g) => g.length > 0)
  return groups.length ? groups : undefined
}

/** 解析单个 Action */
const readStoryAction = (
  actionEl: Element,
  resolveScope: ScopeResolver,
  readPos: PositionReader,
): OscStoryAction | undefined => {
  const priv = child(actionEl, 'PrivateAction')
  if (!priv) return undefined
  const params = resolveScope(priv)

  const speed = child(child(priv, 'LongitudinalAction'), 'SpeedAction')
  if (speed) {
    const dyn = readDynamics(child(speed, 'SpeedActionDynamics'), params)
    const targetEl = child(speed, 'SpeedActionTarget')
    const abs = child(targetEl, 'AbsoluteTargetSpeed')
    if (abs) {
      return {
        kind: 'speed',
        target: { kind: 'absolute', value: paramNum(abs, 'value', params, 0) },
        dynamics: dyn,
      }
    }
    const rel = child(targetEl, 'RelativeTargetSpeed')
    if (rel) {
      return {
        kind: 'speed',
        target: {
          kind: 'relative',
          entityRef: paramStr(rel, 'entityRef', params),
          value: paramNum(rel, 'value', params, 0),
          valueType:
            paramStr(rel, 'speedTargetValueType', params) === 'factor' ? 'factor' : 'delta',
        },
        dynamics: dyn,
      }
    }
  }

  const lc = child(child(priv, 'LateralAction'), 'LaneChangeAction')
  if (lc) {
    const dyn = readDynamics(child(lc, 'LaneChangeActionDynamics'), params)
    const targetEl = child(lc, 'LaneChangeTarget')
    const targetOffset = paramNum(lc, 'targetLaneOffset', params, 0)
    const abs = child(targetEl, 'AbsoluteTargetLane')
    if (abs) {
      return {
        kind: 'laneChange',
        target: { kind: 'absolute', laneId: paramNum(abs, 'value', params, 0) },
        targetOffset,
        dynamics: dyn,
      }
    }
    const rel = child(targetEl, 'RelativeTargetLane')
    if (rel) {
      return {
        kind: 'laneChange',
        target: {
          kind: 'relative',
          entityRef: paramStr(rel, 'entityRef', params),
          dLane: paramNum(rel, 'value', params, 0),
        },
        targetOffset,
        dynamics: dyn,
      }
    }
  }

  const lo = child(child(priv, 'LateralAction'), 'LaneOffsetAction')
  if (lo) {
    const dynEl = child(lo, 'LaneOffsetActionDynamics')
    const shapeRaw = paramStr(dynEl, 'dynamicsShape', params)
    const shape: OscDynamics['shape'] =
      shapeRaw === 'linear' || shapeRaw === 'sinusoidal' || shapeRaw === 'cubic' ? shapeRaw : 'step'
    const maxLateralAcc = dynEl?.hasAttribute('maxLateralAcc')
      ? paramNum(dynEl, 'maxLateralAcc', params)
      : undefined
    const targetEl = child(lo, 'LaneOffsetTarget')
    const abs = child(targetEl, 'AbsoluteTargetLaneOffset')
    if (abs) {
      return {
        kind: 'laneOffset',
        target: { kind: 'absolute', value: paramNum(abs, 'value', params, 0) },
        shape,
        maxLateralAcc,
      }
    }
    const rel = child(targetEl, 'RelativeTargetLaneOffset')
    if (rel) {
      return {
        kind: 'laneOffset',
        target: {
          kind: 'relative',
          entityRef: paramStr(rel, 'entityRef', params),
          value: paramNum(rel, 'value', params, 0),
        },
        shape,
        maxLateralAcc,
      }
    }
  }

  const assignRoute = child(child(priv, 'RoutingAction'), 'AssignRouteAction')
  if (assignRoute) {
    const routeEl = child(assignRoute, 'Route') ?? child(child(assignRoute, 'RouteRef'), 'Route')
    if (routeEl) {
      const waypoints = children(routeEl, 'Waypoint').map((wp) =>
        readPos(child(wp, 'Position'), resolveScope(wp)),
      )
      if (waypoints.length) {
        return {
          kind: 'assignRoute',
          name: paramStr(routeEl, 'name', params),
          waypoints,
        }
      }
    }
  }

  const teleport = child(priv, 'TeleportAction')
  if (teleport) {
    return { kind: 'teleport', position: readPos(child(teleport, 'Position'), params) }
  }

  return undefined
}

/**
 * 读取 Storyboard 中的行为动作组（跳过编辑器生成的纯关键帧 Story）
 */
export const readManeuverGroups = (
  root: Element,
  resolveScope: ScopeResolver,
  readPos: PositionReader,
): OscManeuverGroup[] => {
  const storyboard = child(root, 'Storyboard')
  const groups: OscManeuverGroup[] = []

  for (const story of children(storyboard, 'Story')) {
    if (story.getAttribute('name') === EDITOR_STORY) continue
    for (const act of children(story, 'Act')) {
      const actStartTrigger = readTrigger(child(act, 'StartTrigger'), resolveScope, readPos)
      for (const mg of children(act, 'ManeuverGroup')) {
        const params = resolveScope(mg)
        const actors = children(child(mg, 'Actors'), 'EntityRef').map((r) =>
          paramStr(r, 'entityRef', resolveScope(r)),
        )
        const events: OscEvent[] = []
        for (const maneuver of children(mg, 'Maneuver')) {
          for (const ev of children(maneuver, 'Event')) {
            const evParams = resolveScope(ev)
            const actions = children(ev, 'Action')
              .map((a) => readStoryAction(a, resolveScope, readPos))
              .filter((a): a is OscStoryAction => !!a)
            if (!actions.length) continue
            events.push({
              name: paramStr(ev, 'name', evParams),
              priority: paramStr(ev, 'priority', evParams) || 'overwrite',
              actions,
              startTrigger: readTrigger(child(ev, 'StartTrigger'), resolveScope, readPos),
            })
          }
        }
        if (actors.length && events.length) {
          groups.push({
            name: paramStr(mg, 'name', params),
            maxExecutions: Math.max(1, paramNum(mg, 'maximumExecutionCount', params, 1)),
            actors,
            events,
            actStartTrigger,
          })
        }
      }
    }
  }
  return groups
}

/**
 * 读取 StopTrigger 中的仿真时长（优先读取编辑器管理的 WMDG_StopTime，否则回退任意 SimulationTimeCondition）
 */
export const readStopTime = (root: Element, resolveScope: ScopeResolver): number | undefined => {
  const stop = child(child(root, 'Storyboard'), 'StopTrigger')
  if (!stop) return undefined
  const conds = Array.from(stop.getElementsByTagName('Condition'))
  const managed = conds.find((c) => c.getAttribute('name') === `${PREFIX}StopTime`)
  const readVal = (cond: Element | undefined) => {
    const sim = cond?.getElementsByTagName('SimulationTimeCondition')[0]
    if (!sim) return undefined
    const v = paramNum(sim, 'value', resolveScope(sim), NaN)
    return Number.isFinite(v) && v > 0 ? v : undefined
  }
  const managedVal = readVal(managed)
  if (managedVal !== undefined) return managedVal
  for (const c of conds) {
    const v = readVal(c)
    if (v !== undefined) return v
  }
  return undefined
}

/** 读取 Init/Actions/GlobalAction/EnvironmentAction 中的环境信息 */
export const readEnvironment = (
  initActions: Element | undefined,
  resolveScope: ScopeResolver,
): OscEnvironment | undefined => {
  for (const g of children(initActions, 'GlobalAction')) {
    const env = child(child(g, 'EnvironmentAction'), 'Environment')
    if (!env) continue
    const params = resolveScope(env)
    const tod = child(env, 'TimeOfDay')
    const weather = child(env, 'Weather')
    const precip = child(weather, 'Precipitation')
    const fog = child(weather, 'Fog')
    const roadCond = child(env, 'RoadCondition')
    return {
      name: paramStr(env, 'name', params),
      dateTime: paramStr(tod, 'dateTime', params) || undefined,
      cloudState: paramStr(weather, 'cloudState', params) || undefined,
      precipitationType: paramStr(precip, 'precipitationType', params) || undefined,
      precipitationIntensity: precip?.hasAttribute('precipitationIntensity')
        ? paramNum(precip, 'precipitationIntensity', params)
        : undefined,
      visualRange: fog?.hasAttribute('visualRange')
        ? paramNum(fog, 'visualRange', params)
        : undefined,
      frictionScaleFactor: roadCond?.hasAttribute('frictionScaleFactor')
        ? paramNum(roadCond, 'frictionScaleFactor', params)
        : undefined,
    }
  }
  return undefined
}
