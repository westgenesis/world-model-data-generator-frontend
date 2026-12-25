import type { ReactNode } from 'react'
import type { ShapeVariant } from './entity-variant'
import type { ShapeContext, ShapeKit } from './shape-kit'

/** 各车型的车顶中心（警灯、标识的位置）；未列出的车型不画角色标识 */
const ROOF_CENTER: Partial<Record<ShapeVariant, number>> = {
  sedan: -0.05,
  suv: -0.1,
  van: -0.08,
  truck: 0.37,
  semitrailer: 0.43,
  bus: 0.05,
}

/**
 * 消防车车顶回转云梯：圆盘转台 + 金属铝合金双轨云梯 + 踏棍 + 顶部水炮喷嘴
 * @param kit - 绘图辅助函数
 * @param ctx - 绘制上下文
 * @returns 图形
 */
const fireLadder = (kit: ShapeKit, ctx: ShapeContext): ReactNode[] => {
  const m = (meters: number) => meters / Math.max(ctx.L, 1)
  const len = Math.min(m(5.8), 0.62)
  const startU = -0.45
  const count = Math.max(3, Math.floor(len / m(0.45)))
  return [
    // 后部防滑金属平台纹理
    kit.rect('fire-deck', -0.48, 0.24, -0.44, 0.44, ctx.colors.metalDark, {
      opacity: 0.28,
      cornerRadius: ctx.W * 0.03,
    }),
    // 云梯旋转底座圆盘
    kit.circle(
      'turntable',
      startU + m(0.85),
      0,
      Math.min(ctx.W * 0.28, 0.72),
      ctx.colors.metalDark,
      {
        stroke: ctx.colors.metalLight,
        strokeWidth: 1.2,
        strokeScaleEnabled: false,
      },
    ),
    // 铝合金梯轨与踏棍
    ...kit.pair('ladder-rail', startU, startU + len, 0.11, 0.16, ctx.colors.metalLight, {
      opacity: 0.95,
    }),
    ...Array.from({ length: count }, (_, i) => {
      const u = startU + ((i + 0.5) * len) / count
      return kit.rect(`rung-${i}`, u - m(0.03), u + m(0.03), -0.12, 0.12, ctx.colors.white, {
        opacity: 0.88,
      })
    }),
    // 顶部水炮喷头
    kit.rect('nozzle', startU + len, startU + len + m(0.3), -0.05, 0.05, ctx.colors.metalLight, {
      cornerRadius: 0.04,
    }),
  ]
}

/**
 * 角色车辆（OpenSCENARIO 1.2 Vehicle/@role）在车身上的真实涂装与特种装备
 * @param kit - 绘图辅助函数
 * @param ctx - 绘制上下文
 * @param variant - 轮廓种类
 * @param role - 角色
 * @returns 图形
 */
