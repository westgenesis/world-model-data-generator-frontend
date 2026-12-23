/**
 * ASAM OpenDRIVE 1.4–1.8 标准信号车道关联（<validity> 与 <signalReference>）算法：
 * - 车道行驶方向判定（RHT/LHT）
 * - 显式车道列表与标准连续区间 <validity fromLane toLane> 互转（满足 fromLane ≤ toLane 且不含中心车道 0）
 * - 解析单道路与跨道路 <signalReference> 的实际生效车道及冲突诊断
 * - 跨道路投影以确定 <signalReference/@s>
 */
import { evalReferenceLine } from './geometry'
import { sampleStations, sectionIndexAt } from './lanes'
import { DRIVABLE_LANE_TYPES } from './project'
import type {
  Lane,
  LaneSection,
  Road,
  RoadNetwork,
  RoadSignal,
  SignalReference,
  SignalValidity,
} from './types'

/** 单条道路上的信号车道关联解析结果 */
export interface ResolvedRoadLaneBinding {
  roadId: string
  sectionIndex: number
  s: number
  orientation: '+' | '-' | 'none'
  /** 'all'：省略 <validity>（OpenDRIVE 标准：按 orientation 全方向生效）；'explicit'：显式指定 <validity> */
  mode: 'all' | 'explicit'
  /** 当前 laneSection 中实际生效的非 0 车道 ID（按车道 ID 降序，即左→右空间顺序） */
  laneIds: number[]
  /** 显式 <validity> 中引用但该 laneSection 不存在的车道 ID */
  missingLaneIds: number[]
  /** 所关联车道中与 orientation 方向相反的车道 ID */
  directionConflictLaneIds: number[]
}

/** 跨道路引用绑定条目 */
export interface ResolvedSignalReferenceBinding {
  roadId: string
  ref: SignalReference
  binding: ResolvedRoadLaneBinding
}

/** 单条受控车道的索引（供画布高亮与连线渲染） */
export interface ControlledLaneTarget {
  roadId: string
  sectionIndex: number
  laneId: number
  s: number
  isReference: boolean
}

/** 某个红绿灯在整张路网中的完整车道关联结果 */
export interface ResolvedTrafficLightBindings {
  /** 主信号所在道路的车道关联 */
  primary?: ResolvedRoadLaneBinding
  /** 其他道路通过 <signalReference> 建立的跨道路关联 */
  references: ResolvedSignalReferenceBinding[]
  /** 汇总的所有受控车道（含主道路与跨道路） */
  allLanes: ControlledLaneTarget[]
}

/**
 * 判断车道是否属于可通行机动车道
 * @param type - OpenDRIVE lane@type
 * @returns 是否可通行
 */
export const isDrivableLaneType = (type: string): boolean => DRIVABLE_LANE_TYPES.has(type)

/**
 * 计算某条车道的行驶方向（'+' 沿参考线 s 增大方向，'-' 沿 s 减小方向）
 * @param road - 所属道路
 * @param laneId - 非 0 车道 ID
 * @returns 行驶方向
 */
export const laneTravelOrientation = (road: Road, laneId: number): '+' | '-' => {
  const reversed = road.rule === 'LHT' ? laneId < 0 : laneId > 0
  return reversed ? '-' : '+'
}

/**
 * 判断车道行驶方向是否匹配信号 orientation
 * @param road - 所属道路
 * @param laneId - 车道 ID
 * @param orientation - 信号生效方向
 * @returns 是否匹配
 */
export const isLaneMatchingOrientation = (
  road: Road,
  laneId: number,
  orientation: '+' | '-' | 'none',
): boolean => {
  if (laneId === 0) return false
  if (orientation === 'none') return true
  return laneTravelOrientation(road, laneId) === orientation
}

/**
 * 根据选中的车道集合推断最合适的信号 orientation
 * @param road - 所属道路
 * @param laneIds - 车道 ID 列表
 * @returns 全同向返回 '+' 或 '-'，跨双侧或空集合返回 'none'
 */
export const inferOrientationForLanes = (
  road: Road,
  laneIds: readonly number[],
): '+' | '-' | 'none' => {
  let hasPlus = false
  let hasMinus = false
  for (const id of laneIds) {
    if (id === 0) continue
    if (laneTravelOrientation(road, id) === '+') hasPlus = true
    else hasMinus = true
  }
  if (hasPlus && !hasMinus) return '+'
  if (hasMinus && !hasPlus) return '-'
  return 'none'
}

