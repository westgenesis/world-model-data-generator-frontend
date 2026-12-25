import type { Pose } from './geometry'
import { evalPoly3List, evalReferenceLine, findSegment, offsetPose } from './geometry'
import type { Lane, LaneSection, Road, RoadNetwork } from './types'

/** 车道在某个 s 处的横向范围（t 坐标，左正右负） */
export interface LaneSpan {
  /** 靠近参考线一侧的边界 */
  inner: number
  /** 远离参考线一侧的边界 */
  outer: number
}

/** 单条车道的采样结果（坐标为扁平数组 [x0, y0, x1, y1, …]） */
export interface LaneMesh {
  roadId: string
  sectionIndex: number
  laneId: number
  type: string
  /** 是否属于路口内的连接道路 */
  inJunction: boolean
  /** 闭合多边形：内边界正向 + 外边界反向 */
  polygon: number[]
  /** 车道中心线 */
  center: number[]
  /** 中心线各点对应的参考线 s 坐标 */
  stations: number[]
}

/** 车道标线折线 */
export interface MarkLine {
  /** solid / broken / curb / botts dots 等单线类型 */
  type: string
  color: string
  width: number
  /** 虚线样式 [实线长, 间隔长]（米）；缺省由 type 推断 */
  dash?: number[]
  points: number[]
}

/** 路网采样结果 */
export interface NetworkMesh {
  lanes: LaneMesh[]
  marks: MarkLine[]
  /** 紧凑城市交叉口的沥青底面多边形（用于填平连接道之间的背景缝隙） */
  junctionAprons?: number[][]
  /** 包围盒 [minX, minY, maxX, maxY]；空路网为 undefined */
  bounds?: [number, number, number, number]
}

/**
 * 计算车道段内某条车道在 s 处的宽度或外边界
 * @param lane - 车道
 * @param ds - 相对车道段起点的距离
 * @returns 宽度（widths）或外边界 |t|（borders）
 */
const laneExtent = (lane: Lane, ds: number) =>
  lane.widths.length
    ? { kind: 'width' as const, value: evalPoly3List(lane.widths, ds) }
    : { kind: 'border' as const, value: evalPoly3List(lane.borders, ds) }

/**
 * 计算车道段内所有车道在 s 处的横向范围
 * @param road - 道路
 * @param section - 车道段
 * @param s - 参考线 s 坐标
 * @returns laneId → 横向范围，另含中心车道（id 0）所在 t
 */
export const laneSpansAt = (road: Road, section: LaneSection, s: number): Map<number, LaneSpan> => {
  const base = evalPoly3List(road.laneOffsets, s)
  const ds = s - section.s
  const spans = new Map<number, LaneSpan>([[0, { inner: base, outer: base }]])
  let t = base
  for (const lane of section.left) {
    const e = laneExtent(lane, ds)
    // OpenDRIVE 规范：border 为相对参考线的带符号绝对 t 坐标（左侧为正、右侧为负）
    const outer = e.kind === 'width' ? t + e.value : e.value
    spans.set(lane.id, { inner: t, outer })
    t = outer
  }
  t = base
  for (const lane of section.right) {
    const e = laneExtent(lane, ds)
    const outer = e.kind === 'width' ? t - e.value : e.value
    spans.set(lane.id, { inner: t, outer })
    t = outer
  }
  return spans
}

/**
 * 生成 [s0, s1] 区间的采样站点：均匀步长 + 几何段 / laneOffset / 宽度与标线分段点，保证首尾都在内
 * @param road - 道路
 * @param s0 - 起点
 * @param s1 - 终点
 * @param step - 采样步长（米）
 * @param extraBreaks - 附加断点（如 roadMark / width 的 s 位置）
 * @returns 升序站点
 */
export const sampleStations = (
  road: Road,
  s0: number,
  s1: number,
  step: number,
  extraBreaks?: Iterable<number>,
): number[] => {
  const set = new Set<number>([s0, s1])
  const n = Math.max(1, Math.ceil((s1 - s0) / step))
  for (let i = 1; i < n; i++) set.add(s0 + ((s1 - s0) * i) / n)
  for (const g of road.geometries) if (g.s > s0 && g.s < s1) set.add(g.s)
  for (const o of road.laneOffsets) if (o.sOffset > s0 && o.sOffset < s1) set.add(o.sOffset)
  if (extraBreaks) {
    for (const s of extraBreaks) if (s > s0 && s < s1) set.add(s)
  }
  return [...set].sort((a, b) => a - b)
}

