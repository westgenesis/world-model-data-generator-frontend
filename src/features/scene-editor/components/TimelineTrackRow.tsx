import type { PointerEvent as ReactPointerEvent, RefObject } from 'react'
import { memo, useMemo } from 'react'
import type { Keyframe } from '../core/openscenario/edit'
import type { SignalTimingPlan } from '../core/openscenario/signals'
import {
  expandSignalBands,
  findSignalTiming,
  SIGNAL_LAMP_LABELS,
} from '../core/openscenario/signals'
import type { SimulatedEventMark } from '../core/openscenario/simulate'
import type { SignalLampState } from '../core/openscenario/types'
import type { RoadModel, SceneModel } from '../hooks/use-scene-model'
import { useSceneEditorStore } from '../stores/scene-editor-store'
import { collectVisibleKeyframes, formatTick } from './timeline-utils'

interface TimelineRulerProps {
  nameColWidth: number
  ticks: readonly number[]
  pxPerSec: number
  step: number
  playheadHeadRef: RefObject<HTMLSpanElement | null>
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void
  onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => void
}

/** 顶部粘性标尺行：左侧固定标题格 + 右侧可视刻度与播放头菱形 */
export const TimelineRuler = memo(function TimelineRuler({
  nameColWidth,
  ticks,
  pxPerSec,
  step,
  playheadHeadRef,
  onPointerDown,
  onPointerMove,
}: TimelineRulerProps) {
  return (
    <div className="sticky top-0 z-20 flex h-6 border-b border-line bg-sunken">
      <div
        className="sticky left-0 z-30 shrink-0 border-r border-line bg-card px-3 text-[11px] leading-6 text-fg-3"
        style={{ width: nameColWidth }}
      >
        目标物
      </div>
      <div
        data-timeline-ruler
        className="relative flex-1 cursor-ew-resize overflow-hidden select-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
      >
        {ticks.map((t) => (
          <span
            key={t}
            className="pointer-events-none absolute top-0 h-full border-l border-line-strong ps-1 text-[10px] leading-6 whitespace-nowrap text-fg-3"
            style={{ left: t * pxPerSec }}
          >
            {formatTick(t, step)}
          </span>
        ))}
        <span
          ref={playheadHeadRef}
          className="pointer-events-none absolute top-0 left-0 z-10 will-change-transform"
        >
          <span className="-mt-0.5 -ml-1 block size-2 rotate-45 bg-danger" />
        </span>
      </div>
    </div>
  )
})

/** 关键帧菱形抽稀时的最小像素间距 */
const MIN_KEY_GAP_PX = 10

interface TimelineTrackRowProps {
  name: string
  top: number
  rowHeight: number
  nameColWidth: number
  keyframes: readonly Required<Keyframe>[]
  simulated?: boolean
  simEvents?: readonly SimulatedEventMark[]
  active: boolean
  selectedKey?: number
  pxPerSec: number
  viewStartT: number
  viewEndT: number
  dragOverride?: { index: number; t: number }
  onSelectEntity: (name: string) => void
  onTrackPointerDown: (e: ReactPointerEvent<HTMLDivElement>, name: string) => void
  onKeyDown: (e: ReactPointerEvent, name: string, index: number, t: number) => void
  onKeyMove: (e: ReactPointerEvent) => void
  onKeyUp: () => void
  onKeyHover: (
    target: HTMLElement,
    name: string,
    index: number,
    t: number,
    clusterCount: number,
  ) => void
  onKeyLeave: () => void
}

/**
 * 单个目标物的时间轴轨道行：包含左侧粘性名称列与右侧按可视区裁剪/抽稀的关键帧
 */