/**
 * 获取道路在 s 处所在的车道段及所有非 0 车道（按物理空间从左到右排列：左外→左内 | 右内→右外）
 * @param road - 道路
 * @param s - 参考线 s 坐标
 * @returns 车道段与排序后的车道列表；道路无车道段时返回 undefined
 */
export const sectionLanesAt = (
  road: Road,
  s: number,
): { sectionIndex: number; section: LaneSection; lanes: Lane[] } | undefined => {
  if (!road.laneSections.length) return undefined
  const sectionIndex = sectionIndexAt(road, s)
  const section = road.laneSections[sectionIndex]
  if (!section) return undefined
  // left 存储为升序（1, 2, 3），反转为左外→左内（3, 2, 1）；right 存储为降序（-1, -2, -3）
  const lanes = [...[...section.left].reverse(), ...section.right]
  return { sectionIndex, section, lanes }
}

/**
 * 获取道路在 s 处符合指定 orientation 的默认可通行车道 ID（无可通行车道时回退到同向所有非 0 车道）
 * @param road - 道路
 * @param s - 参考线 s 坐标
 * @param orientation - 信号生效方向
 * @returns 车道 ID 列表（按降序）
 */
export const defaultLanesForOrientation = (
  road: Road,
  s: number,
  orientation: '+' | '-' | 'none',
): number[] => {
  const info = sectionLanesAt(road, s)
  if (!info) return []
  const matched = info.lanes.filter((l) => isLaneMatchingOrientation(road, l.id, orientation))
  const drivable = matched.filter((l) => isDrivableLaneType(l.type))
  return (drivable.length ? drivable : matched).map((l) => l.id)
}

/**
 * 将任意车道 ID 集合压缩为符合 ASAM OpenDRIVE 标准的 <validity> 区间列表：
 * - 过滤中心车道 0 与非整数
 * - 每段严格满足 fromLane ≤ toLane
 * - 连续整数合并为单一区间，跨 0（-1 与 +1）自然拆分避免误含车道 0
 * @param laneIds - 车道 ID 集合
 * @returns 规范化后的 <validity> 列表
 */
export const compressLaneIdsToValidities = (laneIds: Iterable<number>): SignalValidity[] => {
  const sorted = Array.from(
    new Set(Array.from(laneIds).filter((id) => Number.isInteger(id) && id !== 0)),
  ).sort((a, b) => a - b)
  if (!sorted.length) return []

  const ranges: SignalValidity[] = []
  let start = sorted[0]
  let end = sorted[0]
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i]
    if (cur === end + 1) {
      end = cur
    } else {
      ranges.push({ fromLane: start, toLane: end })
      start = cur
      end = cur
    }
  }
  ranges.push({ fromLane: start, toLane: end })
  return ranges
}

/**
 * 解析某条道路上信号（或信号引用）的车道关联结果
 * @param road - 目标道路
 * @param s - 信号在该道路上的 s 坐标
 * @param orientation - 生效方向
 * @param validities - 原始 <validity> 列表
 * @returns 车道关联解析结果；道路无车道段时返回 undefined
 */
export const resolveSignalBindingOnRoad = (
  road: Road,
  s: number,
  orientation: '+' | '-' | 'none',
  validities: readonly SignalValidity[],
): ResolvedRoadLaneBinding | undefined => {
  const info = sectionLanesAt(road, s)
  if (!info) return undefined

  const existingIds = new Set(info.lanes.map((l) => l.id))
  if (validities.length === 0) {
    return {
      roadId: road.id,
      sectionIndex: info.sectionIndex,
      s,
      orientation,
      mode: 'all',
      laneIds: defaultLanesForOrientation(road, s, orientation),
      missingLaneIds: [],
      directionConflictLaneIds: [],
    }
  }

  const boundSet = new Set<number>()
  const missingSet = new Set<number>()
  for (const v of validities) {
    const lo = Math.min(v.fromLane, v.toLane)
    const hi = Math.max(v.fromLane, v.toLane)
    // 防止异常超大区间卡死，限制在合理范围
    const safeLo = Math.max(lo, -64)
    const safeHi = Math.min(hi, 64)
    for (let id = safeLo; id <= safeHi; id++) {
      if (id === 0) continue
      if (existingIds.has(id)) boundSet.add(id)
      else missingSet.add(id)
    }
  }

  const laneIds = [...boundSet].sort((a, b) => b - a)
  const missingLaneIds = [...missingSet].sort((a, b) => b - a)
  const directionConflictLaneIds =
    orientation === 'none'
      ? []
      : laneIds.filter((id) => !isLaneMatchingOrientation(road, id, orientation))

  return {
    roadId: road.id,
    sectionIndex: info.sectionIndex,
    s,
    orientation,
    mode: 'explicit',
    laneIds,
    missingLaneIds,
    directionConflictLaneIds,
  }
}

