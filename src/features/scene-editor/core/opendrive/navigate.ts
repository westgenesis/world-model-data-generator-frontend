/**
 * OpenDRIVE 路网拓扑巡航器：沿车道推进弧长 s，自动处理车道段切换、道路连接（predecessor / successor）
 * 与交叉口连接道选择（支持 Route 路径点匹配与默认直行优先）。
 */
import type { Pose } from './geometry'
import { evalReferenceLine } from './geometry'
import { laneSpansAt, roadToWorld, sectionIndexAt } from './lanes'
import type { JunctionConnection, Lane, Road, RoadNetwork } from './types'

/** 实体在路网上的车道行驶状态 */
export interface RoadTravelState {
  roadId: string
  laneId: number
  s: number
  /** 相对当前车道中心线的横向偏移（左正右负，米） */
  offset: number
}

/** 简化路径点（来自 AssignRouteAction/Route/Waypoint） */
export interface RouteTarget {
  roadId: string
  laneId?: number
  s?: number
}

/** 推进结果 */
export interface AdvanceResult {
  state: RoadTravelState
  /** 已消耗的实际行驶距离（米） */
  moved: number
  /** 是否已到达路网断头终点 */
  reachedEnd: boolean
  /** 更新后的路径点下标 */
  routeIndex: number
}

