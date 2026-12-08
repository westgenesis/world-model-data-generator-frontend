import { describe, expect, it } from 'vitest'
import { computeTrajectoryArrows } from './trajectory-arrows'

describe('computeTrajectoryArrows', () => {
  it('关键帧不足 2 个或 px 非法时返回空', () => {
    expect(computeTrajectoryArrows([], 0.5)).toEqual([])
    expect(computeTrajectoryArrows([{ x: 0, y: 0 }], 0.5)).toEqual([])
    expect(
      computeTrajectoryArrows(
        [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
        ],
        0,
      ),
    ).toEqual([])
  })

  it('在有效段中点生成沿运动方向的箭头，跳过过短段与原地停留段', () => {
    // px = 0.25 -> 1 米 = 4 像素
    // 第一段 10 米（40px，24 <= 40 < 160）-> 1 个箭头在中点 (5, 0)，朝向 0
    // 第二段 0 米（原地停留）-> 跳过
    // 第三段 2 米（8px < 24px）-> 跳过
    // 第四段向上 10 米（40px）-> 1 个箭头在中点 (12, 5)，朝向 +90°
    const arrows = computeTrajectoryArrows(
      [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 0 },
        { x: 12, y: 0 },
        { x: 12, y: 10 },
      ],
      0.25,
    )
    expect(arrows).toHaveLength(2)
    expect(arrows[0]).toEqual({ x: 5, y: 0, angle: 0 })
    expect(arrows[1].x).toBeCloseTo(12)
    expect(arrows[1].y).toBeCloseTo(5)
    expect(arrows[1].angle).toBeCloseTo(Math.PI / 2)
  })

  it('长轨迹段按固定屏幕间距均匀分布多个方向箭头', () => {
    // px = 0.1 -> 24 米 = 240px -> floor(240 / 80) = 3 个箭头（1/4, 2/4, 3/4 处）
    const arrows = computeTrajectoryArrows(
      [
        { x: 0, y: 0 },
        { x: 24, y: 0 },
      ],
      0.1,
    )
    expect(arrows).toHaveLength(3)
    expect(arrows.map((a) => a.x)).toEqual([6, 12, 18])
    arrows.forEach((a) => expect(a.angle).toBeCloseTo(0))
  })

  it('密集仿真轨迹（dense=true）按累计弧长均匀放置方向箭头', () => {
    // 50 个间距 1m 的密集采样点（单段仅 4px < 24px），总长 50m = 200px，step = 80px -> 约 2-3 个箭头
    const densePts = Array.from({ length: 51 }, (_, i) => ({ x: i, y: 0 }))
    expect(computeTrajectoryArrows(densePts, 0.25, false)).toHaveLength(0)
    const arrows = computeTrajectoryArrows(densePts, 0.25, true)
    expect(arrows.length).toBeGreaterThanOrEqual(2)
    arrows.forEach((a) => expect(a.angle).toBeCloseTo(0))
  })
})
