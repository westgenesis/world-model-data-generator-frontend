import { memo } from 'react'
import { Circle, Group, Layer, Line, Rect } from 'react-konva'
import type { TrafficLightKind } from '../../core/opendrive/types'
import { signalStateAt } from '../../core/openscenario/signals'
import type { SignalLampState, TrafficSignalController } from '../../core/openscenario/types'
import { moveRoadSignalByWorld } from '../../hooks/road-actions'
import type { ResolvedTrafficLight } from '../../hooks/use-scene-model'
import type { CanvasTool, RoadItemSelection } from '../../stores/scene-editor-store'
import { useSceneEditorStore } from '../../stores/scene-editor-store'
import type { CanvasView } from './DynamicLayers'
import type { CanvasColors } from './palette'

interface TrafficLightsLayerProps {
  lights: readonly ResolvedTrafficLight[]
  controllers: readonly TrafficSignalController[]
  initSignalStates?: ReadonlyMap<string, SignalLampState>
  view: CanvasView
  px: number
  tool: CanvasTool
  selected?: RoadItemSelection
  colors: CanvasColors
  onSelect: (item: RoadItemSelection) => void
  onOpenRoadTab: () => void
}

/** 方向箭头灯在单灯面内的小箭头顶点（归一化到 [-1, 1]，+x 为行驶方向，+y 为左） */
const lampArrowPoints = (kind: TrafficLightKind, r: number): number[] | undefined => {
  if (kind === 'standard') return undefined
  // 在信号灯面上，从迎面驶来车辆的视角：向上（+x 方向对应直行）或左右（+y 左、-y 右）
  const s = r * 0.72
  if (kind === 'straight') {
    return [
      s,
      0,
      -s * 0.1,
      s * 0.62,
      -s * 0.1,
      s * 0.24,
      -s * 0.78,
      s * 0.24,
      -s * 0.78,
      -s * 0.24,
      -s * 0.1,
      -s * 0.24,
      -s * 0.1,
      -s * 0.62,
    ]
  }
  const dir = kind === 'left' ? 1 : -1
  return [
    0,
    dir * s,
    s * 0.62,
    -dir * s * 0.1,
    s * 0.24,
    -dir * s * 0.1,
    s * 0.24,
    -dir * s * 0.78,
    -s * 0.24,
    -dir * s * 0.78,
    -s * 0.24,
    -dir * s * 0.1,
    -s * 0.62,
    -dir * s * 0.1,
  ]
}

/**
 * 动态红绿灯层：独立订阅播放时刻 time，播放时实时切换红/黄/绿与黄闪状态，
 * 不触发底层路网重绘。位于实体之上（悬臂/立柱在路面上方）。
 */