/**
 * 解析某个红绿灯在整张路网中的全部车道关联（含本道路 <validity> 与其他道路 <signalReference>）
 * @param network - 路网模型
 * @param roadId - 红绿灯定义所在道路 ID
 * @param signal - 红绿灯信号模型
 * @returns 完整车道关联信息
 */
export const resolveTrafficLightBindings = (
  network: RoadNetwork,
  roadId: string,
  signal: RoadSignal,
): ResolvedTrafficLightBindings => {
  const primaryRoad = network.roads.find((r) => r.id === roadId)
  const primary = primaryRoad
    ? resolveSignalBindingOnRoad(primaryRoad, signal.s, signal.orientation, signal.validities)
    : undefined

  const references: ResolvedSignalReferenceBinding[] = []
  for (const road of network.roads) {
    if (road.id === roadId) continue
    for (const ref of road.signalReferences) {
      if (ref.id !== signal.id) continue
      const binding = resolveSignalBindingOnRoad(road, ref.s, ref.orientation, ref.validities)
      if (binding) references.push({ roadId: road.id, ref, binding })
    }
  }

  const allLanes: ControlledLaneTarget[] = []
  if (primary) {
    for (const laneId of primary.laneIds) {
      allLanes.push({
        roadId: primary.roadId,
        sectionIndex: primary.sectionIndex,
        laneId,
        s: primary.s,
        isReference: false,
      })
    }
  }
  for (const r of references) {
    for (const laneId of r.binding.laneIds) {
      allLanes.push({
        roadId: r.roadId,
        sectionIndex: r.binding.sectionIndex,
        laneId,
        s: r.binding.s,
        isReference: true,
      })
    }
  }

  return { primary, references, allLanes }
}

/**
 * 将世界坐标投影到指定单条道路的参考线上，求最近 (s, t)（用于生成跨道路 <signalReference> 的 s）
 * @param road - 目标道路
 * @param x - 世界坐标 x
 * @param y - 世界坐标 y
 * @returns 最近的 (s, t)；道路无几何时返回 undefined
 */
export const projectPointToRoadRef = (
  road: Road,
  x: number,
  y: number,
): { s: number; t: number } | undefined => {
  if (!road.geometries.length || road.length <= 0) return undefined
  const stations = sampleStations(road, 0, road.length, Math.max(1, road.length / 40))
  let bestS = 0
  let bestDist = Infinity
  for (const s of stations) {
    const p = evalReferenceLine(road, s)
    if (!p) continue
    const d = Math.hypot(x - p.x, y - p.y)
    if (d < bestDist) {
      bestDist = d
      bestS = s
    }
  }
  let s = bestS
  let ref = evalReferenceLine(road, s)
  if (!ref) return undefined
  for (let iter = 0; iter < 3; iter++) {
    const ds = (x - ref.x) * Math.cos(ref.hdg) + (y - ref.y) * Math.sin(ref.hdg)
    s = Math.min(Math.max(s + ds, 0), road.length)
    ref = evalReferenceLine(road, s) ?? ref
  }
  const t = -(x - ref.x) * Math.sin(ref.hdg) + (y - ref.y) * Math.cos(ref.hdg)
  return { s, t }
}

/**
 * 格式化红绿灯的车道关联摘要文案（用于设施列表与标签展示）
 * @param primary - 本道路关联结果
 * @param refCount - 跨道路引用数量
 * @returns 简短摘要
 */
export const formatSignalLaneSummary = (
  primary: ResolvedRoadLaneBinding | undefined,
  refCount = 0,
): string => {
  const refSuffix = refCount > 0 ? ` +${refCount}路` : ''
  if (!primary) return `未关联${refSuffix}`
  if (primary.mode === 'all') {
    const base = primary.orientation === 'none' ? '全向车道' : '同向全车道'
    return `${base}${refSuffix}`
  }
  if (!primary.laneIds.length) return `无匹配车道${refSuffix}`
  const text = primary.laneIds.join(',')
  return `车道 ${text}${refSuffix}`
}