export const roleParts = (
  kit: ShapeKit,
  ctx: ShapeContext,
  variant: ShapeVariant,
  role?: string,
): ReactNode[] => {
  const { L, W, colors } = ctx
  const roof = ROOF_CENTER[variant]
  if (roof === undefined || !role) return []
  const m = (meters: number) => meters / Math.max(L, 1)

  if (role === 'police') {
    return [
      // 黑白双色警车涂装（车顶与车门高对比白面 + 引擎盖双色条纹 + 前置防撞杠）
      kit.rect('police-roof', -0.22, 0.08, -0.37, 0.37, colors.policeAccent, {
        cornerRadius: W * 0.06,
        opacity: 0.95,
      }),
      ...kit.pair('police-door', -0.22, 0.12, 0.44, 0.5, colors.policeAccent, { opacity: 0.95 }),
      kit.rect('police-hood-badge', 0.3, 0.44, -0.14, 0.14, colors.policeAccent, { opacity: 0.85 }),
      kit.rect('push-bumper', 0.495, 0.525, -0.34, 0.34, colors.tire, { cornerRadius: 0.03 }),
      ...kit.lightbar(roof),
    ]
  }

  if (role === 'ambulance') {
    const c = roof - m(0.95)
    return [
      // 医疗白车厢高反光红侧带 + 尾部红白警示条 + 车顶醒目红十字 + 前后警灯 + 车顶空调
      ...kit.pair('amb-stripe', -0.49, 0.42, 0.44, 0.5, colors.siren),
      ...kit.stripes('amb-rear', -0.5, -0.46, -0.42, 0.42, colors.siren, colors.white, 6),
      kit.rect('amb-cross-bg', c - m(0.55), c + m(0.55), -0.32, 0.32, colors.white, {
        cornerRadius: W * 0.06,
        opacity: 0.96,
      }),
      kit.rect('cross-h', c - m(0.42), c + m(0.42), -0.09, 0.09, colors.siren),
      kit.rect('cross-v', c - m(0.14), c + m(0.14), -0.27, 0.27, colors.siren),
      kit.rect('amb-ac', c + m(0.75), c + m(1.35), -0.2, 0.2, colors.metalLight, {
        cornerRadius: W * 0.04,
      }),
      ...kit.lightbar(Math.min(0.38, roof + m(1.1))),
    ]
  }

  if (role === 'fire') {
    return [
      ...fireLadder(kit, ctx),
      ...kit.stripes('fire-rear', -0.5, -0.465, -0.44, 0.44, colors.yellow, colors.fire, 6),
      ...kit.lightbar(roof),
    ]
  }

  if (role === 'roadAssistance') {
    return [
      // 清障/救援平台平板纹理 + 液压绞盘吊臂 + 尾部斜向警示色带 + 双黄警示灯条
      kit.rect('flatbed', -0.48, 0.24, -0.45, 0.45, colors.metalDark, {
        opacity: 0.45,
        cornerRadius: W * 0.03,
      }),
      ...kit.pair('bed-rail', -0.47, 0.23, 0.42, 0.47, colors.rescue),
      kit.rect('winch-drum', 0.12, 0.21, -0.18, 0.18, colors.tire, { cornerRadius: 0.04 }),
      kit.rect('boom', -0.47, 0.14, -0.06, 0.06, colors.metalLight, {
        cornerRadius: 0.04,
        ...kit.outline,
      }),
      kit.circle('hook', -0.46, 0, Math.min(0.18, W * 0.08), colors.tire, {
        stroke: colors.metalLight,
        strokeWidth: 1,
        strokeScaleEnabled: false,
      }),
      ...kit.stripes('rescue-rear', -0.5, -0.465, -0.44, 0.44, colors.siren, colors.white, 6),
      ...kit.lightbar(roof, colors.rescue, colors.rescue),
    ]
  }

  if (role === 'military') {
    return [
      // 多色数码/有机迷彩斑块 + 篷布骨架筋
      kit.ellipse('camo-1', -0.32, 0.16, Math.min(1.1, L * 0.16), 0.22 * W, colors.militaryCamo, {
        opacity: 0.72,
      }),
      kit.ellipse('camo-2', -0.06, -0.18, Math.min(0.95, L * 0.14), 0.2 * W, colors.militarySand, {
        opacity: 0.55,
      }),
      kit.ellipse('camo-3', 0.14, 0.14, Math.min(0.8, L * 0.12), 0.18 * W, colors.militaryCamo, {
        opacity: 0.65,
      }),
      kit.ellipse('camo-4', -0.18, -0.04, Math.min(0.65, L * 0.1), 0.14 * W, colors.tire, {
        opacity: 0.35,
      }),
      ...kit.pair('tarp-strap', -0.44, 0.22, 0.44, 0.49, colors.militaryCamo, { opacity: 0.8 }),
    ]
  }

  if (role === 'garbageCollection') {
    return [
      kit.rect('hopper', -0.5, -0.32, -0.46, 0.46, colors.metalDark, {
        cornerRadius: W * 0.04,
        ...kit.outline,
      }),
      ...kit.stripes('garb-rear', -0.5, -0.465, -0.42, 0.42, colors.yellow, colors.tire, 6),
      ...kit.lightbar(roof, colors.rescue, colors.rescue),
    ]
  }

  if (role === 'roadConstruction') {
    return [
      ...kit.stripes('const-rear', -0.5, -0.455, -0.45, 0.45, colors.yellow, colors.tire, 6),
      ...kit.stripes('const-side', -0.42, 0.22, 0.43, 0.49, colors.white, colors.construction, 4),
      ...kit.lightbar(roof, colors.rescue, colors.rescue),
    ]
  }

  return []
}
