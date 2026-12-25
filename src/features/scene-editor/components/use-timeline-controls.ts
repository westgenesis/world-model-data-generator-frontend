import type { Dispatch, RefObject, SetStateAction } from 'react'
import { useCallback, useEffect, useLayoutEffect } from 'react'
import { useSceneEditorStore } from '../stores/scene-editor-store'

const MAX_FRAME_DT = 0.1

export interface TimelineViewState {
  pxPerSec: number
  trackWidth: number
  trackViewportWidth: number
  span: number
  fps: number
  zoom: number
  maxZoom: number
}

interface TimelineControlsParams {
  scrollRef: RefObject<HTMLDivElement | null>
  playheadHeadRef: RefObject<HTMLSpanElement | null>
  playheadLineRef: RefObject<HTMLDivElement | null>
  pendingScrollRef: RefObject<number | null>
  viewState: TimelineViewState
  viewStateRef: RefObject<TimelineViewState>
  nameColWidth: number
  playing: boolean
  span: number
  applyZoom: (nextZoomRaw: number, anchorOffsetPx: number) => void
  setScroll: Dispatch<SetStateAction<{ left: number; top: number }>>
}

/**
 * 时间轴播放循环、播放头 DOM 零重渲染同步与滚轮缩放副作用
 * @param params - 时间轴 DOM 引用与视图状态
 */
export const useTimelineEffects = ({
  scrollRef,
  playheadHeadRef,
  playheadLineRef,
  pendingScrollRef,
  viewState,
  viewStateRef,
  nameColWidth,
  playing,
  span,
  applyZoom,
  setScroll,
}: TimelineControlsParams) => {
  const syncPlayheadDom = useCallback(
    (t: number, pps: number) => {
      const transform = `translate3d(${t * pps}px, 0, 0)`
      if (playheadHeadRef.current) playheadHeadRef.current.style.transform = transform
      if (playheadLineRef.current) playheadLineRef.current.style.transform = transform
    },
    [playheadHeadRef, playheadLineRef],
  )

  useLayoutEffect(() => {
    viewStateRef.current = viewState
    const el = scrollRef.current
    if (el && pendingScrollRef.current !== null) {
      el.scrollLeft = pendingScrollRef.current
      pendingScrollRef.current = null
    }
    syncPlayheadDom(useSceneEditorStore.getState().time, viewState.pxPerSec)
  }, [viewState, viewStateRef, scrollRef, pendingScrollRef, syncPlayheadDom])

  // 直接订阅 store.time 驱动播放头移动；放大播放时自动翻页跟随播放头
  useEffect(() => {
    syncPlayheadDom(useSceneEditorStore.getState().time, viewState.pxPerSec)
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
  }, [viewState.pxPerSec, viewStateRef, scrollRef, syncPlayheadDom, setScroll])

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
        const anchorOffset = e.clientX - rect.left - nameColWidth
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
  }, [scrollRef, viewStateRef, nameColWidth, applyZoom])
}
