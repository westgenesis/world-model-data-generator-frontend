import type { ReactNode } from 'react'
import type { ShapeVariant } from './entity-variant'
import type { ShapeContext, ShapeKit } from './shape-kit'

type Parts = (kit: ShapeKit, ctx: ShapeContext) => ReactNode[]

const repeat = (length: number, step: number, min = 2) => Math.max(min, Math.round(length / step))

/** 道路设施与建筑的真实俯视轮廓（杆、路灯、龙门架、建筑、停车位、交通岛、通用块） */
const FACILITY_PARTS: Partial<Record<ShapeVariant, Parts>> = {
  pole: (k, { L, W, colors }) => {
    const min = Math.min(L, W)
    return [
      k.circle('shadow', 0.14, -0.14, min * 0.55, colors.shadow),
      k.rect('flange', -0.48, 0.48, -0.48, 0.48, colors.metalDark, {
        cornerRadius: min * 0.12,
        ...k.outline,
      }),
      k.circle('pole', 0, 0, min * 0.38, colors.metalLight, k.outline),
      k.circle('cap', -0.08, 0.08, min * 0.14, colors.white, { opacity: 0.75 }),
    ]
  },

  lamp: (k, { L, W, colors }) => {
    const min = Math.min(L, W)
    const reachU = 0.5 + 1.6 / Math.max(L, 0.2)
    return [
      // 分层柔和路灯照明光斑
      k.ellipse('glow-outer', reachU, 0, 2.2, 2.2, colors.headlight, { opacity: 0.1 }),
      k.ellipse('glow-inner', reachU, 0, 1.15, 1.15, colors.headlight, { opacity: 0.2 }),
      // 接地阴影与法兰立柱
      k.circle('shadow', 0.15, -0.15, min * 0.6, colors.shadow),
      k.rect('flange', -0.48, 0.48, -0.48, 0.48, colors.metalDark, { cornerRadius: min * 0.12 }),
      // 锥形挑臂与眼镜蛇头灯具外壳 + LED 发光面
      k.rect(
        'arm',
        0,
        reachU,
        -0.045 / Math.max(W, 0.2),
        0.045 / Math.max(W, 0.2),
        colors.metalLight,
        k.outline,
      ),
      k.ellipse('housing', reachU, 0, 0.42, 0.22, colors.metalDark, k.outline),
      k.ellipse('emitter', reachU + 0.06 / Math.max(L, 0.2), 0, 0.26, 0.13, colors.headlight),
      k.circle('pole', 0, 0, min * 0.44, colors.metalLight, k.outline),
      k.circle('top', -0.06, 0.06, min * 0.16, colors.white, { opacity: 0.75 }),
    ]
  },

  gantry: (k, { W, colors }) => {
    const post = Math.min(0.65, W * 0.065) / Math.max(W, 1)
    const bays = repeat(W, 1.4, 4)
    const trussPts: [number, number][] = []
    for (let i = 0; i <= bays; i++) {
      const v = -0.5 + post + ((1 - 2 * post) * i) / bays
      trussPts.push([i % 2 === 0 ? -0.16 : 0.16, v])
    }
    return [
      k.shadow('shadow', -0.22, 0.22, -0.5, 0.5, W * 0.02),
      // 桁架主梁与斜腹杆
      k.rect('beam-f', 0.12, 0.2, -0.5, 0.5, colors.metalLight, k.outline),
      k.rect('beam-r', -0.2, -0.12, -0.5, 0.5, colors.metalLight, k.outline),
      k.stroke('truss', trussPts, colors.metalDark, { strokeWidth: 1.2 }),
      // 两侧混凝土基础与钢立柱
      k.rect('post-l', -0.48, 0.48, 0.5 - post, 0.5, colors.concreteDark, {
        cornerRadius: 0.08,
        ...k.outline,
      }),
      k.rect('post-r', -0.48, 0.48, -0.5, -0.5 + post, colors.concreteDark, {
        cornerRadius: 0.08,
        ...k.outline,
      }),
      // 高速绿色与城市蓝色悬空龙门指路牌（带白边与示意信息条）
      k.rect('sign-1', -0.14, 0.14, 0.06, 0.4, colors.sign, {
        stroke: colors.white,
        strokeWidth: 1.2,
        strokeScaleEnabled: false,
      }),
      k.rect('sign-1-bar', -0.04, 0.04, 0.12, 0.34, colors.white, { opacity: 0.85 }),
      k.rect('sign-2', -0.14, 0.14, -0.4, -0.06, colors.signBlue, {
        stroke: colors.white,
        strokeWidth: 1.2,
        strokeScaleEnabled: false,
      }),
      k.rect('sign-2-bar', -0.04, 0.04, -0.34, -0.12, colors.white, { opacity: 0.85 }),
    ]
  },

  building: (k, { L, W, colors }) => {
    const n = repeat(L, 3.5, 2)
    const min = Math.min(L, W)
    return [
      // 建筑大面积投影
      k.shadow('shadow', -0.5, 0.5, -0.5, 0.5, min * 0.02),
      // 屋顶主体（坡屋顶明暗双面营造 3D 采光感）
      k.rect('roof-lit', -0.5, 0.5, 0, 0.5, colors.roofHighlight, k.outline),
      k.rect('roof-shade', -0.5, 0.5, -0.5, 0, colors.roofShade, k.outline),
      // 女儿墙压顶框
      k.rect('parapet', -0.47, 0.47, -0.47, 0.47, 'transparent', {
        stroke: colors.concreteLight,
        strokeWidth: 2,
        strokeScaleEnabled: false,
        opacity: 0.85,
      }),
      // 结构天窗分割线与屋脊线
      ...Array.from({ length: n - 1 }, (_, i) =>
        k.stroke(
          `bay-${i}`,
          [
            [-0.46 + ((i + 1) * 0.92) / n, -0.46],
            [-0.46 + ((i + 1) * 0.92) / n, 0.46],
          ],
          colors.white,
          { opacity: 0.22 },
        ),
      ),
      k.stroke(
        'ridge',
        [
          [-0.47, 0],
          [0.47, 0],
        ],
        colors.white,
        { strokeWidth: 1.5, opacity: 0.55 },
      ),
      // 屋顶设备间与双组空调冷却机组
      k.rect('hvac-1', -0.32, -0.12, 0.14, 0.34, colors.hvacMetal, k.outline),
      k.circle('fan-1', -0.22, 0.24, Math.min(min * 0.06, 0.55), colors.metalDark, {
        opacity: 0.7,
      }),
      k.rect('hvac-2', 0.14, 0.32, -0.34, -0.14, colors.hvacMetal, k.outline),
      k.circle('fan-2', 0.23, -0.24, Math.min(min * 0.055, 0.5), colors.metalDark, {
        opacity: 0.7,
      }),
    ]
  },

  parking: (k, { L, W, colors }) => [
    // 车位微暗底面
    k.rect('space', -0.5, 0.5, -0.5, 0.5, colors.parking, { opacity: 0.35 }),
    // U 形白色车位标线
    k.stroke(
      'lines',
      [
        [0.5, -0.5],
        [-0.5, -0.5],
        [-0.5, 0.5],
        [0.5, 0.5],
      ],
      colors.marking,
      { strokeWidth: 2 },
    ),
    // 后部橡胶/混凝土轮挡（黄黑反光条）
    k.rect('wheel-stop', -0.38, -0.33, -0.34, 0.34, colors.tire, { cornerRadius: 0.04 }),
    ...k.stripes('stop-reflect', -0.378, -0.332, -0.3, 0.3, colors.yellow, colors.tire, 5),
    // 简洁车位 P 字标识线
    k.stroke(
      'p-stem',
      [
        [-0.08, -0.1],
        [0.16, -0.1],
        [0.16, 0.08],
        [0.04, 0.08],
        [0.04, -0.1],
      ],
      colors.marking,
      { strokeWidth: Math.max(1.5, Math.min(L, W) * 0.08), opacity: 0.65 },
    ),
  ],

  island: (k, { L, W, colors, px }) => {
    const r = Math.min(L, W) / 2
    return [
      k.shadow('shadow', -0.5, 0.5, -0.5, 0.5, r),
      // 凸起石材路缘石外圈
      k.rect('curb', -0.5, 0.5, -0.5, 0.5, colors.islandCurb, {
        cornerRadius: r,
        ...k.outline,
      }),
      // 内部绿化/铺装安全岛面
      k.rect('deck', -0.45, 0.45, -0.4, 0.4, colors.island, {
        cornerRadius: r * 0.78,
      }),
      // 迎车端黄色警示边框
      k.rect('warn', -0.41, 0.41, -0.32, 0.32, 'transparent', {
        cornerRadius: r * 0.62,
        stroke: colors.yellow,
        strokeWidth: 1.2,
        strokeScaleEnabled: false,
        dash: [6 * px, 4 * px],
        opacity: 0.88,
      }),
    ]
  },

  other: (k, { L, W, colors }) => {
    const r = Math.min(L, W) * 0.08
    return [
      k.shadow('shadow', -0.5, 0.5, -0.5, 0.5, r),
      k.rect('block', -0.5, 0.5, -0.5, 0.5, colors.concreteDark, {
        cornerRadius: r,
        ...k.outline,
      }),
      k.rect('inner', -0.38, 0.38, -0.38, 0.38, colors.concreteLight, {
        cornerRadius: r * 0.6,
        opacity: 0.45,
      }),
      k.stroke(
        'cross-h',
        [
          [-0.22, 0],
          [0.22, 0],
        ],
        colors.white,
        { opacity: 0.65 },
      ),
      k.stroke(
        'cross-v',
        [
          [0, -0.22],
          [0, 0.22],
        ],
        colors.white,
        { opacity: 0.65 },
      ),
    ]
  },
}

/**
 * 道路设施与建筑的俯视轮廓
 * @param kit - 绘图辅助函数
 * @param ctx - 绘制上下文
 * @param variant - 轮廓种类
 * @returns 图形；不是设施轮廓时返回 undefined
 */
export const facilityParts = (
  kit: ShapeKit,
  ctx: ShapeContext,
  variant: ShapeVariant,
): ReactNode[] | undefined => FACILITY_PARTS[variant]?.(kit, ctx)