/**
 * 计算车道段在 s 处所属的下标
 * @param road - 道路
 * @param s - 参考线 s 坐标
 * @returns 车道段下标
 */
export const sectionIndexAt = (road: Road, s: number) =>
  findSegment(road.laneSections, s, (x) => x.s)

/** 将折线沿局部法向平移指定距离（用于 solid solid 双实线绘制） */
const offsetPolyline = (pts: number[], delta: number): number[] => {
  const n = pts.length / 2
  const out: number[] = []
  for (let i = 0; i < n; i++) {
    const prev = Math.max(0, i - 1)
    const next = Math.min(n - 1, i + 1)
    const dx = pts[next * 2] - pts[prev * 2]
    const dy = pts[next * 2 + 1] - pts[prev * 2 + 1]
    const len = Math.hypot(dx, dy)
    if (len < 1e-9) {
      out.push(pts[i * 2], pts[i * 2 + 1])
    } else {
      out.push(pts[i * 2] - (dy / len) * delta, pts[i * 2 + 1] + (dx / len) * delta)
    }
  }
  return out
}

/** 根据 OpenDRIVE roadMark 类型与显式子线定义生成待渲染标线列表 */
const emitRoadMarkLines = (
  laneId: number,
  mark: Lane['roadMarks'][number],
  points: number[],
  out: MarkLine[],
) => {
  if (mark.lines?.length) {
    for (const line of mark.lines) {
      const width = Math.max(line.width ?? mark.width, 0.08)
      const color = line.color || mark.color
      const pts = Math.abs(line.tOffset) > 1e-6 ? offsetPolyline(points, line.tOffset) : points
      const isBroken = line.space > 0 && line.length > 0
      out.push({
        type: isBroken ? 'broken' : 'solid',
        color,
        width,
        ...(isBroken ? { dash: [line.length, line.space] } : {}),
        points: pts,
      })
    }
    return
  }

  const normalized = mark.type.trim().toLowerCase()
  const dualMap: Record<string, [string, string]> = {
    'solid solid': ['solid', 'solid'],
    'broken broken': ['broken', 'broken'],
    'solid broken': ['solid', 'broken'],
    'broken solid': ['broken', 'solid'],
  }
  const dual = dualMap[normalized]
  if (dual) {
    const half = Math.max(mark.width, 0.12) * 0.9
    // ASAM OpenDRIVE 规范：非中心车道按“内侧 → 外侧”排列；中心车道（id=0）沿 +s 按“左(+t) → 右(-t)”排列
    // offsetPolyline 正 delta 沿 +t（左侧），故左车道（id>0）内侧为 -half、外侧为 +half；其余内/左为 +half、外/右为 -half
    const firstOffset = laneId > 0 ? -half : half
    const secondOffset = -firstOffset
    out.push(
      {
        type: dual[0],
        color: mark.color,
        width: mark.width,
        ...(dual[0] === 'broken' ? { dash: [3, 6] } : {}),
        points: offsetPolyline(points, firstOffset),
      },
      {
        type: dual[1],
        color: mark.color,
        width: mark.width,
        ...(dual[1] === 'broken' ? { dash: [3, 6] } : {}),
        points: offsetPolyline(points, secondOffset),
      },
    )
    return
  }

  if (normalized === 'botts dots') {
    out.push({
      type: 'broken',
      color: mark.color,
      width: Math.max(mark.width, 0.14),
      dash: [0.16, 1.2],
      points,
    })
    return
  }

  if (normalized === 'curb') {
    out.push({
      type: 'curb',
      color: mark.color,
      width: Math.max(mark.width, 0.18),
      points,
    })
    return
  }

  out.push({
    type: mark.type,
    color: mark.color,
    width: mark.width,
    ...(normalized.includes('broken') ? { dash: [3, 6] } : {}),
    points,
  })
}

/**
 * 采样单条道路的所有车道与标线
 * @param road - 道路
 * @param step - 采样步长（米）
 * @param out - 输出收集器
 */
