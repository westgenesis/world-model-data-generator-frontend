import { Check, Layers, X } from 'lucide-react'
import { useEffect } from 'react'
import type { TrafficLightKind } from '../../core/opendrive/types'
import { SIGNAL_LAMP_LABELS, signalStateAt } from '../../core/openscenario/signals'
import type { SignalLampState, TrafficSignalController } from '../../core/openscenario/types'
import type { RoadItemSelection } from '../../stores/scene-editor-store'
import { useSceneEditorStore } from '../../stores/scene-editor-store'
import type { CanvasView } from './DynamicLayers'
import type { TrafficLightCluster } from './traffic-light-clusters'

const LIGHT_KIND_LABEL: Record<TrafficLightKind, string> = {
  standard: '标准三灯',
  straight: '直行箭头',
  left: '左转箭头',
  right: '右转箭头',
}

const LAMP_DOT_CLASS: Record<SignalLampState, string> = {
  red: 'bg-danger',
  yellow: 'bg-warning',
  green: 'bg-success',
  'red-yellow': 'bg-warning',
  'flashing-yellow': 'bg-warning',
  off: 'bg-fg-3/40',
}

interface TrafficLightClusterPopoverProps {
  cluster: TrafficLightCluster
  controllers: readonly TrafficSignalController[]
  initSignalStates?: ReadonlyMap<string, SignalLampState>
  view: CanvasView
  canvasWidth: number
  canvasHeight: number
  selected?: RoadItemSelection
  onSelect: (item: RoadItemSelection) => void
  onOpenRoadTab: () => void
  onClose: () => void
}

/**
 * 同杆/近距离重叠红绿灯的展开点选浮层：
 * 按安装高度 zOffset 从高到低列出组内信号灯，方便在 2D 俯视下逐个选中与核对属性。
 */
export const TrafficLightClusterPopover = ({
  cluster,
  controllers,
  initSignalStates,
  view,
  canvasWidth,
  canvasHeight,
  selected,
  onSelect,
  onOpenRoadTab,
  onClose,
}: TrafficLightClusterPopoverProps) => {
  const time = useSceneEditorStore((s) => s.time)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const sx = view.x + cluster.anchorX * view.scale
  const sy = view.y - cluster.anchorY * view.scale
  const cardW = 264
  const estH = Math.min(280, 44 + cluster.items.length * 50)
  const left = Math.min(Math.max(12, sx + 22), Math.max(12, canvasWidth - cardW - 12))
  const top = Math.min(Math.max(12, sy - 20), Math.max(12, canvasHeight - estH - 42))

  return (
    <div
      style={{ left, top, width: cardW }}
      className="absolute z-20 overflow-hidden rounded-xl border border-line bg-card/95 shadow-lg backdrop-blur-sm"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-fg">
          <Layers size={14} strokeWidth={1.75} className="text-fg-2" />
          <span>同杆/重叠信号灯</span>
          <span className="rounded-full bg-sunken px-1.5 py-0.5 text-[11px] font-semibold text-fg-2 tabular-nums">
            {cluster.items.length}
          </span>
        </div>
        <button
          type="button"
          aria-label="关闭信号灯展开列表"
          onClick={onClose}
          className="flex size-5 items-center justify-center rounded text-fg-3 transition-colors hover:bg-sunken hover:text-fg"
        >
          <X size={13} strokeWidth={1.75} />
        </button>
      </div>

      <div className="max-h-60 divide-y divide-line/60 overflow-y-auto py-1">
        {cluster.items.map((item) => {
          const { roadId, signal: sig } = item
          const active =
            selected?.kind === 'signal' && selected.roadId === roadId && selected.id === sig.id
          const state = signalStateAt(controllers, initSignalStates, sig.id, time)
          const dotClass = state.lit ? LAMP_DOT_CLASS[state.lamp] : LAMP_DOT_CLASS.off

          return (
            <button
              key={`${roadId}/${sig.id}`}
              type="button"
              onClick={() => {
                onSelect({ kind: 'signal', roadId, id: sig.id })
                onOpenRoadTab()
              }}
              className={`flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors ${
                active ? 'bg-sunken text-fg' : 'text-fg hover:bg-sunken/60'
              }`}
            >
              <span
                title={SIGNAL_LAMP_LABELS[state.lamp]}
                className={`size-2.5 shrink-0 rounded-full ${dotClass}`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs font-medium">
                  <span className="shrink-0 tabular-nums">ID {sig.id}</span>
                  {sig.name && (
                    <span title={sig.name} className="truncate font-normal text-fg-2">
                      {sig.name}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-fg-3 tabular-nums">
                  <span>道路 {roadId}</span>
                  <span>·</span>
                  <span>{LIGHT_KIND_LABEL[sig.lightKind]}</span>
                  <span>·</span>
                  <span>z {sig.zOffset.toFixed(2)} m</span>
                </div>
              </div>
              {active && <Check size={14} strokeWidth={2} className="shrink-0 text-primary" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
