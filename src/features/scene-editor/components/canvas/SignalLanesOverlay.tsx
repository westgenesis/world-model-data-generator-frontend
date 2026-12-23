import { Button } from 'antd'
import { Link2, X } from 'lucide-react'
import type { RefObject } from 'react'
import { memo, useMemo } from 'react'
import { Circle, Group, Line } from 'react-konva'
import type { LaneMesh } from '../../core/opendrive/lanes'
import { laneToWorld } from '../../core/opendrive/lanes'
import { resolveTrafficLightBindings } from '../../core/opendrive/signal-lanes'
import type { ResolvedTrafficLight, RoadModel, SceneModel } from '../../hooks/use-scene-model'
import type { CanvasTool } from '../../stores/scene-editor-store'
import type { CanvasColors } from './palette'
import { SelectedTelemetry } from './RotationHandle'

interface SignalLanesOverlayProps {
  road: RoadModel
  selectedLight: ResolvedTrafficLight | undefined
  colors: CanvasColors
  px: number
}

/**
 * 红绿灯关联车道高亮层：选中红绿灯时高亮其控制的主道路（<validity>）与跨道路（<signalReference>）车道，
 * 并绘制从灯头指向各受控车道锚点的虚线连线。位于静态路网层内，播放期间零重绘。
 */
export const SignalLanesOverlay = memo(function SignalLanesOverlay({
  road,
  selectedLight,
  colors,
  px,
}: SignalLanesOverlayProps) {
  const highlights = useMemo(() => {
    if (!selectedLight) return null
    const { allLanes } = resolveTrafficLightBindings(
      road.network,
      selectedLight.roadId,
      selectedLight.signal,
    )
    if (!allLanes.length) return null

    const roadMap = new Map(road.network.roads.map((r) => [r.id, r]))
    const laneKeyMap = new Map(
      allLanes.map((t) => [`${t.roadId}/${t.sectionIndex}/${t.laneId}`, t]),
    )
    const polygons = road.mesh.lanes
      .map((lane) => {
        const hit = laneKeyMap.get(`${lane.roadId}/${lane.sectionIndex}/${lane.laneId}`)
        return hit ? { key: `${lane.roadId}/${lane.sectionIndex}/${lane.laneId}`, lane, hit } : null
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)

    const links = allLanes
      .map((t) => {
        const r = roadMap.get(t.roadId)
        const p = r ? laneToWorld(r, t.laneId, t.s) : undefined
        return p
          ? {
              key: `${t.roadId}/${t.sectionIndex}/${t.laneId}`,
              x: p.x,
              y: p.y,
              isReference: t.isReference,
            }
          : null
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)

    return { polygons, links }
  }, [road, selectedLight])

  if (!selectedLight || !highlights) return null

  const dotR = Math.max(0.35, 4.5 * px)
  const dash = [Math.max(0.5, 6 * px), Math.max(0.35, 4 * px)]

  return (
    <Group listening={false}>
      {highlights.polygons.map(({ key, lane, hit }) => (
        <Line
          key={`poly-${key}`}
          points={lane.polygon}
          closed
          fill={hit.isReference ? colors.signalLaneRefFill : colors.signalLaneFill}
          stroke={hit.isReference ? colors.signalLaneRefStroke : colors.signalLaneStroke}
          strokeWidth={1.8}
          strokeScaleEnabled={false}
          perfectDrawEnabled={false}
        />
      ))}
      {highlights.links.map((link) => {
        const stroke = link.isReference ? colors.signalLaneRefStroke : colors.signalLaneStroke
        return (
          <Group key={`link-${link.key}`}>
            <Line
              points={[selectedLight.headX, selectedLight.headY, link.x, link.y]}
              stroke={stroke}
              strokeWidth={1.5}
              strokeScaleEnabled={false}
              dash={dash}
              opacity={0.9}
              perfectDrawEnabled={false}
            />
            <Circle
              x={link.x}
              y={link.y}
              radius={dotR}
              fill={stroke}
              stroke={colors.white}
              strokeWidth={1.2}
              strokeScaleEnabled={false}
            />
          </Group>
        )
      })}
    </Group>
  )
})

/**
 * 画布顶部悬浮提示条：在红绿灯车道点选模式激活时显示操作说明与退出按钮
 * @param props.lightName - 当前编辑的红绿灯名称
 * @param props.onExit - 退出点选模式回调
 */
export const LanePickBanner = ({
  lightName,
  onExit,
}: {
  lightName: string
  onExit: () => void
}) => (
  <div className="pointer-events-auto absolute top-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full border border-primary/40 bg-card/95 px-3 py-1 text-xs text-fg shadow-pop backdrop-blur">
    <Link2 size={14} strokeWidth={1.75} className="shrink-0 text-primary" />
    <span>点击画布车道关联或取消关联「{lightName}」（支持本道路与跨道路）</span>
    <Button size="small" type="primary" icon={<X size={12} strokeWidth={1.75} />} onClick={onExit}>
      完成
    </Button>
  </div>
)

/** 画布左下角状态栏：鼠标坐标、选中实体遥测、悬停车道与当前交互模式提示 */
export const CanvasStatusBar = ({
  statusRef,
  scene,
  selected,
  hovered,
  tool,
  lanePickActive,
}: {
  statusRef: RefObject<HTMLSpanElement | null>
  scene: SceneModel | undefined
  selected?: string
  hovered?: LaneMesh
  tool: CanvasTool
  lanePickActive: boolean
}) => (
  <div className="pointer-events-none absolute bottom-2 left-3 flex items-center gap-3 rounded-md bg-card/85 px-2 py-1 font-mono text-[11px] text-fg-2 shadow-card backdrop-blur">
    <span ref={statusRef}>x — y —</span>
    <SelectedTelemetry scene={scene} selected={selected} />
    {hovered && (
      <span>
        道路 {hovered.roadId} · 车道 {hovered.laneId} · {hovered.type}
      </span>
    )}
    {tool === 'draw' && <span className="text-primary">单击逐点追加关键帧</span>}
    {lanePickActive && <span className="text-primary">车道关联模式（Esc 退出）</span>}
  </div>
)
