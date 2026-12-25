import type { ReactNode } from 'react'
import type { ShapeVariant } from './entity-variant'
import { facilityParts } from './facility-shapes'
import type { ShapeContext, ShapeKit } from './shape-kit'

type Parts = (kit: ShapeKit, ctx: ShapeContext) => ReactNode[]

/**
 * 沿长度方向重复的元素数量
 * @param length - 总长（米）
 * @param step - 间距（米）
 * @param min - 最少数量
 * @returns 数量
 */
const repeat = (length: number, step: number, min = 2) => Math.max(min, Math.round(length / step))

/** 绘制写实俯视行人（成人/儿童共用，支持差异化服装与书包细节） */
const drawHuman = (k: ShapeKit, ctx: ShapeContext, isChild: boolean): ReactNode[] => {
  const { L, W, colors } = ctx
  const min = Math.min(L, W)
  const coat = isChild ? colors.pedChildCoat : colors.pedCoat
  return [
    k.ellipse('shadow', -0.02, -0.06, 0.34 * L, 0.44 * W, colors.shadow),
    // 步态微微错开的双脚鞋尖（朝 +u 方向行走）
    k.ellipse('foot-l', 0.22, 0.16, 0.15 * L, 0.09 * W, colors.tire),
    k.ellipse('foot-r', -0.14, -0.16, 0.14 * L, 0.09 * W, colors.tire),
    // 自然摆动的左右手臂与衣袖
    k.ellipse('arm-l', -0.08, 0.41, 0.16 * L, 0.11 * W, coat, k.outline),
    k.ellipse('arm-r', 0.1, -0.41, 0.16 * L, 0.11 * W, coat, k.outline),
    // 肩膀与上衣躯干
    k.ellipse('torso', -0.02, 0, 0.25 * L, 0.42 * W, coat, k.outline),
    // 儿童背负迷你书包以便与成人一眼区分
    ...(isChild
      ? [
          k.rect('pack', -0.34, -0.14, -0.22, 0.22, colors.yellow, {
            cornerRadius: min * 0.1,
            ...k.outline,
          }),
        ]
      : []),
    // 脸/额头微微前探，明确视觉朝向
    k.circle('face', 0.14, 0, 0.15 * min, colors.pedSkin),
    // 头发与头顶高光
    k.circle('head', 0.04, 0, 0.24 * min, colors.pedHair, k.outline),
    k.ellipse('hair-sheen', -0.01, 0.06, 0.09 * min, 0.06 * min, colors.white, { opacity: 0.22 }),
  ]
}

