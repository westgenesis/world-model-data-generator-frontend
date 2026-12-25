/**
 * OpenDRIVE 道路物体（<objects><object>）几何解析：
 * 严格遵循 ASAM OpenDRIVE 1.4–1.8 规范将 <object> 及其 <outline>/<outlines>
 * （<cornerLocal> 与 <cornerRoad>）转换到物体局部坐标系与世界坐标系。
 *
 * 规范要点：
 * - 物体原点位于道路参考线 (s, t) 处的世界坐标 (pose.x, pose.y)，参考线切线角为 pose.hdg；
 * - 物体局部坐标系 (u, v) 相对道路参考线切线旋转 object/@hdg（逆时针为正，弧度），
 *   即世界航向 worldHdg = pose.hdg + object.hdg；
 * - <cornerLocal u v> 为物体局部坐标系下的刚体顶点，世界坐标为：
 *     x = pose.x + u * cos(worldHdg) - v * sin(worldHdg)
 *     y = pose.y + u * sin(worldHdg) + v * cos(worldHdg)
 * - <cornerRoad s t> 直接定义在道路坐标系 (s, t) 中，不随 object/@hdg 旋转。
 */
import { roadToWorld, sampleStations } from './lanes'
import type { ObjectOutline, ObjectOutlineCorner, ObjectRepeat, Road, RoadObject } from './types'

/** 解析后的单条物体轮廓（同时提供物体局部坐标与世界坐标） */
export interface ResolvedObjectOutline {
  /** 物体局部坐标系 (u, v) 下的扁平顶点 [u0, v0, u1, v1, …] */
  points: number[]
  /** 世界坐标系 (x, y) 下的扁平顶点 [x0, y0, x1, y1, …] */
  worldPoints: number[]
  /** 是否闭合多边形 */
  closed: boolean
  /** 是否外轮廓（false 表示内孔） */
  outer: boolean
}

/** 2 点参考边标线几何（对应 OpenDRIVE 2 顶点 <outline> + <markings><marking>） */
export interface ResolvedMarkingEdge {
  /** 参考边中点（物体局部坐标 u, v） */
  centerU: number
  centerV: number
  /** 参考边相对物体局部 u 轴的偏转角（弧度） */
  angleRad: number
  /** 参考边长度（m） */
  edgeLength: number
  /** 垂直于参考边的标线宽（来自 marking/@width 或 object/@width，m） */
  markingWidth: number
  /** 起点缩进（m） */
  startOffset: number
  /** 终点缩进（m） */
  stopOffset: number
}

/** 物体解析后的几何与位姿 */
export interface ResolvedRoadObjectGeometry {
  /** 物体参考原点 (s, t) 对应的世界坐标 x */
  x: number
  /** 物体参考原点 (s, t) 对应的世界坐标 y */
  y: number
  /** 道路参考线在 s 处的切线方向（弧度） */
  refHdg: number
  /** 物体世界坐标系航向 = refHdg + object.hdg（弧度） */
  hdg: number
  /** 有效局部尺寸（存在 outline 时由全部轮廓包围盒算出） */
  length: number
  width: number
  /** 有效局部包围盒中心偏移（无 outline 时为 0） */
  centerU: number
  centerV: number
  /** 包围盒中心的世界坐标（用于画布聚焦居中） */
  centerX: number
  centerY: number
  /** 全部解析后的轮廓列表（无 outline 时为 undefined） */
  localOutlines?: ResolvedObjectOutline[]
  /** 首个轮廓的局部顶点（兼容字段） */
  localPolygon?: number[]
  /** 斑马线 2 点参考边与标线宽度信息（存在 2 点 <outline> + <marking> 时生效） */
  markingEdge?: ResolvedMarkingEdge
}

/**
 * 将物体局部坐标 (u, v) 按原点与世界航向转换到世界坐标 (x, y)
 * @param originX - 物体原点世界坐标 x
 * @param originY - 物体原点世界坐标 y
 * @param worldHdg - 物体世界航向（refHdg + object.hdg，弧度）
 * @param u - 局部 u 坐标
 * @param v - 局部 v 坐标
 * @returns 世界坐标
 */
