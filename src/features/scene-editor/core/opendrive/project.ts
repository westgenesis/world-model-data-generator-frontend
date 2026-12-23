import { evalReferenceLine } from './geometry'
import type { LaneMesh, NetworkMesh } from './lanes'
import { laneSpansAt, sectionIndexAt } from './lanes'
import type { Road, RoadNetwork } from './types'

/** 投影结果：最近车道中心线上的点 */
export interface LaneProjection {
  roadId: string
  laneId: number
  /** 参考线 s 坐标（在相邻采样点之间线性插值） */
  s: number
  /** 车道中心线上的最近点 */
  x: number
  y: number
  /** 车道行驶方向（弧度） */
  hdg: number
  /** 查询点到最近点的距离（米） */
  distance: number
}

/** 投影到道路的完整结果（用于放置/拖动斑马线、箭头、红绿灯） */
export interface RoadProjection {
  roadId: string
  s: number
  /** 相对道路参考线的横向偏移（左正右负，米） */
  t: number
  /** 参考线在 s 处的切线方向（弧度） */
  refHdg: number
  /** 最近的车道编号（优先可通行车道） */
  laneId: number
  /** 最近车道中心线的横向 t 坐标 */
  laneCenterT: number
  /** 最近车道宽度（米） */
  laneWidth: number
  /** 最近车道的合法行驶方向（弧度） */
  laneHdg: number
  /** 查询点到最近车道中心线的距离（米） */
  distance: number
}

/** 道路在 s 处可通行车道的横向跨度 */
export interface RoadSpan {
  minT: number
  maxT: number
  centerT: number
  width: number
}

/** 可通行（适合放置车辆 / 红绿灯默认关联）的车道类型 */
export const DRIVABLE_LANE_TYPES = new Set([
  'driving',
  'entry',
  'exit',
  'onRamp',
  'offRamp',
  'connectingRamp',
  'bidirectional',
])
const DRIVABLE = DRIVABLE_LANE_TYPES

/**
 * 计算道路在 s 处所有可通行车道的横向范围（若无可通行车道则回退到所有非中心车道）
 * @param road - 道路
 * @param s - 参考线 s 坐标
 * @returns 横向跨度；道路无车道段时返回 undefined
 */
export const roadDrivableSpanAt = (road: Road, s: number): RoadSpan | undefined => {
  if (!road.laneSections.length) return undefined
  const section = road.laneSections[sectionIndexAt(road, s)]
  if (!section) return undefined
  const spans = laneSpansAt(road, section, s)
  const lanes = [...section.left, ...section.right]
  const drivable = lanes.filter((l) => DRIVABLE.has(l.type))
  const targets = drivable.length ? drivable : lanes
  if (!targets.length) return undefined

  let minT = Infinity
  let maxT = -Infinity
  for (const lane of targets) {
    const span = spans.get(lane.id)
    if (!span) continue
    minT = Math.min(minT, span.inner, span.outer)
    maxT = Math.max(maxT, span.inner, span.outer)
  }
  if (!Number.isFinite(minT) || !Number.isFinite(maxT)) return undefined
  return {
    minT,
    maxT,
    centerT: (minT + maxT) / 2,
    width: Math.max(0.5, maxT - minT),
  }
}

/**
 * 将世界坐标 (x, y) 投影到最近的道路，返回精确的 (roadId, s, t) 及最近车道信息
 * @param mesh - 路网采样结果
 * @param network - 路网
 * @param x - 世界坐标 x
 * @param y - 世界坐标 y
 * @returns 道路投影；空路网时返回 undefined
 */
