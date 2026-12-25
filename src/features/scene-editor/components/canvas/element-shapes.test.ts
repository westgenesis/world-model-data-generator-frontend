import { describe, expect, it } from 'vitest'
import { SCENE_ELEMENTS } from '../../constants/elements'
import { roadObjectVariant, shapeVariant } from './entity-variant'
import { objectParts } from './object-shapes'
import { CANVAS_PALETTE, resolveMarkColor, resolveVehicleBodyColor } from './palette'
import { createShapeKit } from './shape-kit'
import { vehicleParts } from './vehicle-shapes'

describe('元件库真实渲染与轮廓分派', () => {
  it('元件库全部非路网实体在亮/暗主题下都能生成真实渲染图元，且箱体/锥桶/儿童/犬准确区分', () => {
    const entityElements = SCENE_ELEMENTS.filter((el) => !el.roadItem)
    expect(entityElements.length).toBeGreaterThanOrEqual(35)

    const variantById = new Map<string, string>()
    for (const el of entityElements) {
      const entity = {
        name: el.label,
        kind: el.kind,
        category: el.category,
        role: el.role,
        length: el.length,
        width: el.width,
        height: el.height,
        centerX: el.kind === 'vehicle' ? el.length * 0.3 : 0,
      }
      const variant = shapeVariant(entity)
      variantById.set(el.id, variant)

      for (const theme of ['light', 'dark'] as const) {
        const colors = CANVAS_PALETTE[theme]
        const body = resolveVehicleBodyColor(entity, colors)
        const ctx = {
          cx: entity.centerX,
          L: entity.length,
          W: entity.width,
          colors,
          body,
          px: 0.1,
        }
        const kit = createShapeKit(ctx)
        const parts = vehicleParts(kit, ctx, variant, entity.role) ?? objectParts(kit, ctx, variant)
        expect(parts, `${el.id} (${variant}, ${theme}) 缺少渲染图元`).toBeDefined()
        expect(
          parts!.length,
          `${el.id} (${variant}, ${theme}) 图元数量过少`,
        ).toBeGreaterThanOrEqual(2)
      }
    }

    // 关键语义细分验证（防止箱体误画为锥桶、儿童/犬失去区分度）
    expect(variantById.get('cone')).toBe('cone')
    expect(variantById.get('box')).toBe('box')
    expect(variantById.get('pedestrian')).toBe('pedestrian')
    expect(variantById.get('child')).toBe('child')
    expect(variantById.get('dog')).toBe('dog')
    expect(variantById.get('large-animal')).toBe('largeAnimal')
    expect(variantById.get('other')).toBe('other')
    expect(variantById.get('suv')).toBe('suv')
    expect(variantById.get('car')).toBe('sedan')
  })

  it('车辆涂装配色遵循 role > colorHint > ego > 类别默认色优先级', () => {
    const c = CANVAS_PALETTE.light
    expect(
      resolveVehicleBodyColor(
        { kind: 'vehicle', category: 'car', role: 'police', colorHint: 'red', ego: true },
        c,
      ),
    ).toBe(c.police)
    expect(resolveVehicleBodyColor({ kind: 'vehicle', category: 'car', colorHint: 'red' }, c)).toBe(
      c.paints.red,
    )
    expect(
      resolveVehicleBodyColor({ kind: 'vehicle', category: 'car', colorHint: '#123456' }, c),
    ).toBe('#123456')
    expect(resolveVehicleBodyColor({ kind: 'vehicle', category: 'car', ego: true }, c)).toBe(
      c.paints.white,
    )
  })

  it('OpenDRIVE 静态物体与标线颜色映射覆盖常见类型', () => {
    expect(roadObjectVariant({ type: 'building', name: '', length: 12, width: 8 })).toBe('building')
    expect(roadObjectVariant({ type: 'tree', name: '', length: 0, width: 0, radius: 2 })).toBe(
      'tree',
    )
    expect(roadObjectVariant({ type: 'guardrail', name: '', length: 20, width: 0.3 })).toBe(
      'barrier',
    )
    expect(roadObjectVariant({ type: 'parkingSpace', name: '', length: 5, width: 2.5 })).toBe(
      'parking',
    )
    expect(resolveMarkColor('yellow', CANVAS_PALETTE.light)).toBe(CANVAS_PALETTE.light.yellow)
    expect(resolveMarkColor('blue', CANVAS_PALETTE.light)).toBe(CANVAS_PALETTE.light.markBlue)
    expect(resolveMarkColor('green', CANVAS_PALETTE.light)).toBe(CANVAS_PALETTE.light.markGreen)
    expect(resolveMarkColor('standard', CANVAS_PALETTE.light)).toBe(CANVAS_PALETTE.light.white)
  })
})