export const localCornerToWorld = (
  originX: number,
  originY: number,
  worldHdg: number,
  u: number,
  v: number,
): { x: number; y: number } => {
  const cos = Math.cos(worldHdg)
  const sin = Math.sin(worldHdg)
  return {
    x: originX + u * cos - v * sin,
    y: originY + u * sin + v * cos,
  }
}

/**
 * 将世界坐标 (wx, wy) 投影到物体局部坐标系 (u, v)
 * @param originX - 物体原点世界坐标 x
 * @param originY - 物体原点世界坐标 y
 * @param worldHdg - 物体世界航向（弧度）
 * @param wx - 世界坐标 x
 * @param wy - 世界坐标 y
 * @returns 局部坐标 (u, v)
 */
export const worldToLocalCorner = (
  originX: number,
  originY: number,
  worldHdg: number,
  wx: number,
  wy: number,
): { u: number; v: number } => {
  const cos = Math.cos(worldHdg)
  const sin = Math.sin(worldHdg)
  const dx = wx - originX
  const dy = wy - originY
  return {
    u: dx * cos + dy * sin,
    v: -dx * sin + dy * cos,
  }
}

/** 将单个轮廓角点转换到物体局部坐标与世界坐标 */
const resolveCorner = (
  road: Road,
  pose: { x: number; y: number },
  cos: number,
  sin: number,
  c: ObjectOutlineCorner,
): { u: number; v: number; wx: number; wy: number } | undefined => {
  if (c.kind === 'local') {
    return {
      u: c.u,
      v: c.v,
      wx: pose.x + c.u * cos - c.v * sin,
      wy: pose.y + c.u * sin + c.v * cos,
    }
  }
  const wp = roadToWorld(road, c.s, c.t)
  if (!wp) return undefined
  const dx = wp.x - pose.x
  const dy = wp.y - pose.y
  return {
    u: dx * cos + dy * sin,
    v: -dx * sin + dy * cos,
    wx: wp.x,
    wy: wp.y,
  }
}

/** 从斑马线的 2 顶点参考边 <outline> 与 <markings><marking> 提取参考边几何 */
const extractCrosswalkMarkingEdge = (
  road: Road,
  obj: RoadObject,
  rawOutlines: readonly ObjectOutline[],
  pose: { x: number; y: number },
  cos: number,
  sin: number,
  defaultWidth: number,
): ResolvedMarkingEdge | undefined => {
  if (obj.semantic !== 'crosswalk' || rawOutlines.some((o) => o.closed && o.corners.length >= 3)) {
    return undefined
  }
  const primaryMarking =
    obj.markings?.find((m) => (m.cornerRefs?.length ?? 0) >= 2) ?? obj.markings?.[0]
  let pair: [ObjectOutlineCorner, ObjectOutlineCorner] | undefined
  if (primaryMarking?.cornerRefs && primaryMarking.cornerRefs.length >= 2) {
    const [ref0, ref1] = primaryMarking.cornerRefs
    for (const outline of rawOutlines) {
      const c0 = outline.corners.find((c) => c.id === ref0)
      const c1 = outline.corners.find((c) => c.id === ref1)
      if (c0 && c1 && c0 !== c1) {
        pair = [c0, c1]
        break
      }
    }
  }
  if (!pair) {
    const seg = rawOutlines.find((o) => o.corners.length === 2)
    if (seg) pair = [seg.corners[0], seg.corners[1]]
  }
  if (!pair) return undefined
  const p0 = resolveCorner(road, pose, cos, sin, pair[0])
  const p1 = resolveCorner(road, pose, cos, sin, pair[1])
  if (!p0 || !p1) return undefined
  const du = p1.u - p0.u
  const dv = p1.v - p0.v
  const edgeLength = Math.hypot(du, dv)
  if (edgeLength < 1e-4) return undefined
  return {
    centerU: (p0.u + p1.u) / 2,
    centerV: (p0.v + p1.v) / 2,
    angleRad: Math.atan2(dv, du),
    edgeLength,
    markingWidth: primaryMarking?.width ?? (obj.width > 0 ? obj.width : defaultWidth),
    startOffset: primaryMarking?.startOffset ?? 0,
    stopOffset: primaryMarking?.stopOffset ?? 0,
  }
}

