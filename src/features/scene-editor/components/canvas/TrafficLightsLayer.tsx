import { memo } from 'react'
import { Circle, Group, Layer, Line, Rect, Text } from 'react-konva'
import type { TrafficLightKind } from '../../core/opendrive/types'
import { signalStateAt } from '../../core/openscenario/signals'
import type { SignalLampState, TrafficSignalController } from '../../core/openscenario/types'
import { moveRoadSignalByWorld } from '../../hooks/road-actions'
import type { CanvasTool, RoadItemSelection } from '../../stores/scene-editor-store'
import { useSceneEditorStore } from '../../stores/scene-editor-store'
import type { CanvasView } from './DynamicLayers'
import type { CanvasColors } from './palette'
import type { TrafficLightCluster } from './traffic-light-clusters'
import { hasClusterMember, pickClusterRepresentative } from './traffic-light-clusters'

interface TrafficLightsLayerProps {
  clusters: readonly TrafficLightCluster[]
  controllers: readonly TrafficSignalController[]
  initSignalStates?: ReadonlyMap<string, SignalLampState>
  view: CanvasView
  px: number
  tool: CanvasTool
  selected?: RoadItemSelection
  openClusterKey?: string
  colors: CanvasColors
  onSelect: (item: RoadItemSelection) => void
  onOpenCluster: (key: string | undefined) => void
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
 * 不触发底层路网重绘。同杆或近距离重叠的多个信号灯自动聚合显示数量角标，点击可展开逐个点选。
 */
export const TrafficLightsLayer = memo(function TrafficLightsLayer({
  clusters,
  controllers,
  initSignalStates,
  view,
  px,
  tool,
  selected,
  openClusterKey,
  colors,
  onSelect,
  onOpenCluster,
  onOpenRoadTab,
}: TrafficLightsLayerProps) {
  const time = useSceneEditorStore((s) => s.time)
  if (!clusters.length) return null

  // 保证在任意缩放比例下灯箱与三色灯都清晰可辨
  const lampR = Math.max(0.28, 4.4 * px)
  const gap = lampR * 2.35
  const boxH = gap * 2 + lampR * 2.9
  const boxW = lampR * 2.9
  const poleR = Math.max(0.24, 3.6 * px)
  const armW = Math.max(0.14, 2.2 * px)
  const badgeOffsetPx = Math.min(28, Math.max(12, boxH * view.scale * 0.42))

  return (
    <Layer>
      <Group x={view.x} y={view.y} scaleX={view.scale} scaleY={-view.scale}>
        {clusters.map((cluster) => {
          const item = pickClusterRepresentative(cluster, selected)
          const { roadId, signal: sig, x, y, travelHdg, headX, headY } = item
          const isCluster = cluster.items.length > 1
          const active = hasClusterMember(cluster, selected)
          const isExpanded = isCluster && openClusterKey === cluster.key
          const state = signalStateAt(controllers, initSignalStates, sig.id, time)
          const headYOffset = sig.mount === 'cantilever' ? sig.armLength : 0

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
          const countLabel = String(cluster.items.length)
          const badgeR = countLabel.length > 1 ? 11 : 9.5

          const handleActivate = () => {
            if (isCluster) {
              onOpenCluster(isExpanded ? undefined : cluster.key)
              if (!active) onSelect({ kind: 'signal', roadId, id: sig.id })
              onOpenRoadTab()
              return
            }
            onOpenCluster(undefined)
            onSelect({ kind: 'signal', roadId, id: sig.id })
            onOpenRoadTab()
          }

          return (
            <Group key={cluster.key} name="road-item">
              <Group
                x={x}
                y={y}
                rotation={(travelHdg * 180) / Math.PI}
                draggable={tool === 'select'}
                onMouseDown={(e) => {
                  if (tool === 'select') {
                    e.cancelBubble = true
                    if (!isCluster || !active) onSelect({ kind: 'signal', roadId, id: sig.id })
                  }
                }}
                onClick={(e) => {
                  if (tool !== 'draw') {
                    e.cancelBubble = true
                    handleActivate()
                  }
                }}
                onDragStart={() => {
                  onOpenCluster(undefined)
                  onSelect({ kind: 'signal', roadId, id: sig.id })
                }}
                onDragEnd={(ev) => {
                  const node = ev.target
                  const pos = node.position()
                  node.position({ x, y })
                  moveRoadSignalByWorld(roadId, sig.id, pos.x, pos.y)
                }}
              >
                {/* 悬臂横杆（悬臂式从立柱 (0,0) 伸向灯头 (0, headYOffset)，带投影与金属质感） */}
                {sig.mount === 'cantilever' && Math.abs(headYOffset) > 0.05 && (
                  <>
                    <Line
                      points={[0.14, -0.14, 0.14, headYOffset - 0.14]}
                      stroke={colors.shadow}
                      strokeWidth={armW * 1.25}
                      lineCap="round"
                      listening={false}
                    />
                    <Line
                      points={[0, 0, 0, headYOffset]}
                      stroke={colors.signalPole}
                      strokeWidth={armW}
                      lineCap="round"
                      hitStrokeWidth={Math.max(armW * 3, 12 * px)}
                    />
                    <Line
                      points={[0, 0, 0, headYOffset]}
                      stroke={colors.metalLight}
                      strokeWidth={armW * 0.36}
                      lineCap="round"
                      opacity={0.75}
                      listening={false}
                    />
                  </>
                )}

                {/* 法兰立柱基座与投影 */}
                <Circle
                  x={0.12}
                  y={-0.12}
                  radius={poleR * 1.35}
                  fill={colors.shadow}
                  listening={false}
                />
                <Rect
                  x={-poleR * 1.1}
                  y={-poleR * 1.1}
                  width={poleR * 2.2}
                  height={poleR * 2.2}
                  cornerRadius={poleR * 0.25}
                  fill={colors.metalDark}
                  stroke={colors.chassisStroke}
                  strokeWidth={1}
                  strokeScaleEnabled={false}
                  listening={false}
                />
                <Circle
                  x={0}
                  y={0}
                  radius={poleR}
                  fill={colors.signalPole}
                  stroke={colors.metalLight}
                  strokeWidth={1}
                  strokeScaleEnabled={false}
                  hitStrokeWidth={Math.max(poleR * 2, 12 * px)}
                />
                <Circle
                  x={-poleR * 0.2}
                  y={poleR * 0.2}
                  radius={poleR * 0.36}
                  fill={colors.white}
                  opacity={0.65}
                  listening={false}
                />

                {/* 信号灯箱（位于 headYOffset，灯面朝向 -x 迎向驶来车辆） */}
                <Group x={0} y={headYOffset}>
                  {/* 灯箱投影与亮灯外光晕 */}
                  <Rect
                    x={-boxW / 2 + 0.14}
                    y={-boxH / 2 - 0.14}
                    width={boxW}
                    height={boxH}
                    cornerRadius={boxW * 0.36}
                    fill={colors.shadow}
                    listening={false}
                  />
                  {activeColor && (
                    <Circle
                      x={0}
                      y={0}
                      radius={boxH * 0.78}
                      fill={activeColor}
                      opacity={0.18}
                      listening={false}
                    />
                  )}

                  {/* 迎车面遮阳檐与来车方向指示 */}
                  <Line
                    closed
                    points={[
                      -boxW / 2,
                      -boxH * 0.34,
                      -boxW / 2 - lampR * 1.2,
                      0,
                      -boxW / 2,
                      boxH * 0.34,
                    ]}
                    fill={activeColor ?? colors.signalHousing}
                    opacity={activeColor ? 0.92 : 0.75}
                    listening={false}
                  />

                  {/* 深色哑光灯箱外壳 */}
                  <Rect
                    x={-boxW / 2}
                    y={-boxH / 2}
                    width={boxW}
                    height={boxH}
                    cornerRadius={boxW * 0.36}
                    fill={colors.signalHousing}
                    stroke={active || isExpanded ? colors.selected : colors.metalLight}
                    strokeWidth={active || isExpanded ? 2 : 1.2}
                    strokeScaleEnabled={false}
                  />

                  {/* 三色灯珠：圆盘灯全亮、方向箭头灯按真实信号灯为暗底自发光彩色箭头 */}
                  {lamps.map((lamp, idx) => (
                    <Group key={idx} x={0} y={lamp.offset} listening={false}>
                      <Circle
                        radius={lampR}
                        fill={
                          arrowPts
                            ? lamp.on
                              ? colors.tire
                              : colors.signalOff
                            : lamp.on
                              ? lamp.color
                              : colors.signalOff
                        }
                        stroke={arrowPts && lamp.on ? lamp.color : undefined}
                        strokeWidth={arrowPts && lamp.on ? 1 : 0}
                        strokeScaleEnabled={false}
                        shadowColor={lamp.on ? lamp.color : undefined}
                        shadowBlur={lamp.on ? 12 : 0}
                        shadowOpacity={lamp.on ? 0.9 : 0}
                      />
                      {!arrowPts && lamp.on && (
                        <Circle
                          x={-lampR * 0.22}
                          y={lampR * 0.22}
                          radius={lampR * 0.34}
                          fill={colors.white}
                          opacity={0.42}
                        />
                      )}
                      {arrowPts && (
                        <Line
                          closed
                          points={arrowPts}
                          fill={lamp.on ? lamp.color : colors.signalOff}
                          opacity={lamp.on ? 1 : 0.45}
                        />
                      )}
                    </Group>
                  ))}

                  {/* 选中或展开外框 */}
                  {(active || isExpanded) && (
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

              {/* 同杆/重叠聚合数量角标（以 1:1 屏幕像素正向绘制，不随灯箱旋转倒置） */}
              {isCluster && (
                <Group
                  x={headX}
                  y={headY}
                  scaleX={px}
                  scaleY={-px}
                  onMouseDown={(e) => {
                    if (tool === 'select') e.cancelBubble = true
                  }}
                  onClick={(e) => {
                    if (tool !== 'draw') {
                      e.cancelBubble = true
                      handleActivate()
                    }
                  }}
                >
                  <Circle
                    x={badgeOffsetPx}
                    y={-badgeOffsetPx}
                    radius={badgeR}
                    fill={active || isExpanded ? colors.selected : colors.vehicle}
                    stroke={colors.white}
                    strokeWidth={1.8}
                    shadowColor="rgba(0,0,0,0.35)"
                    shadowBlur={4}
                  />
                  <Text
                    x={badgeOffsetPx - badgeR}
                    y={-badgeOffsetPx - 5.5}
                    width={badgeR * 2}
                    align="center"
                    text={countLabel}
                    fontSize={11}
                    fontStyle="bold"
                    fill={colors.white}
                    listening={false}
                  />
                </Group>
              )}
            </Group>
          )
        })}
      </Group>
    </Layer>
  )
})