export const TimelineTrackRow = memo(function TimelineTrackRow({
  name,
  top,
  rowHeight,
  nameColWidth,
  keyframes,
  simulated,
  simEvents,
  active,
  selectedKey,
  pxPerSec,
  viewStartT,
  viewEndT,
  dragOverride,
  onSelectEntity,
  onTrackPointerDown,
  onKeyDown,
  onKeyMove,
  onKeyUp,
  onKeyHover,
  onKeyLeave,
}: TimelineTrackRowProps) {
  const { items: visibleKeys, hasDense } = useMemo(
    () =>
      simulated
        ? { items: [], hasDense: false }
        : collectVisibleKeyframes(keyframes, {
            pxPerSec,
            viewStartT,
            viewEndT,
            minGapPx: MIN_KEY_GAP_PX,
            selectedIndex: active ? selectedKey : undefined,
            dragOverride,
          }),
    [simulated, keyframes, pxPerSec, viewStartT, viewEndT, active, selectedKey, dragOverride],
  )

  const barLeft = keyframes.length >= 2 ? keyframes[0].t * pxPerSec : 0
  const barWidth =
    keyframes.length >= 2 ? (keyframes[keyframes.length - 1].t - keyframes[0].t) * pxPerSec : 0

  return (
    <div
      className="absolute right-0 left-0 flex border-b border-line"
      style={{ top, height: rowHeight }}
    >
      {/* 左侧粘性名称列：外层使用不透明 bg-card，避免暗色模式下横向滚动时轨迹透出 */}
      <div
        className="sticky left-0 z-10 shrink-0 border-r border-line bg-card"
        style={{ width: nameColWidth }}
      >
        <button
          type="button"
          onClick={() => onSelectEntity(name)}
          className={`block size-full cursor-pointer truncate px-3 text-left text-xs transition-colors hover:bg-sunken ${
            active ? 'bg-primary-soft font-medium text-primary' : 'text-fg-2'
          }`}
        >
          {name}
        </button>
      </div>

      {/* 右侧轨道区域 */}
      <div
        className={`relative flex-1 select-none ${active ? 'bg-primary-soft/50' : ''}`}
        onPointerDown={(ev) => onTrackPointerDown(ev, name)}
      >
        {keyframes.length >= 2 && (
          <div
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 ${
              simulated
                ? active
                  ? 'h-2 rounded-full bg-cyan-500/75'
                  : 'h-1.5 rounded-full bg-cyan-500/45'
                : hasDense
                  ? active
                    ? 'h-2 rounded-sm bg-primary/25'
                    : 'h-2 rounded-sm bg-line-strong/65'
                  : active
                    ? 'h-0.5 bg-primary'
                    : 'h-0.5 bg-line-strong'
            }`}
            style={{ left: barLeft, width: barWidth }}
          />
        )}
        {simulated &&
          simEvents?.map((ev, i) => (
            <span
              key={i}
              title={`${ev.name} · ${ev.t.toFixed(1)} s`}
              className="absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-card bg-cyan-600 shadow-xs"
              style={{ left: ev.t * pxPerSec }}
            />
          ))}
        {visibleKeys.map(({ index: i, t, clusterCount }) => {
          const on = active && i === selectedKey
          return (
            <span
              key={i}
              role="button"
              tabIndex={-1}
              aria-label={`${name} 第 ${i + 1} 帧`}
              className={`absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border transition-transform hover:scale-125 ${
                on
                  ? 'z-1 scale-125 border-danger bg-danger'
                  : active
                    ? 'border-primary bg-card'
                    : 'border-fg-3 bg-card'
              } ${i === 0 ? 'cursor-pointer' : 'cursor-ew-resize'}`}
              style={{ left: t * pxPerSec }}
              onPointerDown={(ev) => onKeyDown(ev, name, i, keyframes[i].t)}
              onPointerMove={onKeyMove}
              onPointerUp={onKeyUp}
              onPointerEnter={(ev) => onKeyHover(ev.currentTarget, name, i, t, clusterCount)}
              onPointerLeave={onKeyLeave}
            />
          )
        })}
      </div>
    </div>
  )
})

const BAND_COLORS: Record<SignalLampState, string> = {
  green: '#22c55e',
  yellow: '#f59e0b',
  red: '#ef4444',
  'red-yellow': '#f97316',
  'flashing-yellow': '#eab308',
  off: '#94a3b8',
}

interface TimelineSignalRowProps {
  label: string
  top: number
  rowHeight: number
  nameColWidth: number
  plan: SignalTimingPlan
  span: number
  active: boolean
  pxPerSec: number
  viewStartT: number
  viewEndT: number
  onSelect: () => void
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void
}

/** 批量渲染红绿灯配时轨道行 */
export const TimelineSignalTracks = memo(function TimelineSignalTracks({
  road,
  scene,
  startRow,
  rowHeight,
  nameColWidth,
  span,
  pxPerSec,
  viewStartT,
  viewEndT,
  timeAt,
}: {
  road: RoadModel | undefined
  scene: SceneModel | undefined
  startRow: number
  rowHeight: number
  nameColWidth: number
  span: number
  pxPerSec: number
  viewStartT: number
  viewEndT: number
  timeAt: (clientX: number) => number
}) {
  const selectedRoadItem = useSceneEditorStore((s) => s.selectedRoadItem)
  const selectRoadItem = useSceneEditorStore((s) => s.selectRoadItem)
  const setUi = useSceneEditorStore((s) => s.setUi)

  const tracks = useMemo(() => {
    const controllers = scene?.scenario.trafficSignalControllers ?? []
    if (!road || !controllers.length) return []
    return road.trafficLights.flatMap((tl) => {
      const plan = findSignalTiming(controllers, tl.signal.id)
      return plan && plan.cycleDuration > 0 ? [{ tl, plan }] : []
    })
  }, [road, scene])

  return tracks.map(({ tl, plan }, idx) => {
    const active =
      selectedRoadItem?.kind === 'signal' &&
      selectedRoadItem.roadId === tl.roadId &&
      selectedRoadItem.id === tl.signal.id
    return (
      <TimelineSignalRow
        key={`${tl.roadId}/${tl.signal.id}`}
        label={tl.signal.name || `红绿灯 #${tl.signal.id}`}
        top={(startRow + idx) * rowHeight}
        rowHeight={rowHeight}
        nameColWidth={nameColWidth}
        plan={plan}
        span={span}
        active={active}
        pxPerSec={pxPerSec}
        viewStartT={viewStartT}
        viewEndT={viewEndT}
        onSelect={() => {
          selectRoadItem({ kind: 'signal', roadId: tl.roadId, id: tl.signal.id })
          setUi({
            inspectorTab: 'road',
            canvasFocus: { x: tl.headX, y: tl.headY, nonce: Date.now() },
          })
        }}
        onPointerDown={(ev) => {
          selectRoadItem({ kind: 'signal', roadId: tl.roadId, id: tl.signal.id })
          setUi({ time: timeAt(ev.clientX), playing: false })
        }}
      />
    )
  })
})
/** 关键帧悬停浮动提示（全局单例） */
export const TimelineHoverTooltip = ({
  hover,
}: {
  hover: { index: number; t: number; clusterCount: number; x: number; y: number }
}) => (
  <div
    className="pointer-events-none absolute z-40 -translate-x-1/2 -translate-y-full rounded bg-fg px-2 py-0.5 text-[11px] whitespace-nowrap text-card shadow-pop"
    style={{ left: hover.x, top: Math.max(4, hover.y - 6) }}
  >
    第 {hover.index + 1} 帧 · {hover.t.toFixed(2)} s
    {hover.clusterCount > 1 && `（附近 ${hover.clusterCount} 帧，放大查看）`}
  </div>
)

