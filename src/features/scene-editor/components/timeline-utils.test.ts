import { describe, expect, it } from 'vitest'
import { poseAt } from '../core/openscenario/motion'
import { thinCanvasKeyframes } from './canvas/trajectory-arrows'
import {
  collectVisibleKeyframes,
  computeAnchoredScroll,
  computeTimelineMetrics,
  formatTick,
  tickStep,
  visibleTicks,
} from './timeline-utils'

describe('timeline-utils', () => {
  it('tickStep 与 formatTick 根据缩放自动切换精细或粗粒度刻度', () => {
    expect(tickStep(1200)).toBe(0.05)
    expect(formatTick(0.25, 0.05)).toBe('0.25s')
    expect(tickStep(300)).toBe(0.2)
    expect(formatTick(0.6, 0.2)).toBe('0.6s')
    expect(tickStep(40)).toBe(2)
    expect(formatTick(0, 2)).toBe('0s')
    expect(formatTick(4, 2)).toBe('4s')
  })

  it('computeTimelineMetrics 正确计算基础比例、上限与缩放后的轨道宽度', () => {
    const base = computeTimelineMetrics(800, 10, 10, 1)
    expect(base.basePxPerSec).toBe(80)
    expect(base.zoom).toBe(1)
    expect(base.pxPerSec).toBe(80)
    expect(base.trackWidth).toBe(800)
    expect(base.maxZoom).toBeGreaterThan(4)

    const zoomed = computeTimelineMetrics(800, 10, 10, 4)
    expect(zoomed.zoom).toBe(4)
    expect(zoomed.pxPerSec).toBe(320)
    expect(zoomed.trackWidth).toBe(3200)

    const clampedLow = computeTimelineMetrics(800, 10, 10, 0.2)
    expect(clampedLow.zoom).toBe(1)

    const clampedHigh = computeTimelineMetrics(800, 10, 10, 999)
    expect(clampedHigh.zoom).toBe(clampedHigh.maxZoom)
  })

  it('computeAnchoredScroll 缩放后保持锚点时刻在视口内同一像素位置', () => {
    // 锚点在 t = 5s，位于视口内 x = 200px；放大到 200px/s 后，5s 位于 1000px，scrollLeft 应为 800
    expect(computeAnchoredScroll(200, 5, 200, 1200)).toBe(800)
    // 超出范围时夹紧到 [0, maxScroll]
    expect(computeAnchoredScroll(200, 0.5, 300, 1200)).toBe(0)
    expect(computeAnchoredScroll(200, 9.5, 100, 1200)).toBe(1200)
  })

  it('visibleTicks 仅生成横向可视区及缓冲范围内的刻度', () => {
    // 0..100s，pxPerSec = 100，可视区 scrollLeft = 2000..2500（即 20s..25s），step = 1s
    const ticks = visibleTicks(2000, 500, 100, 100, 1)
    expect(ticks[0]).toBe(19)
    expect(ticks.at(-1)).toBe(26)
    expect(ticks.length).toBeLessThan(15)
  })

  it('collectVisibleKeyframes 在低缩放下抽稀密集帧并保留首末/选中/拖动帧，放大后全部展开', () => {
    // 10s 内 201 帧（每 0.05s 一帧）
    const keys = Array.from({ length: 201 }, (_, i) => ({ t: i * 0.05 }))

    // 低缩放：pxPerSec = 60（每帧仅 3px），minGapPx = 10 -> 应大幅抽稀
    const coarse = collectVisibleKeyframes(keys, {
      pxPerSec: 60,
      viewStartT: 0,
      viewEndT: 10,
      minGapPx: 10,
      selectedIndex: 53,
    })
    expect(coarse.hasDense).toBe(true)
    expect(coarse.items.length).toBeLessThan(80)
    expect(coarse.items[0].index).toBe(0)
    expect(coarse.items.at(-1)?.index).toBe(200)
    expect(coarse.items.some((it) => it.index === 53)).toBe(true)

    // 高缩放 + 横向裁剪：pxPerSec = 400（每帧 20px >= 10px），视口仅看 2s..3s
    const fine = collectVisibleKeyframes(keys, {
      pxPerSec: 400,
      viewStartT: 2,
      viewEndT: 3,
      minGapPx: 10,
    })
    expect(fine.hasDense).toBe(false)
    // 2.00s..3.00s 共 21 帧全部展开
    expect(fine.items).toHaveLength(21)
    expect(fine.items[0].index).toBe(40)
    expect(fine.items.at(-1)?.index).toBe(60)

    // 拖动中的关键帧使用临时时刻
    const dragging = collectVisibleKeyframes(keys, {
      pxPerSec: 400,
      viewStartT: 2,
      viewEndT: 3,
      minGapPx: 10,
      dragOverride: { index: 50, t: 2.52 },
    })
    const draggedItem = dragging.items.find((it) => it.index === 50)
    expect(draggedItem?.t).toBe(2.52)
  })
})

describe('poseAt (binary search)', () => {
  it('在密集轨迹与边界/重复时刻下准确插值', () => {
    const dense = Array.from({ length: 1001 }, (_, i) => ({
      t: i * 0.01,
      x: i * 0.5,
      y: i * 0.25,
      h: 0.1,
    }))
    expect(poseAt([], 1)).toBeUndefined()
    expect(poseAt(dense, -1)).toEqual({ x: 0, y: 0, hdg: 0.1 })
    expect(poseAt(dense, 20)).toEqual({ x: 500, y: 250, hdg: 0.1 })

    const mid = poseAt(dense, 4.325)
    expect(mid?.x).toBeCloseTo(216.25, 6)
    expect(mid?.y).toBeCloseTo(108.125, 6)

    // 重复时刻取最后一段起点
    const dup = [
      { t: 0, x: 0, y: 0, h: 0 },
      { t: 1, x: 10, y: 0, h: 0.2 },
      { t: 1, x: 20, y: 0, h: 0.5 },
      { t: 2, x: 30, y: 0, h: 0.5 },
    ]
    expect(poseAt(dup, 1)).toEqual({ x: 20, y: 0, hdg: 0.5 })
  })
})

describe('thinCanvasKeyframes', () => {
  it('按屏幕像素间距抽稀画布关键帧并保留首末与选中帧', () => {
    const keys = Array.from({ length: 101 }, (_, i) => ({
      t: i * 0.1,
      x: i * 0.5,
      y: 0,
      h: 0,
    }))
    // px = 0.25 -> 相邻帧间距 2px (< 18px)
    const thinned = thinCanvasKeyframes(keys, 0.25, 37, 18)
    expect(thinned.length).toBeLessThan(25)
    expect(thinned[0].index).toBe(0)
    expect(thinned.at(-1)?.index).toBe(100)
    expect(thinned.some((x) => x.index === 37)).toBe(true)

    // 放大到 px = 0.02 -> 相邻帧间距 25px (>= 18px)，全部保留
    const expanded = thinCanvasKeyframes(keys, 0.02, 37, 18)
    expect(expanded).toHaveLength(101)
  })
})
