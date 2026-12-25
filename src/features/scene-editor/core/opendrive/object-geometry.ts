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
import { roadToWorld } from './lanes'
import type { ObjectOutline, Road, RoadObject } from './types'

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

  const defaultLength = obj.semantic === 'crosswalk' ? 3.5 : obj.semantic === 'roadMark' ? 3 : 6
  const defaultWidth = obj.semantic === 'crosswalk' ? 7 : obj.semantic === 'roadMark' ? 1.5 : 1.8
  let length = obj.length > 0 ? obj.length : defaultLength
  let width = obj.width > 0 ? obj.width : defaultWidth
  let centerU = 0
  let centerV = 0
  let localOutlines: ResolvedObjectOutline[] | undefined

  const rawOutlines: readonly ObjectOutline[] =
    obj.outlines ??
    (obj.outline?.length ? [{ closed: true, outer: true, corners: obj.outline }] : [])

  if (rawOutlines.length > 0) {
    const resolved: ResolvedObjectOutline[] = []
    let minU = Infinity
    let maxU = -Infinity
    let minV = Infinity
    let maxV = -Infinity

    for (const outline of rawOutlines) {
      const localPts: number[] = []
      const worldPts: number[] = []

      for (const c of outline.corners) {
        let u: number
        let v: number
        let wx: number
        let wy: number
        if (c.kind === 'local') {
          u = c.u
          v = c.v
          wx = pose.x + u * cos - v * sin
          wy = pose.y + u * sin + v * cos
        } else {
          const wp = roadToWorld(road, c.s, c.t)
          if (!wp) continue
          wx = wp.x
          wy = wp.y
          const dx = wx - pose.x
          const dy = wy - pose.y
          u = dx * cos + dy * sin
          v = -dx * sin + dy * cos
        }
        localPts.push(u, v)
        worldPts.push(wx, wy)
        minU = Math.min(minU, u)
        maxU = Math.max(maxU, u)
        minV = Math.min(minV, v)
        maxV = Math.max(maxV, v)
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
  }
}

/** 斑马线条纹排布结果（均在物体局部坐标系 (u, v) 下） */
export interface CrosswalkLayout {
  /** 排布框中心 u */
  originU: number
  /** 排布框中心 v */
  originV: number
  /** 长轴（条纹重复排列方向）相对局部 u 轴的夹角（弧度，范围 (-π/2, π/2]） */
  angleRad: number
  /** 长轴总跨度（条纹重复方向，m） */
  repeatSpan: number
  /** 短轴总跨度（单根条纹长度，m） */
  stripeLength: number
  /** 有效单条纹宽度（m） */
  stripeWidth: number
  /** 有效条纹间距（m） */
  stripeGap: number
  /** 条纹中心距（stripeWidth + stripeGap，m） */
  pitch: number
  /** 条纹根数 */
  count: number
  /** 首根条纹沿长轴相对中心的起始偏移（m） */
  start: number
}

interface Pt2D {
  u: number
  v: number
}

const cross2D = (o: Pt2D, a: Pt2D, b: Pt2D): number =>
  (a.u - o.u) * (b.v - o.v) - (a.v - o.v) * (b.u - o.u)

/** 计算平面点集的二维凸包（Monotone Chain，逆时针顺序） */
const convexHull2D = (pts: readonly Pt2D[]): Pt2D[] => {
  if (pts.length <= 2) return [...pts]
  const sorted = [...pts].sort((a, b) => (a.u !== b.u ? a.u - b.u : a.v - b.v))
  const lower: Pt2D[] = []
  for (const p of sorted) {
    while (lower.length >= 2 && cross2D(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop()
    }
    lower.push(p)
  }
  const upper: Pt2D[] = []
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i]
    while (upper.length >= 2 && cross2D(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop()
    }
    upper.push(p)
  }
  lower.pop()
  upper.pop()
  return lower.concat(upper)
}

/** 将无向轴角归一化到 (-π/2, π/2] */
const normalizeAxisAngle = (rad: number): number => {
  let a = rad % Math.PI
  if (a <= -Math.PI / 2) a += Math.PI
  if (a > Math.PI / 2) a -= Math.PI
  return Math.abs(a) < 1e-9 ? 0 : a
}

/** 从闭合多边形轮廓求最小面积外接矩形，并返回长轴朝向与长/短轴跨度 */
const outlineLongAxisBox = (
  outlines: readonly ResolvedObjectOutline[],
): {
  originU: number
  originV: number
  angleRad: number
  repeatSpan: number
  stripeLength: number
} | null => {
  const outerClosed = outlines.filter((o) => o.closed && o.outer)
  const source = outerClosed.length > 0 ? outerClosed : outlines.filter((o) => o.closed)
  const pts: Pt2D[] = []
  for (const o of source) {
    for (let i = 0; i + 1 < o.points.length; i += 2) {
      pts.push({ u: o.points[i], v: o.points[i + 1] })
    }
  }
  const hull = convexHull2D(pts)
  if (hull.length < 3) return null

  let best:
    | {
        theta: number
        cos: number
        sin: number
        min1: number
        max1: number
        min2: number
        max2: number
        span1: number
        span2: number
        area: number
      }
    | undefined

  for (let i = 0; i < hull.length; i++) {
    const cur = hull[i]
    const next = hull[(i + 1) % hull.length]
    const du = next.u - cur.u
    const dv = next.v - cur.v
    const edgeLen = Math.hypot(du, dv)
    if (edgeLen < 1e-9) continue
    const cos = du / edgeLen
    const sin = dv / edgeLen
    let min1 = Infinity
    let max1 = -Infinity
    let min2 = Infinity
    let max2 = -Infinity
    for (const p of hull) {
      const p1 = p.u * cos + p.v * sin
      const p2 = -p.u * sin + p.v * cos
      if (p1 < min1) min1 = p1
      if (p1 > max1) max1 = p1
      if (p2 < min2) min2 = p2
      if (p2 > max2) max2 = p2
    }
    const span1 = max1 - min1
    const span2 = max2 - min2
    const area = span1 * span2
    if (!best || area < best.area - 1e-9) {
      best = { theta: Math.atan2(dv, du), cos, sin, min1, max1, min2, max2, span1, span2, area }
    }
  }

  if (!best || Math.max(best.span1, best.span2) < 1e-4) return null

  const c1 = (best.min1 + best.max1) / 2
  const c2 = (best.min2 + best.max2) / 2
  const originU = c1 * best.cos - c2 * best.sin
  const originV = c1 * best.sin + c2 * best.cos
  if (best.span1 > best.span2 + 1e-9) {
    return {
      originU,
      originV,
      angleRad: normalizeAxisAngle(best.theta),
      repeatSpan: best.span1,
      stripeLength: best.span2,
    }
  }
  return {
    originU,
    originV,
    angleRad: normalizeAxisAngle(best.theta + Math.PI / 2),
    repeatSpan: best.span2,
    stripeLength: best.span1,
  }
}

/**
 * 计算斑马线条纹排布：遵循现实/esmini 语义，条纹始终沿长轴均匀重复排列、单根条纹沿短轴延伸。
 * 当物体带有闭合 `<outline>` 时，按轮廓的最小面积外接矩形确定真实长轴方向与尺寸。
 * @param params - 局部尺寸、中心、轮廓与条纹参数
 * @returns 局部坐标系下的斑马线排布结果
 */
export const computeCrosswalkLayout = (params: {
  length: number
  width: number
  centerU: number
  centerV: number
  localOutlines?: readonly ResolvedObjectOutline[]
  stripeWidth: number
  stripeGap: number
}): CrosswalkLayout => {
  const { length, width, centerU, centerV, localOutlines, stripeWidth, stripeGap } = params
  const obb = localOutlines?.length ? outlineLongAxisBox(localOutlines) : null

  const originU = obb ? obb.originU : centerU
  const originV = obb ? obb.originV : centerV
  const uIsLong = length > width
  const angleRad = obb ? obb.angleRad : uIsLong ? 0 : Math.PI / 2
  const repeatSpan = obb ? obb.repeatSpan : uIsLong ? length : width
  const stripeLength = obb ? obb.stripeLength : uIsLong ? width : length

  const sw = Math.max(0.1, stripeWidth)
  const sg = Math.max(0.05, stripeGap)
  const pitch = sw + sg
  const count = Math.max(1, Math.floor((repeatSpan + sg) / pitch))
  const totalSpan = count * sw + (count - 1) * sg

  return {
    originU,
    originV,
    angleRad,
    repeatSpan,
    stripeLength,
    stripeWidth: sw,
    stripeGap: sg,
    pitch,
    count,
    start: -totalSpan / 2,
  }
}
