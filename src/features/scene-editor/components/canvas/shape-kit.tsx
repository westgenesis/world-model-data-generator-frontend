import type { ReactNode } from 'react'
import { Circle, Ellipse, Line, Rect } from 'react-konva'
import type { CanvasColors } from './palette'

/** 归一化坐标 [u, v]：u 沿车长（-0.5 车尾 → 0.5 车头），v 沿车宽（-0.5 → 0.5） */
export type UV = [number, number]

/** 绘制目标物轮廓所需的上下文 */
export interface ShapeContext {
  /** 包围盒中心的 x（相对参考点） */
  cx: number
  /** 包围盒长、宽（米） */
  L: number
  W: number
  colors: CanvasColors
  /** 主体颜色 */
  body: string
  /** 一个屏幕像素对应的世界长度（米） */
  px: number
}

/**
 * 创建一组按包围盒归一化坐标绘图的辅助函数（支持阴影、高光玻璃、轮拱、车灯与警示条纹）
 * @param ctx - 绘制上下文
 * @returns 绘图辅助函数
 */
export const createShapeKit = (ctx: ShapeContext) => {
  const { cx, L, W, colors, body } = ctx
  const outline = {
    stroke: colors.chassisStroke,
    strokeWidth: 1,
    strokeScaleEnabled: false,
    perfectDrawEnabled: false,
  }
  const lightOutline = {
    stroke: colors.white,
    strokeWidth: 0.9,
    strokeScaleEnabled: false,
    opacity: 0.7,
    perfectDrawEnabled: false,
  }

  /** 归一化矩形 */
  const rect = (
    key: string,
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    fill: string,
    extra: object = {},
  ) => (
    <Rect
      key={key}
      x={cx + u0 * L}
      y={v0 * W}
      width={(u1 - u0) * L}
      height={(v1 - v0) * W}
      fill={fill}
      perfectDrawEnabled={false}
      {...extra}
    />
  )

  /** 归一化多边形 */
  const poly = (key: string, pts: UV[], fill: string, extra: object = {}) => (
    <Line
      key={key}
      closed
      points={pts.flatMap(([u, v]) => [cx + u * L, v * W])}
      fill={fill}
      perfectDrawEnabled={false}
      {...extra}
    />
  )

  /** 归一化折线（描边） */
  const stroke = (key: string, pts: UV[], color: string, extra: object = {}) => (
    <Line
      key={key}
      points={pts.flatMap(([u, v]) => [cx + u * L, v * W])}
      stroke={color}
      strokeWidth={1}
      strokeScaleEnabled={false}
      perfectDrawEnabled={false}
      {...extra}
    />
  )

  /** 左右对称的一对矩形（v0 < v1，均为正值） */
  const pair = (
    key: string,
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    fill: string,
    extra: object = {},
  ) => [
    rect(`${key}-l`, u0, u1, v0, v1, fill, extra),
    rect(`${key}-r`, u0, u1, -v1, -v0, fill, extra),
  ]

  /** 圆（圆心为归一化坐标，半径为米） */
  const circle = (
    key: string,
    u: number,
    v: number,
    r: number,
    fill: string,
    extra: object = {},
  ) => (
    <Circle
      key={key}
      x={cx + u * L}
      y={v * W}
      radius={r}
      fill={fill}
      perfectDrawEnabled={false}
      {...extra}
    />
  )

  /** 椭圆（中心为归一化坐标，半径为米） */
  const ellipse = (
    key: string,
    u: number,
    v: number,
    rx: number,
    ry: number,
    fill: string,
    extra: object = {},
  ) => (
    <Ellipse
      key={key}
      x={cx + u * L}
      y={v * W}
      radiusX={rx}
      radiusY={ry}
      fill={fill}
      perfectDrawEnabled={false}
      {...extra}
    />
  )

  /** 接地阴影：轻微向右下偏移并略微外扩，赋予俯视图真实的贴地立体感 */
  const shadow = (
    key: string,
    u0 = -0.5,
    u1 = 0.5,
    v0 = -0.5,
    v1 = 0.5,
    cornerRadius = Math.min(L, W) * 0.22,
  ) => {
    const padX = Math.min(0.14, L * 0.03)
    const padY = Math.min(0.14, W * 0.05)
    const shiftX = Math.min(0.16, L * 0.025)
    const shiftY = -Math.min(0.18, W * 0.06)
    return (
      <Rect
        key={key}
        x={cx + u0 * L - padX + shiftX}
        y={v0 * W - padY + shiftY}
        width={(u1 - u0) * L + padX * 2}
        height={(v1 - v0) * W + padY * 2}
        cornerRadius={cornerRadius}
        fill={colors.shadow}
        perfectDrawEnabled={false}
      />
    )
  }

  /** 车身主体：前后圆角不同（Konva 圆角顺序为 左上、右上、右下、左下，x 正向为车头） */
  const hull = (key: string, u0: number, u1: number, rear: number, front: number, fill = body) => {
    const limit = Math.min(((u1 - u0) * L) / 2, W / 2)
    const r = Math.min(rear, limit)
    const f = Math.min(front, limit)
    return rect(key, u0, u1, -0.5, 0.5, fill, { cornerRadius: [r, f, f, r], ...outline })
  }

  /** 外露车轮/轮拱（在车身略外侧微露轮胎边缘，增强仿真车辆真实感） */
  const wheels = (us: number[], wheelLen = 0.72, stickOut = 0.05): ReactNode[] => {
    const halfU = Math.min(0.14, wheelLen / (2 * Math.max(L, 0.5)))
    const outV = 0.5 + stickOut / Math.max(W, 0.3)
    return us.flatMap((u, i) =>
      pair(`wheel-${i}`, u - halfU, u + halfU, 0.45, outV, colors.tire, {
        cornerRadius: Math.min(0.08, wheelLen * 0.12),
      }),
    )
  }

  /** 汽车风挡玻璃：深色镀膜底 + 斜向天空反光高光带 */
  const glass = (key: string, pts: UV[]): ReactNode[] => {
    if (pts.length < 4) return [poly(key, pts, colors.glass)]
    const [p0, p1, p2, p3] = pts
    // 取风挡上沿 28% 处的斜切高光条，模拟日光反射
    const lerpPt = (a: UV, b: UV, t: number): UV => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
    ]
    const sheen: UV[] = [
      lerpPt(p0, p1, 0.12),
      lerpPt(p0, p1, 0.46),
      lerpPt(p3, p2, 0.32),
      lerpPt(p3, p2, 0.06),
    ]
    return [poly(key, pts, colors.glass), poly(`${key}-sheen`, sheen, colors.glassHighlight)]
  }

  /** 前大灯（含柔和暖色前照光锥）与尾灯 */
  const lights = (u = 0.462, withBeam = true): ReactNode[] => {
    const beamLen = Math.min(0.42, 1.4 / Math.max(L, 1))
    return [
      ...(withBeam
        ? [
            poly(
              'beam-l',
              [
                [0.495, 0.25],
                [0.495, 0.43],
                [0.5 + beamLen, 0.54],
                [0.5 + beamLen, 0.16],
              ],
              colors.headlightBeam,
            ),
            poly(
              'beam-r',
              [
                [0.495, -0.25],
                [0.495, -0.43],
                [0.5 + beamLen, -0.54],
                [0.5 + beamLen, -0.16],
              ],
              colors.headlightBeam,
            ),
          ]
        : []),
      ...pair('hl', u, 0.496, 0.24, 0.43, colors.headlight, { cornerRadius: W * 0.03 }),
      ...pair('tl', -0.496, -0.466, 0.23, 0.44, colors.taillight, { cornerRadius: W * 0.025 }),
    ]
  }

  /** 后视镜（含镜柄与流线型镜壳） */
  const mirrors = (u: number): ReactNode[] =>
    [1, -1].flatMap((side) => [
      stroke(
        `mirror-stalk-${side}`,
        [
          [u, side * 0.46],
          [u - 0.01, side * (0.5 + 0.09 / W)],
        ],
        colors.tire,
        { strokeWidth: 1.5 },
      ),
      ellipse(
        `mirror-${side}`,
        u - 0.012,
        side * (0.5 + 0.1 / W),
        Math.min(0.032 * L, 0.14),
        Math.min(0.068 * W, 0.12),
        body,
        outline,
      ),
    ])

  /** 车顶警灯条（中心 u，深色底座 + 红蓝/双黄灯罩 + 中心白闪 + 柔光晕） */
  const lightbar = (
    u: number,
    left: string = colors.siren,
    right: string = colors.sirenBlue,
  ): ReactNode[] => {
    const half = Math.min(0.14, 0.036 * L) / L
    const glowR = Math.min(0.65, W * 0.36)
    return [
      circle('bar-glow-l', u, 0.22, glowR, left, { opacity: 0.22 }),
      circle('bar-glow-r', u, -0.22, glowR, right, { opacity: 0.22 }),
      rect('bar-base', u - half * 1.15, u + half * 1.15, -0.4, 0.4, colors.tire, {
        cornerRadius: 0.05,
      }),
      rect('bar-l', u - half, u + half, 0.06, 0.38, left, { cornerRadius: 0.04 }),
      rect('bar-r', u - half, u + half, -0.38, -0.06, right, { cornerRadius: 0.04 }),
      rect('bar-mid', u - half * 0.85, u + half * 0.85, -0.06, 0.06, colors.white, {
        opacity: 0.92,
      }),
    ]
  }

  /** 警示交替色带（用于救护车、道路救援、施工车与护栏） */
  const stripes = (
    key: string,
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    c1: string,
    c2: string,
    count: number,
  ): ReactNode[] =>
    Array.from({ length: count }, (_, i) => {
      const a = v0 + ((v1 - v0) * i) / count
      const b = v0 + ((v1 - v0) * (i + 1)) / count
      return rect(`${key}-${i}`, u0, u1, a, b, i % 2 === 0 ? c1 : c2)
    })

  return {
    outline,
    lightOutline,
    rect,
    poly,
    stroke,
    pair,
    circle,
    ellipse,
    shadow,
    hull,
    wheels,
    glass,
    lights,
    mirrors,
    lightbar,
    stripes,
  }
}

/** 绘图辅助函数集合 */
export type ShapeKit = ReturnType<typeof createShapeKit>
