import { App } from 'antd'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
import { useTimelineEffects } from './use-timeline-controls'

const NAME_COL = 132
const ROW_HEIGHT = 28
const RULER_HEIGHT = 24
const ROW_OVERSCAN = 4
const ZOOM_BUTTON_FACTOR = 1.6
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

  const viewState = useMemo(
    () => ({ pxPerSec, trackWidth, trackViewportWidth, span, fps, zoom: effectiveZoom, maxZoom }),
    [pxPerSec, trackWidth, trackViewportWidth, span, fps, effectiveZoom, maxZoom],
  )
  const viewStateRef = useRef(viewState)

  /** 以轨道可视区内的某个像素偏移为锚点缩放时间轴 */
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

  useTimelineEffects({
    scrollRef,
    playheadHeadRef,
    playheadLineRef,
    pendingScrollRef,
    viewState,
    viewStateRef,
    nameColWidth: NAME_COL,
    playing,
    span,
    applyZoom,
    setScroll,
  })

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

  useEffect(() => () => cancelAnimationFrame(scrollRafRef.current), [])

  const handleScroll = () => {
    if (pendingScrollRef.current !== null || scrollRafRef.current) return
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = 0
      const el = scrollRef.current
      if (!el) return
      setHover(undefined)
      setScroll({ left: el.scrollLeft, top: el.scrollTop })
    })
  }

  /** 指针位置转时刻（吸附到帧），自动计入横向滚动偏移 */
  const timeAt = useCallback((clientX: number) => {
    const el = scrollRef.current
    if (!el) return 0
    const { pxPerSec: pps, span: curSpan, fps: curFps } = viewStateRef.current
    const rect = el.getBoundingClientRect()
    const x = clientX - rect.left - NAME_COL + el.scrollLeft
    return Math.min(curSpan, snapToFrame(x / pps, curFps))
  }, [])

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

  const padT = pxPerSec > 0 ? 24 / pxPerSec : 0
  const viewStartT = Math.max(0, scroll.left / pxPerSec - padT)
  const viewEndT = Math.min(span, (scroll.left + trackViewportWidth) / pxPerSec + padT)

  const ticks = useMemo(
    () => visibleTicks(scroll.left, trackViewportWidth, span, pxPerSec, step),
    [scroll.left, trackViewportWidth, span, pxPerSec, step],
  )

  const bodyViewportHeight = Math.max(0, viewport.height - RULER_HEIGHT)
  const startRow = Math.max(0, Math.floor(scroll.top / ROW_HEIGHT) - ROW_OVERSCAN)
  const endRow = Math.min(
    entities.length,
    Math.ceil((scroll.top + bodyViewportHeight) / ROW_HEIGHT) + ROW_OVERSCAN,
  )
  const visibleEntities = entities.slice(startRow, endRow)
  const totalRows = entities.length + timedSignalCount
  const bodyHeight = Math.max(totalRows * ROW_HEIGHT, ROW_HEIGHT)

  const showHover = useCallback(
    (target: HTMLElement, name: string, index: number, t: number, clusterCount: number) => {
      const rootRect = rootRef.current?.getBoundingClientRect()
      if (!rootRect) return
      const rect = target.getBoundingClientRect()
      const rawX = rect.left + rect.width / 2 - rootRect.left
      const x = rootRect.width > 160 ? Math.min(rootRect.width - 80, Math.max(80, rawX)) : rawX
      setHover({ name, index, t, clusterCount, x, y: rect.top - rootRect.top })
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

            <div
              ref={playheadLineRef}
              className="pointer-events-none absolute top-0 bottom-0 z-[5] w-px bg-danger will-change-transform"
              style={{ left: NAME_COL }}
            />
          </div>
        </div>
      </div>

      {hover && <TimelineHoverTooltip hover={hover} />}
    </div>
  )
}