export const TrafficLightsLayer = memo(function TrafficLightsLayer({
  lights,
  controllers,
  initSignalStates,
  view,
  px,
  tool,
  selected,
  colors,
  onSelect,
  onOpenRoadTab,
}: TrafficLightsLayerProps) {
  const time = useSceneEditorStore((s) => s.time)
  if (!lights.length) return null

  // 保证在任意缩放比例下灯箱与三色灯都清晰可辨
  const lampR = Math.max(0.28, 4.4 * px)
  const gap = lampR * 2.35
  const boxH = gap * 2 + lampR * 2.9
  const boxW = lampR * 2.9
  const poleR = Math.max(0.24, 3.6 * px)
  const armW = Math.max(0.14, 2.2 * px)

  return (
    <Layer>
      <Group x={view.x} y={view.y} scaleX={view.scale} scaleY={-view.scale}>
        {lights.map((item) => {
          const { roadId, signal: sig, x, y, travelHdg } = item
          const active =
            selected?.kind === 'signal' && selected.roadId === roadId && selected.id === sig.id
          const state = signalStateAt(controllers, initSignalStates, sig.id, time)
          const headY = sig.mount === 'cantilever' ? sig.armLength : 0

          const redOn = state.lit && (state.lamp === 'red' || state.lamp === 'red-yellow')
          const yellowOn =
            state.lit &&
            (state.lamp === 'yellow' ||
              state.lamp === 'red-yellow' ||
              state.lamp === 'flashing-yellow')
          const greenOn = state.lit && state.lamp === 'green'

          const activeColor = redOn
            ? colors.signalRed
            : yellowOn
              ? colors.signalYellow
              : greenOn
                ? colors.signalGreen
                : undefined

          // 3 灯沿横向排布（左红、中黄、右绿，对应局部 +y、0、-y）
          const lamps: { offset: number; on: boolean; color: string }[] = [
            { offset: gap, on: redOn, color: colors.signalRed },
            { offset: 0, on: yellowOn, color: colors.signalYellow },
            { offset: -gap, on: greenOn, color: colors.signalGreen },
          ]
          const arrowPts = lampArrowPoints(sig.lightKind, lampR)
          const pad = Math.max(0.25, 4 * px)

          return (
            <Group
              key={`${roadId}/${sig.id}`}
              name="road-item"
              x={x}
              y={y}
              rotation={(travelHdg * 180) / Math.PI}
              draggable={tool === 'select'}
              onMouseDown={(e) => {
                if (tool === 'select') {
                  e.cancelBubble = true
                  onSelect({ kind: 'signal', roadId, id: sig.id })
                }
              }}
              onClick={(e) => {
                if (tool !== 'draw') {
                  e.cancelBubble = true
                  onSelect({ kind: 'signal', roadId, id: sig.id })
                  onOpenRoadTab()
                }
              }}
              onDragStart={() => onSelect({ kind: 'signal', roadId, id: sig.id })}
              onDragEnd={(ev) => {
                const node = ev.target
                const pos = node.position()
                node.position({ x, y })
                moveRoadSignalByWorld(roadId, sig.id, pos.x, pos.y)
              }}
            >
              {/* 悬臂横杆（悬臂式从立柱 (0,0) 伸向灯头 (0, headY)） */}
              {sig.mount === 'cantilever' && Math.abs(headY) > 0.05 && (
                <Line
                  points={[0, 0, 0, headY]}
                  stroke={colors.signalPole}
                  strokeWidth={armW}
                  lineCap="round"
                  hitStrokeWidth={Math.max(armW * 3, 12 * px)}
                />
              )}

              {/* 立柱基座 */}
              <Circle
                x={0}
                y={0}
                radius={poleR}
                fill={colors.signalPole}
                stroke={colors.white}
                strokeWidth={1}
                strokeScaleEnabled={false}
                hitStrokeWidth={Math.max(poleR * 2, 12 * px)}
              />
              <Circle
                x={0}
                y={0}
                radius={poleR * 0.42}
                fill={colors.white}
                opacity={0.75}
                listening={false}
              />

              {/* 信号灯箱（位于 headY，灯面朝向 -x 迎向驶来车辆） */}
              <Group x={0} y={headY}>
                {/* 亮灯外光晕，便于远距离一眼识别当前灯色 */}
                {activeColor && (
                  <Circle
                    x={0}
                    y={0}
                    radius={boxH * 0.72}
                    fill={activeColor}
                    opacity={0.18}
                    listening={false}
                  />
                )}

                {/* 迎车面遮阳檐指示（指向 -x，表示对向来车方向可见） */}
                <Line
                  closed
                  points={[
                    -boxW / 2,
                    -boxH * 0.34,
                    -boxW / 2 - lampR * 1.15,
                    0,
                    -boxW / 2,
                    boxH * 0.34,
                  ]}
                  fill={activeColor ?? colors.signalHousing}
                  opacity={activeColor ? 0.9 : 0.7}
                  listening={false}
                />

                {/* 黑色灯箱外壳 */}
                <Rect
                  x={-boxW / 2}
                  y={-boxH / 2}
                  width={boxW}
                  height={boxH}
                  cornerRadius={boxW * 0.36}
                  fill={colors.signalHousing}
                  stroke={active ? colors.selected : colors.white}
                  strokeWidth={active ? 2 : 1.2}
                  strokeScaleEnabled={false}
                />

                {/* 三色灯珠 */}
                {lamps.map((lamp, idx) => (
                  <Group key={idx} x={0} y={lamp.offset} listening={false}>
                    <Circle
                      radius={lampR}
                      fill={lamp.on ? lamp.color : colors.signalOff}
                      shadowColor={lamp.on ? lamp.color : undefined}
                      shadowBlur={lamp.on ? 10 : 0}
                      shadowOpacity={lamp.on ? 0.85 : 0}
                    />
                    {arrowPts && lamp.on && (
                      <Line closed points={arrowPts} fill={colors.signalHousing} opacity={0.9} />
                    )}
                  </Group>
                ))}

                {/* 选中外框 */}
                {active && (
                  <Rect
                    x={-boxW / 2 - pad}
                    y={-boxH / 2 - pad}
                    width={boxW + pad * 2}
                    height={boxH + pad * 2}
                    cornerRadius={boxW * 0.45}
                    stroke={colors.selected}
                    strokeWidth={2}
                    strokeScaleEnabled={false}
                    shadowColor={colors.selected}
                    shadowBlur={10}
                    shadowOpacity={0.65}
                    listening={false}
                  />
                )}
              </Group>
            </Group>
          )
        })}
      </Group>
    </Layer>
  )
})