/** 角度差归一化到 [-π, π] */
const angleDiff = (a: number, b: number): number => {
  let d = ((((a - b + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI
  if (d < -Math.PI) d += 2 * Math.PI
  return d
}

/**
 * 车道合法行驶方向沿参考线 s 的符号（+1 顺参考线，-1 逆参考线）
 * @param road - 道路
 * @param laneId - 车道 id
 * @returns +1 或 -1
 */
export const laneDriveDir = (road: Road, laneId: number): 1 | -1 => {
  const reversed = road.rule === 'LHT' ? laneId < 0 : laneId > 0
  return reversed ? -1 : 1
}

/** 查找车道段中的某条车道定义 */
const findLaneInSection = (road: Road, sectionIdx: number, laneId: number): Lane | undefined => {
  const sec = road.laneSections[sectionIdx]
  if (!sec) return undefined
  if (laneId > 0) return sec.left.find((l) => l.id === laneId)
  if (laneId < 0) return sec.right.find((l) => l.id === laneId)
  return sec.center
}

/**
 * 计算车道中心线在 s 处的横向坐标 t
 * @param road - 道路
 * @param laneId - 车道 id
 * @param s - 参考线 s 坐标
 * @returns t 坐标；车道不存在时返回 undefined
 */
export const laneCenterTAt = (road: Road, laneId: number, s: number): number | undefined => {
  const sec = road.laneSections[sectionIndexAt(road, s)]
  const span = sec && laneSpansAt(road, sec, s).get(laneId)
  return span ? (span.inner + span.outer) / 2 : undefined
}

/**
 * 计算道路坐标 (roadId, laneId, s, offset) 对应的世界位姿；支持变道期间叠加横向速度带来的航向偏角
 * @param network - 路网
 * @param state - 车道行驶状态
 * @param lateralVelT - 横向速度 dt/dTime（左正右负，m/s）
 * @param longSpeed - 纵向速度（m/s）
 * @returns 世界位姿；道路或车道无效时返回 undefined
 */
export const travelStateToPose = (
  network: RoadNetwork,
  state: RoadTravelState,
  lateralVelT = 0,
  longSpeed = 0,
): Pose | undefined => {
  const road = network.roads.find((r) => r.id === state.roadId)
  if (!road) return undefined
  const centerT = laneCenterTAt(road, state.laneId, state.s)
  if (centerT === undefined) return undefined
  const p = roadToWorld(road, state.s, centerT + state.offset)
  if (!p) return undefined
  const dir = laneDriveDir(road, state.laneId)
  const baseHdg = dir < 0 ? p.hdg + Math.PI : p.hdg
  const yawOffset =
    Math.abs(lateralVelT) > 1e-4 ? Math.atan2(dir * lateralVelT, Math.max(longSpeed, 0.5)) : 0
  return { x: p.x, y: p.y, hdg: baseHdg + yawOffset }
}

/** 计算道路在 s 处沿指定车道行驶方向的航向 */
const drivingHdgAt = (road: Road, laneId: number, s: number): number | undefined => {
  const p = evalReferenceLine(road, s)
  if (!p) return undefined
  return laneDriveDir(road, laneId) < 0 ? p.hdg + Math.PI : p.hdg
}

/** 获取连接道驶出后的下游道路 id（用于路径点前瞻匹配） */
const outgoingRoadOf = (connRoad: Road, entryContact: 'start' | 'end'): string | undefined => {
  const outLink = entryContact === 'start' ? connRoad.successor : connRoad.predecessor
  return outLink?.elementType === 'road' ? outLink.elementId : undefined
}

/**
 * 从路口候选连接中选出最佳连接道：优先匹配当前 Route 路径点，否则选首尾航向偏转最小（直行优先）的连接
 */
const pickJunctionConnection = (
  network: RoadNetwork,
  incomingRoad: Road,
  incomingLaneId: number,
  exitingEnd: boolean,
  candidates: readonly JunctionConnection[],
  route: readonly RouteTarget[] | undefined,
  routeIndex: number,
): { conn: JunctionConnection; toLane: number } | undefined => {
  const valid = candidates
    .map((conn) => {
      const link = conn.laneLinks.find((l) => l.from === incomingLaneId)
      const connRoad = link ? network.roads.find((r) => r.id === conn.connectingRoad) : undefined
      return link && connRoad ? { conn, toLane: link.to, connRoad } : undefined
    })
    .filter((x): x is NonNullable<typeof x> => !!x)

  if (!valid.length) return undefined

  // 1. 若有 Route，优先匹配后续尚未到达的路径点（支持直接写连接道 id 或写下游出口道 id）
  if (route && routeIndex < route.length) {
    const upcoming = route.slice(routeIndex)
    for (const wp of upcoming) {
      const direct = valid.find((v) => v.conn.connectingRoad === wp.roadId)
      if (direct) return { conn: direct.conn, toLane: direct.toLane }
      const viaOut = valid.find(
        (v) => outgoingRoadOf(v.connRoad, v.conn.contactPoint) === wp.roadId,
      )
      if (viaOut) return { conn: viaOut.conn, toLane: viaOut.toLane }
    }
  }

  // 2. 无 Route 匹配时，比较「入口驶出航向」与「连接道远端驶出航向」，直行偏转角最小
  const inHdg =
    drivingHdgAt(incomingRoad, incomingLaneId, exitingEnd ? incomingRoad.length : 0) ?? 0
  let best = valid[0]
  let bestDeflection = Infinity
  for (const cand of valid) {
    const farS = cand.conn.contactPoint === 'start' ? cand.connRoad.length : 0
    const farHdg = drivingHdgAt(cand.connRoad, cand.toLane, farS) ?? inHdg
    const deflection = Math.abs(angleDiff(farHdg, inHdg))
    if (deflection < bestDeflection) {
      bestDeflection = deflection
      best = cand
    }
  }
  return { conn: best.conn, toLane: best.toLane }
}

/** 推进路径点下标：当实体已位于或经过当前路径点所在道路与位置时前进 */
const updateRouteIndex = (
  road: Road,
  state: RoadTravelState,
  route: readonly RouteTarget[] | undefined,
  routeIndex: number,
): number => {
  if (!route) return routeIndex
  let idx = routeIndex
  const dir = laneDriveDir(road, state.laneId)
  while (idx < route.length) {
    const wp = route[idx]
    if (wp.roadId !== state.roadId) break
    if (wp.s === undefined) {
      idx++
      continue
    }
    const passed = dir > 0 ? state.s >= wp.s - 1 : state.s <= wp.s + 1
    if (passed) idx++
    else break
  }
  return idx
}

/**
 * 沿路网车道推进指定距离，自动跨车道段、跨普通道路连接及交叉口连接道
 * @param network - OpenDRIVE 路网
 * @param initial - 当前车道行驶状态
 * @param distance - 推进距离（≥ 0，米）
 * @param route - 可选绑定路径点列表
 * @param routeIndex - 当前路径点下标
 * @returns 新状态与推进统计
 */
export const advanceOnRoad = (
  network: RoadNetwork,
  initial: RoadTravelState,
  distance: number,
  route?: readonly RouteTarget[],
  routeIndex = 0,
): AdvanceResult => {
  let state: RoadTravelState = { ...initial }
  let remain = Math.max(0, distance)
  let moved = 0
  let rIdx = routeIndex
  const maxHops = 8

  for (let hop = 0; hop < maxHops && remain > 1e-9; hop++) {
    const road = network.roads.find((r) => r.id === state.roadId)
    if (!road) return { state, moved, reachedEnd: true, routeIndex: rIdx }

    const dir = laneDriveDir(road, state.laneId)
    const curSecIdx = sectionIndexAt(road, state.s)
    const targetS = state.s + dir * remain

    if (targetS >= 0 && targetS <= road.length) {
      // 留在当前道路；若跨越 laneSection，按车道前驱/后继映射 laneId
      let nextLaneId = state.laneId
      const nextSecIdx = sectionIndexAt(road, targetS)
      if (nextSecIdx !== curSecIdx) {
        const curLane = findLaneInSection(road, curSecIdx, state.laneId)
        const mapped = dir > 0 ? curLane?.successor : curLane?.predecessor
        if (mapped && findLaneInSection(road, nextSecIdx, mapped)) nextLaneId = mapped
      }
      state = { ...state, s: targetS, laneId: nextLaneId }
      moved += remain
      rIdx = updateRouteIndex(road, state, route, rIdx)
      break
    }

    // 驶出当前道路的末端（dir > 0）或始端（dir < 0）
    const exitingEnd = dir > 0
    const distToEdge = exitingEnd ? Math.max(0, road.length - state.s) : Math.max(0, state.s)
    moved += distToEdge
    remain = Math.max(0, remain - distToEdge)
    state = { ...state, s: exitingEnd ? road.length : 0 }
    rIdx = updateRouteIndex(road, state, route, rIdx)

    const link = exitingEnd ? road.successor : road.predecessor
    if (!link) return { state, moved, reachedEnd: true, routeIndex: rIdx }

    if (link.elementType === 'road') {
      const nextRoad = network.roads.find((r) => r.id === link.elementId)
      if (!nextRoad) return { state, moved, reachedEnd: true, routeIndex: rIdx }
      const curLane = findLaneInSection(road, curSecIdx, state.laneId)
      const mappedLane = (exitingEnd ? curLane?.successor : curLane?.predecessor) ?? state.laneId
      const entryContact = link.contactPoint ?? 'start'
      const entryS = entryContact === 'end' ? nextRoad.length : 0
      // 确认目标车道存在；否则终止在断头
      if (laneCenterTAt(nextRoad, mappedLane, entryS) === undefined) {
        return { state, moved, reachedEnd: true, routeIndex: rIdx }
      }
      state = { roadId: nextRoad.id, laneId: mappedLane, s: entryS, offset: state.offset }
      rIdx = updateRouteIndex(nextRoad, state, route, rIdx)
      continue
    }

    // 进入交叉口（junction）：根据 Route 或直行优先选择连接道
    const junction = network.junctions.find((j) => j.id === link.elementId)
    if (!junction) return { state, moved, reachedEnd: true, routeIndex: rIdx }
    const matching = junction.connections.filter((c) => c.incomingRoad === road.id)
    const picked = pickJunctionConnection(
      network,
      road,
      state.laneId,
      exitingEnd,
      matching,
      route,
      rIdx,
    )
    if (!picked) return { state, moved, reachedEnd: true, routeIndex: rIdx }
    const connRoad = network.roads.find((r) => r.id === picked.conn.connectingRoad)
    if (!connRoad) return { state, moved, reachedEnd: true, routeIndex: rIdx }
    const entryS = picked.conn.contactPoint === 'end' ? connRoad.length : 0
    state = { roadId: connRoad.id, laneId: picked.toLane, s: entryS, offset: state.offset }
    rIdx = updateRouteIndex(connRoad, state, route, rIdx)
  }

  return { state, moved, reachedEnd: false, routeIndex: rIdx }
}
