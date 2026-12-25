import type { ReactNode } from 'react'
import type { ShapeVariant } from './entity-variant'
import type { ShapeContext, ShapeKit, UV } from './shape-kit'
import { roleParts } from './vehicle-roles'

type Parts = (kit: ShapeKit, ctx: ShapeContext) => ReactNode[]

/**
 * 货厢顶部的横向加强筋与瓦楞阴影
 * @param kit - 绘图辅助函数
 * @param ctx - 绘制上下文
 * @param us - 各加强筋的 u 坐标
 * @param span - 横向半宽（归一化）
 * @returns 图形
 */
const cargoRibs = (kit: ShapeKit, ctx: ShapeContext, us: number[], span: number) =>
  us.flatMap((u, i) => [
    kit.rect(`rib-s-${i}`, u - 0.04 / ctx.L, u, -span, span, ctx.colors.chassisStroke, {
      opacity: 0.25,
    }),
    kit.rect(`rib-${i}`, u, u + 0.05 / ctx.L, -span, span, ctx.colors.white, { opacity: 0.4 }),
  ])

/**
 * 前窄后宽的梯形风挡顶点
 * @param front - 前沿 u
 * @param back - 后沿 u
 * @param wide - 前沿半宽
 * @param narrow - 后沿半宽
 * @returns 顶点
 */
const trapezoid = (front: number, back: number, wide: number, narrow: number): UV[] => [
  [front, -wide],
  [front, wide],
  [back, narrow],
  [back, -narrow],
]

/**
 * 分节车厢（有轨电车 / 火车）：折棚铰接连接缝、连续车窗、受电弓与车顶空调/散热机组
 * @param kit - 绘图辅助函数
 * @param ctx - 绘制上下文
 * @param segment - 每节长度（米）
 * @param bothEnds - 两端是否都是驾驶室（有轨电车为双向）
 * @returns 图形
 */
const articulated = (kit: ShapeKit, ctx: ShapeContext, segment: number, bothEnds: boolean) => {
  const { L, W, colors } = ctx
  const n = Math.max(2, Math.round(L / segment))
  const gap = Math.min(0.6, L / n / 10) / L
  const parts: ReactNode[] = [kit.shadow('shadow', -0.5, 0.5, -0.5, 0.5, W * 0.22)]
  for (let i = 0; i < n; i++) {
    const u0 = -0.5 + i / n + (i > 0 ? gap / 2 : 0)
    const u1 = -0.5 + (i + 1) / n - (i < n - 1 ? gap / 2 : 0)
    const front = i === n - 1 ? W * (bothEnds ? 0.24 : 0.48) : W * 0.06
    const rear = i === 0 ? W * (bothEnds ? 0.24 : 0.1) : W * 0.06
    parts.push(kit.hull(`car-${i}`, u0, u1, rear, front))
    // 车顶条纹与空调机组
    parts.push(
      kit.rect(`roof-band-${i}`, u0 + 0.4 / L, u1 - 0.4 / L, -0.28, 0.28, colors.roofSheen, {
        cornerRadius: W * 0.04,
      }),
    )
    const mid = (u0 + u1) / 2
    parts.push(
      kit.rect(`hvac-${i}`, mid - 1.2 / L, mid + 1.2 / L, -0.22, 0.22, colors.hvacMetal, {
        cornerRadius: W * 0.04,
        ...kit.outline,
      }),
    )
    parts.push(...kit.pair(`win-${i}`, u0 + 0.35 / L, u1 - 0.35 / L, 0.37, 0.46, colors.glass))
    if (i < n - 1) {
      // 折棚式铰接连接部
      parts.push(kit.rect(`joint-${i}`, u1, u1 + gap, -0.38, 0.38, colors.tire))
      parts.push(
        kit.rect(
          `joint-pleat-${i}`,
          u1 + gap * 0.35,
          u1 + gap * 0.65,
          -0.36,
          0.36,
          colors.metalDark,
        ),
      )
    }
  }
  const glassLen = 0.65 / L
  const edge = 0.16 / L
  parts.push(
    ...kit.glass('front-glass', trapezoid(0.5 - edge, 0.5 - glassLen - edge, 0.38, 0.43)),
    ...kit.pair('hl', 0.485, 0.5, 0.22, 0.38, colors.headlight),
  )
  if (bothEnds) {
    parts.push(
      ...kit.glass('rear-glass', trapezoid(-0.5 + edge, -0.5 + glassLen + edge, 0.38, 0.43)),
      ...kit.pair('tl', -0.5, -0.485, 0.22, 0.38, colors.taillight),
    )
  }
  // 菱形受电弓支架与碳滑板
  parts.push(
    kit.rect('panto-base', -0.7 / L, 0.7 / L, -0.26, 0.26, colors.metalDark, {
      cornerRadius: W * 0.03,
    }),
    kit.stroke(
      'panto-arms',
      [
        [-0.45 / L, -0.22],
        [0, 0],
        [0.45 / L, -0.22],
        [0, 0],
        [0.45 / L, 0.22],
        [0, 0],
        [-0.45 / L, 0.22],
      ],
      colors.metalLight,
      { strokeWidth: 1.5 },
    ),
    kit.rect('panto-bow', -0.08 / L, 0.08 / L, -0.34, 0.34, colors.metalLight),
  )
  return parts
}

