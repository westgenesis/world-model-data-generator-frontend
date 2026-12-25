/**
 * 斑马线条纹排布计算（物体局部坐标系 (u, v)）：
 * - 闭合 `<outline>` 多边形：按最小面积外接矩形确定长轴重复方向与短轴条纹长度；
 * - 2 顶点参考边 `<outline>` + `<markings><marking>`：沿参考边偏转角对齐方向，
 *   保持“长轴重复、短轴为条纹长度”并应用起止缩进，避免导出侧宽长反转导致 90° 错绘；
 * - 纯矩形：按 max(length, width) 确定长轴方向。
 */
import type { ResolvedMarkingEdge, ResolvedObjectOutline } from './object-geometry'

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
 * - 携带闭合 `<outline>` 时，按轮廓的最小面积外接矩形确定真实长轴方向与尺寸；
 * - 携带 2 顶点参考边 `<outline>` + `<marking>` 时，沿参考边精确偏转角确定长/短轴方向，并应用起止缩进。
 * @param params - 局部尺寸、中心、轮廓、参考边与条纹参数
 * @returns 局部坐标系下的斑马线排布结果
 */
export const computeCrosswalkLayout = (params: {
  length: number
  width: number
  centerU: number
  centerV: number
  localOutlines?: readonly ResolvedObjectOutline[]
  markingEdge?: ResolvedMarkingEdge
  stripeWidth: number
  stripeGap: number
}): CrosswalkLayout => {
  const { length, width, centerU, centerV, localOutlines, markingEdge, stripeWidth, stripeGap } =
    params
  const sw = Math.max(0.1, stripeWidth)
  const sg = Math.max(0.05, stripeGap)
  const obb = localOutlines?.length ? outlineLongAxisBox(localOutlines) : null

  let originU = centerU
  let originV = centerV
  let angleRad: number
  let repeatSpan: number
  let stripeLength: number

  if (obb) {
    originU = obb.originU
    originV = obb.originV
    angleRad = obb.angleRad
    repeatSpan = obb.repeatSpan
    stripeLength = obb.stripeLength
  } else if (markingEdge) {
    const edgeIsLong = markingEdge.edgeLength >= markingEdge.markingWidth
    const rawAxisAngle = edgeIsLong ? markingEdge.angleRad : markingEdge.angleRad + Math.PI / 2
    const fullSpan = edgeIsLong ? markingEdge.edgeLength : markingEdge.markingWidth
    const trim = markingEdge.startOffset + markingEdge.stopOffset
    const usableTrim = trim > 0 && fullSpan - trim >= sw ? trim : 0
    const shift =
      usableTrim > 0 && edgeIsLong ? (markingEdge.startOffset - markingEdge.stopOffset) / 2 : 0
    originU = markingEdge.centerU + shift * Math.cos(rawAxisAngle)
    originV = markingEdge.centerV + shift * Math.sin(rawAxisAngle)
    angleRad = normalizeAxisAngle(rawAxisAngle)
    repeatSpan = fullSpan - usableTrim
    stripeLength = edgeIsLong ? markingEdge.markingWidth : markingEdge.edgeLength
  } else {
    const uIsLong = length > width
    angleRad = uIsLong ? 0 : Math.PI / 2
    repeatSpan = uIsLong ? length : width
    stripeLength = uIsLong ? width : length
  }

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