const meshRoad = (road: Road, step: number, out: NetworkMesh) => {
  road.laneSections.forEach((section, sectionIndex) => {
    if (section.sEnd <= section.s) return
    const lanes = [...section.left, section.center, ...section.right]
    const extraBreaks: number[] = []
    for (const l of lanes) {
      for (const w of l.widths) if (w.sOffset > 0) extraBreaks.push(section.s + w.sOffset)
      for (const b of l.borders) if (b.sOffset > 0) extraBreaks.push(section.s + b.sOffset)
      for (const m of l.roadMarks) if (m.sOffset > 0) extraBreaks.push(section.s + m.sOffset)
    }
    const stations = sampleStations(road, section.s, section.sEnd, step, extraBreaks)
    const inner = new Map<number, number[]>(lanes.map((l) => [l.id, []]))
    const outer = new Map<number, number[]>(lanes.map((l) => [l.id, []]))
    const center = new Map<number, number[]>(lanes.map((l) => [l.id, []]))

    for (const s of stations) {
      const pose = evalReferenceLine(road, s)
      if (!pose) return
      for (const [id, span] of laneSpansAt(road, section, s)) {
        const a = offsetPose(pose, span.inner)
        const b = offsetPose(pose, span.outer)
        const c = offsetPose(pose, (span.inner + span.outer) / 2)
        inner.get(id)?.push(a.x, a.y)
        outer.get(id)?.push(b.x, b.y)
        center.get(id)?.push(c.x, c.y)
      }
    }

    for (const lane of lanes) {
      const o = outer.get(lane.id) ?? []
      if (lane.id !== 0) {
        const i = inner.get(lane.id) ?? []
        const reversed: number[] = []
        for (let k = o.length - 2; k >= 0; k -= 2) reversed.push(o[k], o[k + 1])
        out.lanes.push({
          roadId: road.id,
          sectionIndex,
          laneId: lane.id,
          type: lane.type,
          inJunction: road.junction !== '-1',
          polygon: [...i, ...reversed],
          center: center.get(lane.id) ?? [],
          stations,
        })
      }
      // 标线画在车道外边界上，按 roadMark 的 sOffset 分段
      lane.roadMarks.forEach((mark, mi) => {
        if (mark.type === 'none') return
        const from = section.s + mark.sOffset
        const to = section.s + (lane.roadMarks[mi + 1]?.sOffset ?? Infinity)
        const points: number[] = []
        stations.forEach((s, k) => {
          if (s >= from - 1e-9 && s <= to + 1e-9) points.push(o[k * 2], o[k * 2 + 1])
        })
        if (points.length >= 4) {
          emitRoadMarkLines(lane.id, mark, points, out.marks)
        }
      })
    }
  })

  // 停止线信号（type="294"）：按 validity 或生效方向在对应车道横向绘制白色粗实线
  for (const sig of road.signals) {
    if (!sig.isStopLine) continue
    const section = road.laneSections[sectionIndexAt(road, sig.s)]
    if (!section) continue
    const spans = laneSpansAt(road, section, sig.s)
    const ids: number[] = []
    if (sig.validities.length) {
      for (const v of sig.validities) {
        const lo = Math.min(v.fromLane, v.toLane)
        const hi = Math.max(v.fromLane, v.toLane)
        for (const [id] of spans) if (id !== 0 && id >= lo && id <= hi) ids.push(id)
      }
    } else {
      const lanes = sig.orientation === '-' ? section.left : section.right
      for (const l of lanes) if (l.type === 'driving') ids.push(l.id)
    }
    let minT = Infinity
    let maxT = -Infinity
    for (const id of ids) {
      const sp = spans.get(id)
      if (!sp) continue
      minT = Math.min(minT, sp.inner, sp.outer)
      maxT = Math.max(maxT, sp.inner, sp.outer)
    }
    if (!Number.isFinite(minT) || !Number.isFinite(maxT) || maxT <= minT) continue
    const a = roadToWorld(road, sig.s, minT)
    const b = roadToWorld(road, sig.s, maxT)
    if (a && b) {
      out.marks.push({ type: 'solid', color: 'standard', width: 0.4, points: [a.x, a.y, b.x, b.y] })
    }
  }
}