export const projectToRoad = (
  mesh: NetworkMesh,
  network: RoadNetwork,
  x: number,
  y: number,
): RoadProjection | undefined => {
  const hit = projectToLane(mesh, network, x, y) ?? projectToLane(mesh, network, x, y, () => true)
  if (!hit) return undefined
  const road = network.roads.find((rd) => rd.id === hit.roadId)
  if (!road) return undefined

  // 从车道投影给出的 s 出发，沿参考线做 2 次切线投影精化，获得准确的 (s, t)
  let s = Math.min(Math.max(hit.s, 0), road.length)
  let ref = evalReferenceLine(road, s)
  if (!ref) return undefined
  for (let iter = 0; iter < 2; iter++) {
    const ds = (x - ref.x) * Math.cos(ref.hdg) + (y - ref.y) * Math.sin(ref.hdg)
    s = Math.min(Math.max(s + ds, 0), road.length)
    ref = evalReferenceLine(road, s) ?? ref
  }
  const t = -(x - ref.x) * Math.sin(ref.hdg) + (y - ref.y) * Math.cos(ref.hdg)

  const section = road.laneSections[sectionIndexAt(road, s)]
  const span = section ? laneSpansAt(road, section, s).get(hit.laneId) : undefined
  const laneCenterT = span ? (span.inner + span.outer) / 2 : t
  const laneWidth = span ? Math.abs(span.outer - span.inner) : 3.5
  const reversed = road.rule === 'LHT' ? hit.laneId < 0 : hit.laneId > 0
  const laneHdg = ref.hdg + (reversed ? Math.PI : 0)

  return {
    roadId: road.id,
    s,
    t,
    refHdg: ref.hdg,
    laneId: hit.laneId,
    laneCenterT,
    laneWidth,
    laneHdg,
    distance: hit.distance,
  }
}

/**
 * 将世界坐标投影到最近的车道中心线
 * @param mesh - 路网采样结果
 * @param network - 路网（用于判断左右通行）
 * @param x - 世界坐标 x
 * @param y - 世界坐标 y
 * @param filter - 车道筛选；默认只考虑可通行车道
 * @returns 投影结果；没有候选车道时返回 undefined
 */
export const projectToLane = (
  mesh: NetworkMesh,
  network: RoadNetwork,
  x: number,
  y: number,
  filter: (lane: LaneMesh) => boolean = (l) => DRIVABLE.has(l.type),
): LaneProjection | undefined => {
  let best: LaneProjection | undefined
  for (const lane of mesh.lanes) {
    if (!filter(lane)) continue
    const c = lane.center
    for (let i = 0; i + 3 < c.length; i += 2) {
      const ax = c[i]
      const ay = c[i + 1]
      const dx = c[i + 2] - ax
      const dy = c[i + 3] - ay
      const len2 = dx * dx + dy * dy
      const r = len2 > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0
      const px = ax + dx * r
      const py = ay + dy * r
      const d = Math.hypot(x - px, y - py)
      if (best && d >= best.distance) continue
      const k = i / 2
      const s0 = lane.stations[k] ?? 0
      const s1 = lane.stations[k + 1] ?? s0
      const road = network.roads.find((rd) => rd.id === lane.roadId)
      const reversed = road?.rule === 'LHT' ? lane.laneId < 0 : lane.laneId > 0
      const hdg = Math.atan2(dy, dx) + (reversed ? Math.PI : 0)
      best = {
        roadId: lane.roadId,
        laneId: lane.laneId,
        s: s0 + (s1 - s0) * r,
        x: px,
        y: py,
        hdg,
        distance: d,
      }
    }
  }
  return best
}

/**
 * 判断点是否落在任一车道多边形内（射线法）
 * @param mesh - 路网采样结果
 * @param x - 世界坐标 x
 * @param y - 世界坐标 y
 * @returns 是否在路面上
 */
export const isOnRoad = (mesh: NetworkMesh, x: number, y: number): boolean =>
  mesh.lanes.some((lane) => {
    const p = lane.polygon
    let inside = false
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const xi = p[i]
      const yi = p[i + 1]
      const xj = p[j]
      const yj = p[j + 1]
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
    }
    return inside
  })