/** 各车型的真实俯视轮廓 */
const VEHICLE_PARTS: Partial<Record<ShapeVariant, Parts>> = {
  sedan: (k, { W, colors }) => [
    k.shadow('shadow', -0.5, 0.5, -0.5, 0.5, W * 0.3),
    ...k.wheels([-0.3, 0.3], 0.66, 0.035),
    ...k.mirrors(0.18),
    k.hull('body', -0.5, 0.5, W * 0.26, W * 0.38),
    // 引擎盖折线与前格栅饰条
    k.stroke(
      'hood-l',
      [
        [0.29, 0.3],
        [0.46, 0.24],
      ],
      colors.roofSheen,
      { strokeWidth: 1.2 },
    ),
    k.stroke(
      'hood-r',
      [
        [0.29, -0.3],
        [0.46, -0.24],
      ],
      colors.roofSheen,
      { strokeWidth: 1.2 },
    ),
    k.rect('grille', 0.482, 0.5, -0.22, 0.22, colors.tire, { cornerRadius: W * 0.03 }),
    // 前风挡（带反光高光）、全景天窗车顶、分体侧窗与后风挡
    ...k.glass('windshield', trapezoid(0.28, 0.08, 0.42, 0.36)),
    k.rect('roof', -0.21, 0.08, -0.35, 0.35, colors.roofSheen, {
      cornerRadius: W * 0.06,
    }),
    k.rect('sunroof', -0.08, 0.05, -0.26, 0.26, colors.glass, {
      opacity: 0.55,
      cornerRadius: W * 0.04,
    }),
    ...k.pair('side-front', -0.02, 0.07, 0.37, 0.44, colors.glass),
    ...k.pair('side-rear', -0.19, -0.05, 0.37, 0.44, colors.glass),
    ...k.glass('rear', trapezoid(-0.21, -0.35, 0.35, 0.4)),
    // 行李厢接缝与高位刹车灯
    k.stroke(
      'trunk-seam',
      [
        [-0.36, -0.36],
        [-0.36, 0.36],
      ],
      colors.chassisStroke,
      { opacity: 0.45 },
    ),
    k.rect('chmsl', -0.36, -0.34, -0.12, 0.12, colors.taillight, { opacity: 0.85 }),
    ...k.lights(),
  ],

  suv: (k, { W, colors }) => [
    k.shadow('shadow', -0.5, 0.5, -0.5, 0.5, W * 0.22),
    ...k.wheels([-0.31, 0.31], 0.74, 0.045),
    ...k.mirrors(0.2),
    k.hull('body', -0.5, 0.5, W * 0.16, W * 0.3),
    k.rect('grille', 0.482, 0.5, -0.25, 0.25, colors.tire, { cornerRadius: W * 0.02 }),
    ...k.glass('windshield', trapezoid(0.31, 0.15, 0.43, 0.38)),
    k.rect('roof', -0.41, 0.15, -0.38, 0.38, colors.roofSheen, {
      cornerRadius: W * 0.05,
    }),
    // 全景天窗与行李架纵轨/横杆
    k.rect('pano', -0.28, 0.08, -0.26, 0.26, colors.glass, {
      opacity: 0.58,
      cornerRadius: W * 0.04,
    }),
    ...k.pair('rail', -0.38, 0.11, 0.29, 0.33, colors.metalLight, { opacity: 0.85 }),
    k.rect('crossbar-1', -0.3, -0.28, -0.31, 0.31, colors.metalDark, { opacity: 0.7 }),
    k.rect('crossbar-2', -0.02, 0, -0.31, 0.31, colors.metalDark, { opacity: 0.7 }),
    ...k.pair('side-front', -0.02, 0.13, 0.4, 0.46, colors.glass),
    ...k.pair('side-mid', -0.22, -0.05, 0.4, 0.46, colors.glass),
    ...k.pair('side-rear', -0.38, -0.25, 0.4, 0.45, colors.glass),
    k.rect('rear-glass', -0.465, -0.41, -0.37, 0.37, colors.glass),
    // 尾翼唇边
    k.rect('spoiler', -0.425, -0.395, -0.4, 0.4, colors.chassisStroke, { opacity: 0.45 }),
    ...k.lights(),
  ],

  van: (k, { W, colors }) => [
    k.shadow('shadow', -0.5, 0.5, -0.5, 0.5, W * 0.16),
    ...k.wheels([-0.32, 0.32], 0.7, 0.04),
    ...k.mirrors(0.28),
    k.hull('body', -0.5, 0.5, W * 0.1, W * 0.3),
    ...k.glass('windshield', trapezoid(0.38, 0.23, 0.44, 0.4)),
    k.rect('roof', -0.46, 0.22, -0.4, 0.4, colors.roofSheen, {
      cornerRadius: W * 0.04,
    }),
    // 车顶冲压纵筋与换气扇
    ...k.pair('roof-rib', -0.42, 0.16, 0.16, 0.2, colors.chassisStroke, { opacity: 0.22 }),
    k.rect('roof-vent', -0.3, -0.18, -0.14, 0.14, colors.hvacMetal, {
      cornerRadius: W * 0.04,
      ...k.outline,
    }),
    ...k.pair('side-front', 0.06, 0.22, 0.41, 0.46, colors.glass),
    ...k.pair('side-rear', -0.36, 0.02, 0.41, 0.46, colors.glass),
    k.rect('rear', -0.49, -0.465, -0.38, 0.38, colors.glass),
    // 对开尾门中缝
    k.stroke(
      'rear-split',
      [
        [-0.5, 0],
        [-0.46, 0],
      ],
      colors.chassisStroke,
    ),
    ...k.lights(0.472),
  ],

  truck: (k, ctx) => [
    k.shadow('shadow', -0.5, 0.5, -0.5, 0.5, ctx.W * 0.1),
    ...k.wheels([-0.34, 0.39], 0.96, 0.05),
    ...k.mirrors(0.43),
    // 货厢主体与金属角柱、瓦楞顶板、示廓灯
    k.rect('cargo', -0.5, 0.26, -0.5, 0.5, ctx.body, { cornerRadius: ctx.W * 0.04, ...k.outline }),
    k.rect('cargo-frame', -0.485, 0.245, -0.46, 0.46, ctx.colors.roofSheen, {
      cornerRadius: ctx.W * 0.03,
    }),
    ...cargoRibs(k, ctx, [-0.36, -0.2, -0.04, 0.12], 0.45),
    k.rect('rear-bumper', -0.515, -0.495, -0.44, 0.44, ctx.colors.metalDark),
    // 驾驶室底盘连接缝
    k.rect('gap-chassis', 0.255, 0.295, -0.32, 0.32, ctx.colors.tire),
    // 驾驶室 + 导流罩 + 宽前风挡
    k.hull('cab', 0.29, 0.5, ctx.W * 0.06, ctx.W * 0.22),
    k.poly('fairing', trapezoid(0.4, 0.3, 0.36, 0.42), ctx.colors.roofSheen),
    ...k.glass('windshield', trapezoid(0.475, 0.415, 0.44, 0.4)),
    ...k.pair('cab-side', 0.34, 0.41, 0.41, 0.47, ctx.colors.glass),
    ...k.lights(0.482),
  ],

  semitrailer: (k, ctx) => [
    k.shadow('shadow', -0.5, 0.5, -0.5, 0.5, ctx.W * 0.08),
    ...k.wheels([-0.42, -0.32, 0.34, 0.44], 1.0, 0.05),
    ...k.mirrors(0.46),
    // 牵引车底盘鞍座（第五轮）与两侧油箱，真实展现半挂铰接间隙
    k.rect('fifth-wheel-frame', 0.31, 0.37, -0.34, 0.34, ctx.colors.tire),
    ...k.pair('fuel-tank', 0.325, 0.36, 0.34, 0.44, ctx.colors.metalLight, k.outline),
    // ISO 集装箱挂厢：瓦楞加强筋 + 角件锁具
    k.rect('trailer', -0.5, 0.325, -0.49, 0.49, ctx.body, {
      cornerRadius: ctx.W * 0.03,
      ...k.outline,
    }),
    k.rect('trailer-top', -0.488, 0.312, -0.44, 0.44, ctx.colors.roofSheen),
    ...cargoRibs(k, ctx, [-0.4, -0.28, -0.16, -0.04, 0.08, 0.2], 0.44),
    ...k.pair('corner-r', -0.495, -0.47, 0.42, 0.48, ctx.colors.metalDark),
    ...k.pair('corner-f', 0.3, 0.322, 0.42, 0.48, ctx.colors.metalDark),
    // 重型牵引车头
    k.hull('cab', 0.358, 0.5, ctx.W * 0.06, ctx.W * 0.22),
    k.rect('sleeper-roof', 0.37, 0.43, -0.36, 0.36, ctx.colors.roofSheen, {
      cornerRadius: ctx.W * 0.04,
    }),
    ...k.glass('windshield', trapezoid(0.482, 0.442, 0.44, 0.4)),
    ...k.lights(0.488),
  ],

  trailer: (k, ctx) => {
    const bar = Math.min(0.24, 1.1 / Math.max(ctx.L, 1))
    return [
      k.shadow('shadow', -0.5, 0.5 - bar, -0.5, 0.5, ctx.W * 0.08),
      ...k.wheels([-0.22, 0.02], 0.85, 0.05),
      // A 型牵引杆与连接环
      k.poly(
        'drawbar',
        [
          [0.5 - bar, -0.3],
          [0.49, -0.03],
          [0.49, 0.03],
          [0.5 - bar, 0.3],
        ],
        'transparent',
        { stroke: ctx.colors.metalDark, strokeWidth: 2.2, strokeScaleEnabled: false },
      ),
      k.circle('hitch', 0.49, 0, Math.min(0.14, ctx.W * 0.06), ctx.colors.tire),
      k.rect('box', -0.5, 0.5 - bar, -0.5, 0.5, ctx.body, {
        cornerRadius: ctx.W * 0.05,
        ...k.outline,
      }),
      k.rect('top', -0.48, 0.48 - bar, -0.44, 0.44, ctx.colors.roofSheen),
      ...cargoRibs(k, ctx, [-0.3, -0.08, 0.14], 0.44),
      ...k.pair('tl', -0.496, -0.47, 0.26, 0.44, ctx.colors.taillight),
    ]
  },

  bus: (k, { W, colors }) => [
    k.shadow('shadow', -0.5, 0.5, -0.5, 0.5, W * 0.14),
    ...k.wheels([-0.32, 0.32], 1.0, 0.045),
    ...k.mirrors(0.475),
    k.hull('body', -0.5, 0.5, W * 0.12, W * 0.18),
    // 车顶浅色防晒层、逃生天窗与双组带风扇格栅的车顶空调
    k.rect('roof-panel', -0.45, 0.42, -0.38, 0.38, colors.roofSheen, { cornerRadius: W * 0.04 }),
    ...k.glass('windshield', trapezoid(0.488, 0.435, 0.45, 0.43)),
    ...k.pair('side', -0.45, 0.42, 0.39, 0.46, colors.glass),
    k.rect('rear', -0.49, -0.462, -0.38, 0.38, colors.glass),
    k.rect('ac-1', 0.06, 0.26, -0.25, 0.25, colors.hvacMetal, {
      cornerRadius: W * 0.05,
      ...k.outline,
    }),
    k.circle('ac-1-fan1', 0.12, 0, W * 0.14, colors.metalDark, { opacity: 0.65 }),
    k.circle('ac-1-fan2', 0.2, 0, W * 0.14, colors.metalDark, { opacity: 0.65 }),
    k.rect('ac-2', -0.32, -0.14, -0.24, 0.24, colors.hvacMetal, {
      cornerRadius: W * 0.05,
      ...k.outline,
    }),
    k.circle('ac-2-fan', -0.23, 0, W * 0.14, colors.metalDark, { opacity: 0.65 }),
    k.rect('hatch', -0.07, 0.01, -0.16, 0.16, colors.metalLight, {
      cornerRadius: W * 0.03,
      opacity: 0.75,
    }),
    ...k.lights(0.488),
  ],

  tram: (k, ctx) => articulated(k, ctx, 10, true),
  train: (k, ctx) => articulated(k, ctx, 20, false),

  motorbike: (k, { L, W, body, colors }) => [
    k.shadow('shadow', -0.48, 0.48, -0.36, 0.36, W * 0.25),
    // 前照灯微弱光束
    k.poly(
      'beam',
      [
        [0.49, -0.08],
        [0.49, 0.08],
        [0.85, 0.28],
        [0.85, -0.28],
      ],
      colors.headlightBeam,
    ),
    // 前后宽胎与镀铬排气管
    k.rect('front-tire', 0.27, 0.5, -0.11, 0.11, colors.tire, { cornerRadius: W * 0.09 }),
    k.rect('rear-tire', -0.5, -0.24, -0.13, 0.13, colors.tire, { cornerRadius: W * 0.09 }),
    k.rect('exhaust', -0.42, -0.05, -0.24, -0.14, colors.metalLight, { cornerRadius: W * 0.03 }),
    // 油箱与整流罩
    k.ellipse('fairing', 0.06, 0, 0.32 * L, 0.25 * W, body, k.outline),
    k.poly('screen', trapezoid(0.35, 0.2, 0.18, 0.22), colors.glass),
    // 车把与橡胶握把
    k.rect('bar', 0.22, 0.27, -0.48, 0.48, colors.metalDark, { cornerRadius: W * 0.02 }),
    ...k.pair('grip', 0.21, 0.28, 0.34, 0.49, colors.tire),
    // 骑手夹克双臂 + 躯干 + 带黑色护目面罩的头盔
    k.stroke(
      'arm-l',
      [
        [-0.06, 0.28],
        [0.24, 0.4],
      ],
      colors.metalDark,
      { strokeWidth: 3.5, lineCap: 'round' },
    ),
    k.stroke(
      'arm-r',
      [
        [-0.06, -0.28],
        [0.24, -0.4],
      ],
      colors.metalDark,
      { strokeWidth: 3.5, lineCap: 'round' },
    ),
    k.ellipse('rider', -0.1, 0, 0.12 * L, 0.36 * W, colors.metalDark, k.outline),
    k.circle('helmet', -0.04, 0, 0.2 * W, colors.white, k.outline),
    k.poly(
      'visor',
      [
        [0.02, -0.12],
        [0.08, -0.08],
        [0.08, 0.08],
        [0.02, 0.12],
      ],
      colors.glass,
    ),
    k.rect('headlight', 0.46, 0.5, -0.08, 0.08, colors.headlight),
    k.rect('taillight', -0.5, -0.46, -0.06, 0.06, colors.taillight),
  ],

  bicycle: (k, { L, W, body, colors }) => [
    k.shadow('shadow', -0.48, 0.48, -0.3, 0.3, W * 0.22),
    k.rect('front-tire', 0.18, 0.5, -0.055, 0.055, colors.tire, { cornerRadius: W * 0.05 }),
    k.rect('rear-tire', -0.5, -0.18, -0.055, 0.055, colors.tire, { cornerRadius: W * 0.05 }),
    k.rect('frame', -0.24, 0.24, -0.04, 0.04, body),
    k.rect('bar', 0.23, 0.27, -0.48, 0.48, colors.metalDark, { cornerRadius: W * 0.02 }),
    ...k.pair('grip', 0.22, 0.28, 0.34, 0.5, colors.tire),
    // 骑行者双臂、肩背与通风骑行头盔
    k.stroke(
      'arm-l',
      [
        [-0.08, 0.3],
        [0.24, 0.42],
      ],
      colors.pedCoat,
      { strokeWidth: 2.8, lineCap: 'round' },
    ),
    k.stroke(
      'arm-r',
      [
        [-0.08, -0.3],
        [0.24, -0.42],
      ],
      colors.pedCoat,
      { strokeWidth: 2.8, lineCap: 'round' },
    ),
    k.ellipse('rider', -0.1, 0, 0.1 * L, 0.38 * W, colors.pedCoat, k.outline),
    k.ellipse('helmet', -0.02, 0, 0.09 * L, 0.2 * W, colors.white, k.outline),
    k.rect('helmet-vent', -0.06, 0.04, -0.04, 0.04, body, { opacity: 0.8 }),
    k.rect('taillight', -0.5, -0.46, -0.04, 0.04, colors.taillight),
  ],
}

/**
 * 车辆的俯视轮廓（含 OpenSCENARIO 1.2 角色涂装与装备）
 * @param kit - 绘图辅助函数
 * @param ctx - 绘制上下文
 * @param variant - 轮廓种类
 * @param role - 角色
 * @returns 图形；不是车辆轮廓时返回 undefined
 */
export const vehicleParts = (
  kit: ShapeKit,
  ctx: ShapeContext,
  variant: ShapeVariant,
  role?: string,
): ReactNode[] | undefined => {
  const parts = VEHICLE_PARTS[variant]
  return parts ? [...parts(kit, ctx), ...roleParts(kit, ctx, variant, role)] : undefined
}