/** 行人、动物、障碍物、地面标记与环境的真实俯视轮廓 */
const OBJECT_PARTS: Partial<Record<ShapeVariant, Parts>> = {
  pedestrian: (k, ctx) => drawHuman(k, ctx, false),
  child: (k, ctx) => drawHuman(k, ctx, true),

  wheelchair: (k, { L, W, colors }) => {
    const min = Math.min(L, W)
    return [
      k.shadow('shadow', -0.42, 0.44, -0.48, 0.48, W * 0.16),
      // 两侧大驱动轮 + 外侧镀铬手推圈
      ...k.pair('wheel', -0.34, 0.2, 0.38, 0.48, colors.tire, { cornerRadius: W * 0.04 }),
      ...k.pair('handrim', -0.3, 0.16, 0.48, 0.52, colors.metalLight),
      // 前方小万向轮与脚踏板
      ...k.pair('caster', 0.24, 0.4, 0.34, 0.42, colors.tire),
      ...k.pair('footrest', 0.26, 0.48, 0.08, 0.28, colors.metalDark, k.outline),
      // 座椅、靠背与推手
      k.rect('seat', -0.34, 0.24, -0.36, 0.36, colors.metalDark, {
        cornerRadius: W * 0.06,
        ...k.outline,
      }),
      k.rect('backrest', -0.36, -0.26, -0.38, 0.38, colors.tire, { cornerRadius: W * 0.04 }),
      ...k.pair('push-handle', -0.46, -0.35, 0.26, 0.34, colors.tire),
      // 乘坐者肩背、双臂与头部
      k.ellipse('rider-torso', -0.1, 0, 0.17 * L, 0.31 * W, colors.pedCoat, k.outline),
      ...k.pair('rider-arm', -0.08, 0.18, 0.28, 0.36, colors.pedCoat),
      k.circle('rider-head', -0.05, 0, 0.22 * min, colors.pedHair, k.outline),
    ]
  },

  dog: (k, { L, W, colors }) => {
    const min = Math.min(L, W)
    return [
      k.ellipse('shadow', -0.04, -0.06, 0.38 * L, 0.4 * W, colors.shadow),
      // 四足微露
      ...k.pair('paw-f', 0.12, 0.24, 0.28, 0.46, colors.crateDark),
      ...k.pair('paw-r', -0.28, -0.16, 0.26, 0.44, colors.crateDark),
      // 摆动尾巴与修长背部毛色
      k.stroke(
        'tail',
        [
          [-0.36, 0],
          [-0.5, 0.14],
        ],
        colors.dogFur,
        { strokeWidth: 2.5, lineCap: 'round' },
      ),
      k.ellipse('body', -0.06, 0, 0.34 * L, 0.36 * W, colors.dogFur, k.outline),
      k.ellipse('back-patch', -0.1, 0, 0.18 * L, 0.2 * W, colors.crateDark, { opacity: 0.45 }),
      // 头部、垂耳与黑鼻尖
      k.ellipse('snout', 0.38, 0, 0.13 * L, 0.18 * W, colors.dogFur, k.outline),
      k.circle('head', 0.3, 0, 0.3 * min, colors.dogFur, k.outline),
      ...k.pair('ear', 0.24, 0.35, 0.22, 0.42, colors.crateDark),
      k.circle('nose', 0.48, 0, 0.08 * min, colors.tire),
    ]
  },

  largeAnimal: (k, { L, W, colors }) => {
    const min = Math.min(L, W)
    return [
      k.ellipse('shadow', -0.04, -0.06, 0.42 * L, 0.44 * W, colors.shadow),
      // 强壮躯干与脊背高光
      k.ellipse('body', -0.08, 0, 0.36 * L, 0.42 * W, colors.animalFur, k.outline),
      k.ellipse('spine', -0.1, 0, 0.24 * L, 0.16 * W, colors.crateWood, { opacity: 0.4 }),
      // 颈部、头部、双耳与短尾
      k.ellipse('neck', 0.24, 0, 0.13 * L, 0.22 * W, colors.animalFur, k.outline),
      k.ellipse('head', 0.39, 0, 0.12 * L, 0.22 * W, colors.animalFur, k.outline),
      ...k.pair('ear', 0.32, 0.4, 0.22, 0.46, colors.crateDark),
      k.ellipse('tail', -0.46, 0, 0.06 * L, 0.09 * W, colors.white, { opacity: 0.85 }),
      k.circle('muzzle', 0.48, 0, 0.1 * min, colors.tire),
    ]
  },

  cone: (k, { L, W, colors }) => {
    const min = Math.min(L, W)
    return [
      k.circle('shadow', 0.08, -0.08, min * 0.56, colors.shadow),
      // 黑色橡胶加重底座
      k.rect('rubber-base', -0.5, 0.5, -0.5, 0.5, colors.tire, {
        cornerRadius: min * 0.16,
        ...k.outline,
      }),
      // 荧光橙锥体 + 白色强反光环 + 顶部开口
      k.circle('cone-outer', 0, 0, 0.43 * min, colors.cone),
      k.circle('ring', 0, 0, 0.31 * min, colors.white),
      k.circle('top', 0, 0, 0.18 * min, colors.cone),
      k.circle('hole', 0, 0, 0.07 * min, colors.tire),
    ]
  },

  box: (k, { L, W, colors }) => {
    const min = Math.min(L, W)
    return [
      k.shadow('shadow', -0.5, 0.5, -0.5, 0.5, min * 0.08),
      // 瓦楞纸箱 / 木箱底色与内凹箱盖边线
      k.rect('box', -0.5, 0.5, -0.5, 0.5, colors.crateWood, {
        cornerRadius: min * 0.06,
        ...k.outline,
      }),
      k.rect('lid-border', -0.43, 0.43, -0.43, 0.43, 'transparent', {
        stroke: colors.crateDark,
        strokeWidth: 1.2,
        strokeScaleEnabled: false,
      }),
      // 十字封箱胶带与对角木筋
      k.rect('tape-h', -0.5, 0.5, -0.07, 0.07, colors.crateTape, { opacity: 0.85 }),
      k.rect('tape-v', -0.07, 0.07, -0.5, 0.5, colors.crateTape, { opacity: 0.72 }),
      k.stroke(
        'brace',
        [
          [-0.42, -0.42],
          [0.42, 0.42],
        ],
        colors.crateDark,
        { opacity: 0.45 },
      ),
    ]
  },

  barrier: (k, { L, W, colors }) => {
    const n = repeat(L, 0.75, 2)
    return [
      k.shadow('shadow', -0.5, 0.5, -0.5, 0.5, Math.min(L, W) * 0.12),
      ...Array.from({ length: n }, (_, i) => {
        const u0 = -0.5 + i / n
        const u1 = -0.5 + (i + 1) / n
        const fill = i % 2 === 0 ? colors.siren : colors.white
        return [
          k.rect(`seg-${i}`, u0, u1, -0.5, 0.5, fill, {
            cornerRadius: Math.min(L / n, W) * 0.16,
            ...k.outline,
          }),
          // 注水马顶脊与注水口盖帽
          k.rect(`ridge-${i}`, u0 + 0.08 / n, u1 - 0.08 / n, -0.22, 0.22, colors.roofSheen),
          k.circle(`cap-${i}`, (u0 + u1) / 2, 0, Math.min(W * 0.18, 0.08), colors.metalDark),
        ]
      }).flat(),
    ]
  },

  railing: (k, { L, W, colors }) => {
    const n = repeat(L, 1, 2)
    const post = Math.max(W * 0.85, 0.08)
    return [
      k.shadow('shadow', -0.5, 0.5, -0.35, 0.35, 0.04),
      k.rect('rail', -0.5, 0.5, -0.34, 0.34, colors.metalDark, k.outline),
      k.rect('rail-top', -0.5, 0.5, -0.14, 0.14, colors.metalLight),
      ...Array.from({ length: n + 1 }, (_, i) =>
        k.circle(`post-${i}`, -0.5 + i / n, 0, post, colors.white, k.outline),
      ),
    ]
  },

  wall: (k, { L, W, colors }) => {
    const n = repeat(L, 2, 2)
    return [
      k.shadow('shadow', -0.5, 0.5, -0.5, 0.5, 0.05),
      // 混凝土基础与声屏障吸音板
      k.rect('base', -0.5, 0.5, -0.5, 0.5, colors.concreteDark, k.outline),
      k.rect('panel', -0.5, 0.5, -0.32, 0.32, colors.roofSlate),
      k.rect('acrylic', -0.5, 0.5, -0.12, 0.12, colors.glassHighlight),
      // H 型钢立柱
      ...Array.from({ length: n + 1 }, (_, i) => {
        const u = -0.5 + i / n
        const half = Math.min(0.12, 0.1 / Math.max(L, 1))
        return k.rect(`hbeam-${i}`, u - half, u + half, -0.58, 0.58, colors.metalDark, {
          cornerRadius: Math.min(W * 0.1, 0.04),
        })
      }),
    ]
  },

  tree: (k, { L, W, colors }) => {
    const min = Math.min(L, W)
    const r = min / 2
    // 多层次有机树冠：落地投影 + 深绿底冠 + 5 簇中绿枝叶 + 左上受光亮绿高光叶簇
    const lobes: [number, number, number][] = [
      [0.18, 0.16, 0.56],
      [-0.18, 0.18, 0.58],
      [-0.2, -0.16, 0.54],
      [0.18, -0.18, 0.54],
      [0, 0.24, 0.48],
    ]
    return [
      k.circle('shadow', 0.1, -0.1, r * 0.98, colors.shadow),
      k.circle('base-canopy', 0, 0, r * 0.94, colors.treeDeep, k.outline),
      ...lobes.map(([u, v, scale], i) =>
        k.circle(`lobe-${i}`, u * (min / L), v * (min / W), r * scale, colors.tree),
      ),
      k.circle('sun-1', -0.14 * (min / L), 0.14 * (min / W), r * 0.46, colors.treeLight, {
        opacity: 0.72,
      }),
      k.circle('sun-2', 0.06 * (min / L), 0.2 * (min / W), r * 0.3, colors.treeLight, {
        opacity: 0.65,
      }),
      k.circle('center-core', 0, 0, r * 0.16, colors.treeDeep, { opacity: 0.45 }),
    ]
  },

  bush: (k, { L, W, colors }) => {
    const r = Math.min(L, W) * 0.32
    const blobs: [number, number, number][] = [
      [-0.22, -0.16, 0.95],
      [0.2, -0.18, 0.9],
      [0.22, 0.16, 0.95],
      [-0.18, 0.2, 0.92],
      [0, 0, 1.05],
    ]
    return [
      k.ellipse('shadow', 0.06, -0.08, L * 0.48, W * 0.46, colors.shadow),
      ...blobs.map(([u, v, s], i) =>
        k.circle(`blob-d-${i}`, u, v, r * s, colors.bushDeep, k.outline),
      ),
      ...blobs.map(([u, v, s], i) =>
        k.circle(`blob-m-${i}`, u - 0.03, v + 0.03, r * s * 0.72, colors.tree),
      ),
      k.circle('highlight', -0.08, 0.1, r * 0.48, colors.treeLight, { opacity: 0.68 }),
    ]
  },

  crosswalk: (k, { L, W, colors }) => {
    // 斑马线：条纹沿长轴重复排列（宽 0.45 m、间距 0.45 m），单根条纹沿短轴延伸
    if (L > W) {
      const n = repeat(L, 0.9, 1)
      const stripe = Math.min(1, 0.45 / L)
      return Array.from({ length: n }, (_, i) => {
        const u = -0.5 + (i + 0.5) / n
        return k.rect(`stripe-${i}`, u - stripe / 2, u + stripe / 2, -0.5, 0.5, colors.marking)
      })
    }
    const n = repeat(W, 0.9, 1)
    const stripe = Math.min(1, 0.45 / W)
    return Array.from({ length: n }, (_, i) => {
      const v = -0.5 + (i + 0.5) / n
      return k.rect(`stripe-${i}`, -0.5, 0.5, v - stripe / 2, v + stripe / 2, colors.marking)
    })
  },

  roadMark: (k, { colors }) => [
    k.poly(
      'arrow',
      [
        [-0.5, -0.1],
        [0.14, -0.1],
        [0.14, -0.36],
        [0.5, 0],
        [0.14, 0.36],
        [0.14, 0.1],
        [-0.5, 0.1],
      ],
      colors.marking,
    ),
  ],

  patch: (k, { L, W, colors }) => {
    const r = Math.min(L, W) * 0.22
    return [
      // 新铺沥青修补面 + 边缘黑色沥青灌缝线
      k.rect('asphalt', -0.5, 0.5, -0.5, 0.5, colors.asphaltPatch, {
        opacity: 0.78,
        cornerRadius: r,
        stroke: colors.asphaltTar,
        strokeWidth: 2,
        strokeScaleEnabled: false,
      }),
      k.rect('sheen', -0.36, 0.36, -0.34, 0.34, colors.white, {
        opacity: 0.06,
        cornerRadius: r * 0.7,
      }),
    ]
  },
}

/**
 * 行人、动物、障碍物、设施与环境的俯视轮廓
 * @param kit - 绘图辅助函数
 * @param ctx - 绘制上下文
 * @param variant - 轮廓种类
 * @returns 图形；不是此类轮廓时返回 undefined
 */
export const objectParts = (
  kit: ShapeKit,
  ctx: ShapeContext,
  variant: ShapeVariant,
): ReactNode[] | undefined => OBJECT_PARTS[variant]?.(kit, ctx) ?? facilityParts(kit, ctx, variant)