/**
 * 按 OpenDRIVE 规范解析单个道路物体的位姿、尺寸与全部多边形轮廓
 * @param road - 所属道路
 * @param obj - 道路物体
 * @returns 解析结果；道路缺少参考线几何时返回 undefined
 */
export const resolveRoadObjectGeometry = (
  road: Road,
  obj: RoadObject,
): ResolvedRoadObjectGeometry | undefined => {
  const pose = roadToWorld(road, obj.s, obj.t)
  if (!pose) return undefined

  const refHdg = pose.hdg
  const worldHdg = refHdg + obj.hdg
  const cos = Math.cos(worldHdg)
  const sin = Math.sin(worldHdg)

  const radiusDia = obj.radius && obj.radius > 0 ? obj.radius * 2 : 0
  const defaultLength = obj.semantic === 'crosswalk' ? 3.5 : obj.semantic === 'roadMark' ? 3 : 6
  const defaultWidth = obj.semantic === 'crosswalk' ? 7 : obj.semantic === 'roadMark' ? 1.5 : 1.8
  let length = obj.length > 0 ? obj.length : radiusDia > 0 ? radiusDia : defaultLength
  let width = obj.width > 0 ? obj.width : radiusDia > 0 ? radiusDia : defaultWidth
  let centerU = 0
  let centerV = 0
  let localOutlines: ResolvedObjectOutline[] | undefined

  const rawOutlines: readonly ObjectOutline[] =
    obj.outlines ??
    (obj.outline?.length
      ? [{ closed: obj.outline.length >= 3, outer: true, corners: obj.outline }]
      : [])

  const markingEdge = extractCrosswalkMarkingEdge(
    road,
    obj,
    rawOutlines,
    pose,
    cos,
    sin,
    defaultWidth,
  )

  if (markingEdge) {
    length = Math.max(0.2, markingEdge.edgeLength)
    width = Math.max(0.2, markingEdge.markingWidth)
    centerU = markingEdge.centerU
    centerV = markingEdge.centerV
  } else if (rawOutlines.length > 0) {
    const resolved: ResolvedObjectOutline[] = []
    let minU = Infinity
    let maxU = -Infinity
    let minV = Infinity
    let maxV = -Infinity

    for (const outline of rawOutlines) {
      const localPts: number[] = []
      const worldPts: number[] = []

      for (const c of outline.corners) {
        const pt = resolveCorner(road, pose, cos, sin, c)
        if (!pt) continue
        localPts.push(pt.u, pt.v)
        worldPts.push(pt.wx, pt.wy)
        minU = Math.min(minU, pt.u)
        maxU = Math.max(maxU, pt.u)
        minV = Math.min(minV, pt.v)
        maxV = Math.max(maxV, pt.v)
      }

      const minCoords = outline.closed ? 6 : 4
      if (localPts.length >= minCoords) {
        resolved.push({
          points: localPts,
          worldPoints: worldPts,
          closed: outline.closed,
          outer: outline.outer,
        })
      }
    }

    if (resolved.length > 0 && Number.isFinite(minU)) {
      localOutlines = resolved
      length = Math.max(0.2, maxU - minU)
      width = Math.max(0.2, maxV - minV)
      centerU = (minU + maxU) / 2
      centerV = (minV + maxV) / 2
    }
  }

  return {
    x: pose.x,
    y: pose.y,
    refHdg,
    hdg: worldHdg,
    length,
    width,
    centerU,
    centerV,
    centerX: pose.x + centerU * cos - centerV * sin,
    centerY: pose.y + centerU * sin + centerV * cos,
    localOutlines,
    localPolygon: localOutlines?.[0]?.points,
    markingEdge,
  }
}

/** 展开后的重复道路物体实例（离散布置或连续带状护栏/隔音墙） */
export type ResolvedRepeatInstance =
  | {
      kind: 'discrete'
      x: number
      y: number
      hdg: number
      length: number
      width: number
      height: number
    }
  | {
      kind: 'continuous'
      /** 世界坐标系闭合多边形 [x0, y0, x1, y1, …] */
      polygon: number[]
      /** 中心线采样点 [x0, y0, …] */
      centerLine: number[]
      width: number
      height: number
    }