/** 红绿灯配时轨道行：沿时间轴展示红/黄/绿相位色带，点击选中并定位到该信号灯 */
export const TimelineSignalRow = memo(function TimelineSignalRow({
  label,
  top,
  rowHeight,
  nameColWidth,
  plan,
  span,
  active,
  pxPerSec,
  viewStartT,
  viewEndT,
  onSelect,
  onPointerDown,
}: TimelineSignalRowProps) {
  const bands = useMemo(
    () => expandSignalBands(plan, span).filter((b) => b.end >= viewStartT && b.start <= viewEndT),
    [plan, span, viewStartT, viewEndT],
  )

  return (
    <div
      style={{ top, height: rowHeight }}
      className={`absolute right-0 left-0 flex border-b border-line/60 text-xs ${
        active ? 'bg-primary-soft/60' : ''
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        style={{ width: nameColWidth }}
        className={`sticky left-0 z-10 flex shrink-0 cursor-pointer items-center gap-1.5 truncate border-r border-line px-3 text-left transition-colors hover:text-primary ${
          active ? 'bg-primary-soft font-medium text-primary' : 'bg-card text-fg-2'
        }`}
      >
        <span className="inline-block size-2 shrink-0 rounded-full bg-warning" />
        <span className="truncate">{label}</span>
      </button>
      <div className="relative flex-1 overflow-hidden" onPointerDown={onPointerDown}>
        {bands.map((b, idx) => (
          <div
            key={idx}
            title={`${label} · ${SIGNAL_LAMP_LABELS[b.lamp]}（${b.start.toFixed(1)}–${b.end.toFixed(1)} s）`}
            className="absolute top-1.5 bottom-1.5 rounded-[2px] opacity-85"
            style={{
              left: b.start * pxPerSec,
              width: Math.max(2, (b.end - b.start) * pxPerSec - 1),
              backgroundColor: BAND_COLORS[b.lamp],
            }}
          />
        ))}
      </div>
    </div>
  )
})