/** 计算二维点集凸包（Andrew 单调链算法），返回扁平坐标数组 [x0, y0, …] */
const convexHull = (pts: [number, number][]): number[] => {
  if (pts.length < 3) return []
  const sorted = [...pts].sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]))
  const cross = (o: [number, number], a: [number, number], b: [number, number]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lower: [number, number][] = []
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop()
    }
    lower.push(p)
  }
  const upper: [number, number][] = []
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop()
    }
    upper.push(p)
  }
  lower.pop()
  upper.pop()
  return [...lower, ...upper].flatMap(([x, y]) => [x, y])
}

/**
 * 采样整张路网，生成渲染用的车道多边形与标线
 * @param network - 路网
 * @param step - 采样步长（米），默认 0.5
 * @returns 采样结果
 */
export const buildNetworkMesh = (network: RoadNetwork, step = 0.5): NetworkMesh => {
  const out: NetworkMesh = { lanes: [], marks: [], junctionAprons: [] }
  for (const road of network.roads) meshRoad(road, step, out)

  // 为紧凑城市交叉口（跨度 ≤ 80 m 且含 ≥ 2 条连接道）生成沥青底面凸包，消除路口四角露底
  const junctionPts = new Map<string, { roads: Set<string>; pts: [number, number][] }>()
  const roadToJunction = new Map(
    network.roads.filter((r) => r.junction !== '-1').map((r) => [r.id, r.junction]),
  )
  for (const lane of out.lanes) {
    const jId = roadToJunction.get(lane.roadId)
    if (!jId || lane.type !== 'driving') continue
    let entry = junctionPts.get(jId)
    if (!entry) {
      entry = { roads: new Set(), pts: [] }
      junctionPts.set(jId, entry)
    }
    entry.roads.add(lane.roadId)
    for (let k = 0; k < lane.polygon.length; k += 2) {
      entry.pts.push([lane.polygon[k], lane.polygon[k + 1]])
    }
  }
  for (const { roads, pts } of junctionPts.values()) {
    if (roads.size < 2 || pts.length < 6) continue
    let jMinX = Infinity
    let jMaxX = -Infinity
    let jMinY = Infinity
    let jMaxY = -Infinity
    for (const [x, y] of pts) {
      jMinX = Math.min(jMinX, x)
      jMaxX = Math.max(jMaxX, x)
      jMinY = Math.min(jMinY, y)
      jMaxY = Math.max(jMaxY, y)
    }
    if (Math.max(jMaxX - jMinX, jMaxY - jMinY) <= 80) {
      const hull = convexHull(pts)
      if (hull.length >= 6) out.junctionAprons?.push(hull)
    }
  }

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const lane of out.lanes) {
    for (let k = 0; k < lane.polygon.length; k += 2) {
      minX = Math.min(minX, lane.polygon[k])
      maxX = Math.max(maxX, lane.polygon[k])
      minY = Math.min(minY, lane.polygon[k + 1])
      maxY = Math.max(maxY, lane.polygon[k + 1])
    }
  }
  if (Number.isFinite(minX)) out.bounds = [minX, minY, maxX, maxY]
  return out
}

/**
 * 道路坐标 (s, t) 转世界坐标
 * @param road - 道路
 * @param s - 参考线 s 坐标
 * @param t - 横向偏移，左正右负
 * @returns 位姿（朝向为参考线方向）；道路无几何时返回 undefined
 */
export const roadToWorld = (road: Road, s: number, t: number): Pose | undefined => {
  const pose = evalReferenceLine(road, s)
  return pose && offsetPose(pose, t)
}

/**
 * 车道坐标转世界坐标：车道中心 + offset
 * @param road - 道路
 * @param laneId - 车道 id
 * @param s - 参考线 s 坐标
 * @param offset - 相对车道中心的横向偏移，左正右负
 * @returns 位姿（朝向为参考线方向）；车道不存在时返回 undefined
 */
export const laneToWorld = (
  road: Road,
  laneId: number,
  s: number,
  offset = 0,
): Pose | undefined => {
  const section = road.laneSections[sectionIndexAt(road, s)]
  const span = section && laneSpansAt(road, section, s).get(laneId)
  if (!span) return undefined
  return roadToWorld(road, s, (span.inner + span.outer) / 2 + offset)
}