const lerp = (a: number, b: number, r: number) => a + (b - a) * r

/**
 * 按 OpenDRIVE 规范展开单个 <object> 下的全部 <repeat> 子节点：
 * - distance > 0：沿 [s, s + length] 等距放置离散副本（如行道树、路灯、立柱）
 * - distance === 0：沿 [s, s + length] 采样生成连续带状几何（如护栏、栏杆、隔音墙）
 * @param road - 所属道路
 * @param obj - 道路物体
 * @returns 展开实例列表
 */
export const expandRoadObjectRepeats = (road: Road, obj: RoadObject): ResolvedRepeatInstance[] => {
  if (!obj.repeats?.length) return []
  const out: ResolvedRepeatInstance[] = []
  const baseL = obj.length > 0 ? obj.length : obj.radius ? obj.radius * 2 : 1
  const baseW = obj.width > 0 ? obj.width : obj.radius ? obj.radius * 2 : 0.4
  const baseH = obj.height > 0 ? obj.height : 1

  const evalRepeat = (r: ObjectRepeat) => {
    const sStart = Math.max(0, r.s)
    const sEnd = Math.min(road.length, r.s + r.length)
    const span = sEnd - sStart
    if (span <= 1e-4) return

    const w0 = r.widthStart ?? (r.radiusStart ? r.radiusStart * 2 : baseW)
    const w1 = r.widthEnd ?? (r.radiusEnd ? r.radiusEnd * 2 : w0)
    const l0 = r.lengthStart ?? (r.radiusStart ? r.radiusStart * 2 : baseL)
    const l1 = r.lengthEnd ?? (r.radiusEnd ? r.radiusEnd * 2 : l0)
    const h0 = r.heightStart ?? baseH
    const h1 = r.heightEnd ?? h0

    if (r.distance > 1e-4) {
      // 限制单条 repeat 最大实例数，防止恶意超大文件拖垮渲染
      const count = Math.min(200, Math.floor(span / r.distance) + 1)
      for (let i = 0; i < count; i++) {
        const s = Math.min(sEnd, sStart + i * r.distance)
        const ratio = span > 0 ? (s - sStart) / span : 0
        const t = lerp(r.tStart, r.tEnd, ratio)
        const pose = roadToWorld(road, s, t)
        if (!pose) continue
        out.push({
          kind: 'discrete',
          x: pose.x,
          y: pose.y,
          hdg: pose.hdg + obj.hdg,
          length: Math.max(0.1, lerp(l0, l1, ratio)),
          width: Math.max(0.1, lerp(w0, w1, ratio)),
          height: Math.max(0.01, lerp(h0, h1, ratio)),
        })
      }
      return
    }

    // distance === 0：连续拉伸物体（护栏/隔音墙/栏杆等）
    const stations = sampleStations(road, sStart, sEnd, Math.max(1, span / 80))
    const leftPts: number[] = []
    const rightPts: number[] = []
    const centerLine: number[] = []
    for (const s of stations) {
      const ratio = span > 0 ? (s - sStart) / span : 0
      const t = lerp(r.tStart, r.tEnd, ratio)
      const halfW = Math.max(0.08, lerp(w0, w1, ratio) / 2)
      const c = roadToWorld(road, s, t)
      const lp = roadToWorld(road, s, t + halfW)
      const rp = roadToWorld(road, s, t - halfW)
      if (!c || !lp || !rp) continue
      centerLine.push(c.x, c.y)
      leftPts.push(lp.x, lp.y)
      rightPts.push(rp.x, rp.y)
    }
    if (leftPts.length >= 4) {
      const revRight: number[] = []
      for (let k = rightPts.length - 2; k >= 0; k -= 2) revRight.push(rightPts[k], rightPts[k + 1])
      out.push({
        kind: 'continuous',
        polygon: [...leftPts, ...revRight],
        centerLine,
        width: (w0 + w1) / 2,
        height: (h0 + h1) / 2,
      })
    }
  }

  for (const r of obj.repeats) evalRepeat(r)
  return out
}

export { type CrosswalkLayout, computeCrosswalkLayout } from './crosswalk-layout'
