import { App } from 'antd'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Keyframe } from '../core/openscenario/edit'
import { snapToFrame } from '../core/openscenario/motion'
import { countTimedSignals } from '../core/openscenario/signals'
import { commitKeyframes } from '../hooks/scene-actions'
import { useSceneModel } from '../hooks/use-scene-model'
import { useSceneEditorStore } from '../stores/scene-editor-store'
import { TimelineToolbar } from './TimelineToolbar'
import {
  TimelineHoverTooltip,
  TimelineRuler,
  TimelineSignalTracks,
  TimelineTrackRow,
} from './TimelineTrackRow'
import {
  computeAnchoredScroll,
  computeTimelineMetrics,
  tickStep,
  visibleTicks,
} from './timeline-utils'

const NAME_COL = 132
const ROW_HEIGHT = 28
const RULER_HEIGHT = 24
const ROW_OVERSCAN = 4
const ZOOM_BUTTON_FACTOR = 1.6
const MAX_FRAME_DT = 0.1
const EMPTY_KEYS: readonly Required<Keyframe>[] = []

type HoverInfo = {
  name: string
  index: number
  t: number
  clusterCount: number
  x: number
  y: number
}

/** 时间轴：播放控制、可缩放标尺与各目标物的关键帧 */
export const Timeline = () => {
  const { message } = App.useApp()
  const { road, scene } = useSceneModel()
  const playing = useSceneEditorStore((s) => s.playing)
  const fps = useSceneEditorStore((s) => s.fps)
  const duration = useSceneEditorStore((s) => s.duration)
  const selected = useSceneEditorStore((s) => s.selected)
  const selectedKey = useSceneEditorStore((s) => s.selectedKey)
  const setUi = useSceneEditorStore((s) => s.setUi)
  const select = useSceneEditorStore((s) => s.select)

  const rootRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const playheadHeadRef = useRef<HTMLSpanElement>(null)
  const playheadLineRef = useRef<HTMLDivElement>(null)
  const pendingScrollRef = useRef<number | null>(null)
  const scrollRafRef = useRef<number>(0)

  const [viewport, setViewport] = useState({ width: 0, height: 0 })
  const [scroll, setScroll] = useState({ left: 0, top: 0 })
  const [zoom, setZoom] = useState(1)
  const [drag, setDrag] = useState<{ name: string; index: number; t: number }>()
  const dragRef = useRef<{ name: string; index: number; t: number } | undefined>(undefined)
  const [hover, setHover] = useState<HoverInfo>()

  // 监听滚动容器可视区尺寸（供缩放与虚拟滚动使用）
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const update = () => setViewport({ width: el.clientWidth, height: el.clientHeight })
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const entities = useMemo(
    () => scene?.scenario.entities.filter((e) => e.kind !== 'misc') ?? [],
    [scene],
  )
  const timedSignalCount = useMemo(
    () =>
      countTimedSignals(
        scene?.scenario.trafficSignalControllers ?? [],
        road?.trafficLights.map((tl) => tl.signal.id) ?? [],
      ),
    [road, scene],
  )

  const lastKeyTime = useMemo(
    () =>
      entities.reduce(
        (maxT, e) => Math.max(maxT, scene?.motions.get(e.name)?.keyframes.at(-1)?.t ?? 0),
        0,
      ),
    [entities, scene],
  )

  const span = Math.max(duration, Math.ceil(lastKeyTime + 1))
  const trackViewportWidth = Math.max(0, viewport.width - NAME_COL)
  const metrics = useMemo(
    () => computeTimelineMetrics(trackViewportWidth, span, fps, zoom),
    [trackViewportWidth, span, fps, zoom],
  )
  const { pxPerSec, trackWidth, maxZoom } = metrics
  const effectiveZoom = metrics.zoom
  const step = tickStep(pxPerSec)

  // 用 ref 保存最新视图参数，供原生 wheel 监听和播放头订阅零重渲染读取
  const viewState = useMemo(
    () => ({ pxPerSec, trackWidth, trackViewportWidth, span, fps, zoom: effectiveZoom, maxZoom }),
    [pxPerSec, trackWidth, trackViewportWidth, span, fps, effectiveZoom, maxZoom],
  )
  const viewStateRef = useRef(viewState)

  /** 将播放头 DOM 同步到指定时刻（纯 transform，不触发 React 重渲染） */
  const syncPlayheadDom = useCallback((t: number, pps: number) => {
    const transform = `translate3d(${t * pps}px, 0, 0)`
    if (playheadHeadRef.current) playheadHeadRef.current.style.transform = transform
    if (playheadLineRef.current) playheadLineRef.current.style.transform = transform
  }, [])

  // 渲染提交后同步视图 ref、写入锚定后的 scrollLeft 并更新播放头位置
  useLayoutEffect(() => {
    viewStateRef.current = viewState
    const el = scrollRef.current
    if (el && pendingScrollRef.current !== null) {
      el.scrollLeft = pendingScrollRef.current
      pendingScrollRef.current = null
    }
    syncPlayheadDom(useSceneEditorStore.getState().time, viewState.pxPerSec)
  }, [viewState, syncPlayheadDom])

  // 直接订阅 store.time 驱动播放头移动；放大播放时自动翻页跟随播放头
  useEffect(() => {
    syncPlayheadDom(useSceneEditorStore.getState().time, pxPerSec)
    return useSceneEditorStore.subscribe((state, prev) => {
      if (state.time === prev.time) return
      const { pxPerSec: pps, trackViewportWidth: vw, trackWidth: tw } = viewStateRef.current
      syncPlayheadDom(state.time, pps)
      if (!state.playing || tw <= vw + 1) return
      const el = scrollRef.current
      if (!el) return
      const x = state.time * pps
      const margin = Math.min(48, vw * 0.15)
      if (x > el.scrollLeft + vw - margin || x < el.scrollLeft) {
        const nextLeft = Math.min(tw - vw, Math.max(0, x - vw * 0.15))
        el.scrollLeft = nextLeft
        setScroll((s) => (Math.abs(s.left - nextLeft) < 1 ? s : { ...s, left: nextLeft }))
      }
    })
  }, [pxPerSec, syncPlayheadDom])

  // 播放：按真实时间推进，到结尾循环
  useEffect(() => {
    if (!playing) return
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      const s = useSceneEditorStore.getState()
      const dt = Math.min((now - last) / 1000, MAX_FRAME_DT)
      last = now
      const next = s.time + dt * s.rate
      s.setUi({ time: next > span ? 0 : next })
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, span])

  /**
   * 以轨道可视区内的某个像素偏移为锚点缩放时间轴
   * @param nextZoomRaw - 目标缩放倍率
   * @param anchorOffsetPx - 锚点距轨道视口左边缘的像素偏移
   */
  const applyZoom = useCallback((nextZoomRaw: number, anchorOffsetPx: number) => {
    const el = scrollRef.current
    if (!el) return
    const {
      pxPerSec: oldPps,
      trackViewportWidth: vw,
      span: curSpan,
      fps: curFps,
    } = viewStateRef.current
    if (vw <= 0 || oldPps <= 0) return

    const clampedAnchor = Math.min(vw, Math.max(0, anchorOffsetPx))
    const anchorTime = (el.scrollLeft + clampedAnchor) / oldPps
    const nextMetrics = computeTimelineMetrics(vw, curSpan, curFps, nextZoomRaw)
    const maxScroll = Math.max(0, nextMetrics.trackWidth - vw)
    const nextScrollLeft = computeAnchoredScroll(
      nextMetrics.pxPerSec,
      anchorTime,
      clampedAnchor,
      maxScroll,
    )

    pendingScrollRef.current = nextScrollLeft
    setHover(undefined)
    setZoom(nextMetrics.zoom)
    setScroll((prev) => ({ ...prev, left: nextScrollLeft }))
  }, [])

  /** 工具栏缩放：优先以播放头（若在视口内）为锚点，否则以视口中心为锚点 */
  const zoomByFactor = useCallback(
    (factor: number) => {
      const el = scrollRef.current
      if (!el) return
      const { pxPerSec: pps, trackViewportWidth: vw, zoom: curZoom } = viewStateRef.current
      const playheadOffset = useSceneEditorStore.getState().time * pps - el.scrollLeft
      const anchor =
        playheadOffset >= 0 && playheadOffset <= vw ? playheadOffset : Math.max(0, vw / 2)
      applyZoom(curZoom * factor, anchor)
    },
    [applyZoom],
  )

  const resetZoom = useCallback(() => {
    pendingScrollRef.current = 0
    setHover(undefined)
    setZoom(1)
    setScroll((prev) => ({ ...prev, left: 0 }))
  }, [])

  // 非 passive 滚轮事件：支持 Ctrl/⌘/Alt + 滚轮（含触控板捏合）与标尺滚轮缩放、Shift + 滚轮横向滚动
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null
      const onRuler = !!target?.closest('[data-timeline-ruler]')
      const wantZoom =
        e.ctrlKey || e.metaKey || e.altKey || (onRuler && Math.abs(e.deltaY) >= Math.abs(e.deltaX))
      if (wantZoom) {
        e.preventDefault()
        const rect = el.getBoundingClientRect()
        const anchorOffset = e.clientX - rect.left - NAME_COL
        const factor = Math.exp(-e.deltaY * 0.0025)
        applyZoom(viewStateRef.current.zoom * factor, anchorOffset)
        return
      }
      if (e.shiftKey && e.deltaY !== 0) {
        e.preventDefault()
        el.scrollLeft += e.deltaY
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [applyZoom])

  // 清理 rAF 滚动节流句柄
  useEffect(() => () => cancelAnimationFrame(scrollRafRef.current), [])

  const handleScroll = () => {
    if (pendingScrollRef.current !== null) return
    if (scrollRafRef.current) return
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = 0
      const el = scrollRef.current
      if (!el) return
      setHover(undefined)
      setScroll({ left: el.scrollLeft, top: el.scrollTop })
    })
  }

  /**
   * 指针位置转时刻（吸附到帧），自动计入横向滚动偏移
   * @param clientX - 指针 x
   * @returns 时刻
   */
  const timeAt = useCallback((clientX: number) => {
    const el = scrollRef.current
    if (!el) return 0
    const { pxPerSec: pps, span: curSpan, fps: curFps } = viewStateRef.current
    const rect = el.getBoundingClientRect()
    const x = clientX - rect.left - NAME_COL + el.scrollLeft
    return Math.min(curSpan, snapToFrame(x / pps, curFps))
  }, [])

  /** 标尺：按下并拖动移动播放头 */
  const handleRulerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId)
      setUi({ time: timeAt(e.clientX), playing: false })
    },
    [setUi, timeAt],
  )
  const handleRulerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.buttons === 1) setUi({ time: timeAt(e.clientX) })
    },
    [setUi, timeAt],
  )

  const handleSelectEntity = useCallback(
    (name: string) => {
      select(name)
      setUi({ canvasFocus: { name, nonce: Date.now() } })
    },
    [select, setUi],
  )

  const handleTrackPointerDown = useCallback(
    (ev: ReactPointerEvent<HTMLDivElement>, name: string) => {
      select(name)
      setUi({ time: timeAt(ev.clientX), playing: false })
    },
    [select, setUi, timeAt],
  )

  /** 关键帧菱形：拖动改时刻（首帧固定在 0） */
  const handleKeyDown = useCallback(
    (e: ReactPointerEvent, name: string, index: number, t: number) => {
      e.stopPropagation()
      select(name, index)
      setUi({ time: t, playing: false })
      if (index === 0) return
      ;(e.target as Element).setPointerCapture(e.pointerId)
      const next = { name, index, t }
      dragRef.current = next
      setDrag(next)
    },
    [select, setUi],
  )
  const handleKeyMove = useCallback(
    (e: ReactPointerEvent) => {
      const cur = dragRef.current
      if (!cur) return
      const next = { ...cur, t: timeAt(e.clientX) }
      dragRef.current = next
      setDrag(next)
    },
    [timeAt],
  )
  const handleKeyUp = useCallback(() => {
    const cur = dragRef.current
    if (!cur) return
    dragRef.current = undefined
    setDrag(undefined)
    const keys = scene?.motions.get(cur.name)?.keyframes ?? []
    if (Math.abs(keys[cur.index].t - cur.t) < 1e-6) return
    if (cur.t <= 0 || keys.some((k, i) => i !== cur.index && Math.abs(k.t - cur.t) < 1e-6)) {
      message.warning('关键帧时刻须大于 0 且不能与其他关键帧重合')
      return
    }
    const next: Keyframe[] = keys.map((k) => ({ ...k }))
    next[cur.index] = { ...next[cur.index], t: cur.t }
    commitKeyframes(cur.name, next, `调整 ${cur.name} 关键帧时刻`)
    setUi({ time: cur.t })
  }, [scene, message, setUi])

  const frameStep = useCallback(
    (dir: number) => {
      const current = useSceneEditorStore.getState().time
      setUi({
        time: Math.min(span, Math.max(0, snapToFrame(current + dir / fps, fps))),
        playing: false,
      })
    },
    [span, fps, setUi],
  )

  // 横向可视区（含少量左右缓冲，避免边缘菱形突然消失）
  const padT = pxPerSec > 0 ? 24 / pxPerSec : 0
  const viewStartT = Math.max(0, scroll.left / pxPerSec - padT)
  const viewEndT = Math.min(span, (scroll.left + trackViewportWidth) / pxPerSec + padT)

  const ticks = useMemo(
    () => visibleTicks(scroll.left, trackViewportWidth, span, pxPerSec, step),
    [scroll.left, trackViewportWidth, span, pxPerSec, step],
  )

  // 垂直虚拟滚动：仅渲染可视区内的目标物行 + 下方的红绿灯配时轨道
  const bodyViewportHeight = Math.max(0, viewport.height - RULER_HEIGHT)
  const startRow = Math.max(0, Math.floor(scroll.top / ROW_HEIGHT) - ROW_OVERSCAN)
  const endRow = Math.min(
    entities.length,
    Math.ceil((scroll.top + bodyViewportHeight) / ROW_HEIGHT) + ROW_OVERSCAN,
  )
  const visibleEntities = entities.slice(startRow, endRow)
  const totalRows = entities.length + timedSignalCount
  const bodyHeight = Math.max(totalRows * ROW_HEIGHT, ROW_HEIGHT)

  /** 记录关键帧悬停提示位置（全局仅渲染一个浮动标签，避免数千个 Tooltip 实例） */
  const showHover = useCallback(
    (target: HTMLElement, name: string, index: number, t: number, clusterCount: number) => {
      const rootRect = rootRef.current?.getBoundingClientRect()
      if (!rootRect) return
      const rect = target.getBoundingClientRect()
      const rawX = rect.left + rect.width / 2 - rootRect.left
      const x = rootRect.width > 160 ? Math.min(rootRect.width - 80, Math.max(80, rawX)) : rawX
      setHover({
        name,
        index,
        t,
        clusterCount,
        x,
        y: rect.top - rootRect.top,
      })
    },
    [],
  )

  const clearHover = useCallback(() => setHover(undefined), [])

  return (
    <div ref={rootRef} className="relative flex h-full flex-col">
      <TimelineToolbar
        zoom={effectiveZoom}
        maxZoom={maxZoom}
        onFrameStep={frameStep}
        onZoomIn={() => zoomByFactor(ZOOM_BUTTON_FACTOR)}
        onZoomOut={() => zoomByFactor(1 / ZOOM_BUTTON_FACTOR)}
        onZoomReset={resetZoom}
      />

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="relative min-h-0 flex-1 overflow-auto"
      >
        <div style={{ width: NAME_COL + trackWidth }} className="relative min-h-full">
          <TimelineRuler
            nameColWidth={NAME_COL}
            ticks={ticks}
            pxPerSec={pxPerSec}
            step={step}
            playheadHeadRef={playheadHeadRef}
            onPointerDown={handleRulerDown}
            onPointerMove={handleRulerMove}
          />

          {/* 轨道主体：纵向虚拟化 + 横向裁剪 */}
          <div className="relative" style={{ height: bodyHeight }}>
            {visibleEntities.map((e, offset) => {
              const rowIndex = startRow + offset
              const motion = scene?.motions.get(e.name)
              const keys = motion?.keyframes ?? EMPTY_KEYS
              const active = e.name === selected
              const dragOverride =
                drag && drag.name === e.name ? { index: drag.index, t: drag.t } : undefined
              return (
                <TimelineTrackRow
                  key={e.name}
                  name={e.name}
                  top={rowIndex * ROW_HEIGHT}
                  rowHeight={ROW_HEIGHT}
                  nameColWidth={NAME_COL}
                  keyframes={keys}
                  simulated={motion?.simulated}
                  simEvents={motion?.simEvents}
                  active={active}
                  selectedKey={active ? selectedKey : undefined}
                  pxPerSec={pxPerSec}
                  viewStartT={viewStartT}
                  viewEndT={viewEndT}
                  dragOverride={dragOverride}
                  onSelectEntity={handleSelectEntity}
                  onTrackPointerDown={handleTrackPointerDown}
                  onKeyDown={handleKeyDown}
                  onKeyMove={handleKeyMove}
                  onKeyUp={handleKeyUp}
                  onKeyHover={showHover}
                  onKeyLeave={clearHover}
                />
              )
            })}

            <TimelineSignalTracks
              road={road}
              scene={scene}
              startRow={entities.length}
              rowHeight={ROW_HEIGHT}
              nameColWidth={NAME_COL}
              span={span}
              pxPerSec={pxPerSec}
              viewStartT={viewStartT}
              viewEndT={viewEndT}
              timeAt={timeAt}
            />

            {totalRows === 0 && (
              <p className="py-2 ps-[144px] text-xs text-fg-3">暂无动态目标物或信号配时</p>
            )}

            {/* 播放头竖线（位于粘性名称列 z-10 之下，滚动到左侧时自然被遮挡） */}
            <div
              ref={playheadLineRef}
              className="pointer-events-none absolute top-0 bottom-0 z-[5] w-px bg-danger will-change-transform"
              style={{ left: NAME_COL }}
            />
          </div>
        </div>
      </div>

      {/* 全局共享的单例悬停提示，替代每帧挂载 AntD Tooltip */}
      {hover && <TimelineHoverTooltip hover={hover} />}
    </div>
  )
}
