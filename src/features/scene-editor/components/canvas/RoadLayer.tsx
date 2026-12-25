import { memo } from 'react'
import { Group, Layer, Line } from 'react-konva'
import type { LaneMesh, NetworkMesh } from '../../core/opendrive/lanes'
import type { OscEntity } from '../../core/openscenario/types'
import type { ResolvedTrafficLight, RoadModel, SceneModel } from '../../hooks/use-scene-model'
import type { CanvasTool, Layers, RoadItemSelection } from '../../stores/scene-editor-store'
import type { CanvasView } from './DynamicLayers'
import type { CanvasColors } from './palette'
import { laneFill, resolveMarkColor } from './palette'
import { RoadObjectsLayer } from './RoadObjectsLayer'
import { RoadStaticExtras } from './RoadStaticExtras'
import { SignalLanesOverlay } from './SignalLanesOverlay'
import { TrajectoryLines } from './TrajectoryLayer'

/**
 * 车道面。大地图有上千条车道，用 memo 避免播放、拖动等高频重渲染时重建节点
 * @param props.mesh - 路网网格
 * @param props.colors - 画布配色
 * @param props.onHover - 鼠标进入 / 离开车道（需为稳定引用）
 * @param props.onLaneClick - 车道点选模式下的点击回调
 */
export const LaneShapes = memo(function LaneShapes({
  mesh,
  colors,
  onHover,
  onLaneClick,
}: {
  mesh: NetworkMesh
  colors: CanvasColors
  onHover: (lane: LaneMesh | undefined) => void
  onLaneClick?: (lane: LaneMesh) => void
}) {
  return (
    <>
      {mesh.junctionAprons?.map((pts, idx) => (
        <Line
          key={`apron-${idx}`}
          points={pts}
          closed
          fill={colors.junction}
          listening={false}
          perfectDrawEnabled={false}
        />
      ))}
      {mesh.lanes.map((lane) => (
        <Line
          key={`${lane.roadId}/${lane.sectionIndex}/${lane.laneId}`}
          points={lane.polygon}
          closed
          fill={laneFill(lane, colors)}
          stroke={
            lane.type === 'sidewalk' || lane.type === 'median' ? colors.sidewalkEdge : undefined
          }
          strokeWidth={lane.type === 'sidewalk' || lane.type === 'median' ? 0.14 : undefined}
          perfectDrawEnabled={false}
          shadowForStrokeEnabled={false}
          onMouseEnter={() => onHover(lane)}
          onMouseLeave={() => onHover(undefined)}
          onClick={
            onLaneClick
              ? (e) => {
                  if (e.evt.button !== 0) return
                  e.cancelBubble = true
                  onLaneClick(lane)
                }
              : undefined
          }
        />
      ))}
    </>
  )
})

/**
 * 车道标线（同样 memo，理由同上）
 * @param props.mesh - 路网网格
 * @param props.colors - 画布配色
 */
export const LaneMarks = memo(function LaneMarks({
  mesh,
  colors,
}: {
  mesh: NetworkMesh
  colors: CanvasColors
}) {
  return mesh.marks.map((m, i) => (
    <Line
      key={i}
      points={m.points}
      stroke={m.type === 'curb' ? colors.curb : resolveMarkColor(m.color, colors)}
      strokeWidth={Math.max(m.width, 0.1)}
      dash={m.dash ?? (m.type.includes('broken') ? [3, 6] : undefined)}
      listening={false}
      perfectDrawEnabled={false}
    />
  ))
})

interface StaticRoadLayerProps {
  road: RoadModel | undefined
  scene: SceneModel | undefined
  entities: readonly OscEntity[]
  view: CanvasView
  px: number
  layers: Layers
  tool: CanvasTool
  selected?: string
  selectedRoadItem?: RoadItemSelection
  selectedLight?: ResolvedTrafficLight
  hovered?: LaneMesh
  lanePickMode: boolean
  colors: CanvasColors
  onHover: (lane: LaneMesh | undefined) => void
  onPickLane?: (lane: LaneMesh) => void
  onSelectRoadItem: (item: RoadItemSelection | undefined) => void
  onOpenRoadTab: () => void
}

/** 层 1：静态路网、标线、红绿灯关联车道高亮、道路标记与轨迹（播放期间零重绘） */
export const StaticRoadLayer = ({
  road,
  scene,
  entities,
  view,
  px,
  layers,
  tool,
  selected,
  selectedRoadItem,
  selectedLight,
  hovered,
  lanePickMode,
  colors,
  onHover,
  onPickLane,
  onSelectRoadItem,
  onOpenRoadTab,
}: StaticRoadLayerProps) => (
  <Layer>
    <Group x={view.x} y={view.y} scaleX={view.scale} scaleY={-view.scale}>
      {layers.lanes && road && (
        <LaneShapes mesh={road.mesh} colors={colors} onHover={onHover} onLaneClick={onPickLane} />
      )}
      {layers.lanes && hovered && (
        <Line
          points={hovered.polygon}
          closed
          stroke={colors.hover}
          strokeWidth={1.5}
          strokeScaleEnabled={false}
          listening={false}
        />
      )}
      {layers.marks && road && <LaneMarks mesh={road.mesh} colors={colors} />}
      {layers.lanes && road && selectedLight && (
        <SignalLanesOverlay road={road} selectedLight={selectedLight} colors={colors} px={px} />
      )}
      {layers.marks && road && road.roadObjects.length > 0 && (
        <Group listening={!lanePickMode}>
          <RoadObjectsLayer
            items={road.roadObjects}
            selected={selectedRoadItem}
            tool={tool}
            colors={colors}
            px={px}
            onSelect={onSelectRoadItem}
            onOpenRoadTab={onOpenRoadTab}
          />
        </Group>
      )}
      {layers.lanes && road && (road.staticObjects.length > 0 || road.trafficSigns.length > 0) && (
        <RoadStaticExtras
          staticObjects={road.staticObjects}
          trafficSigns={road.trafficSigns}
          colors={colors}
          px={px}
        />
      )}
      {layers.trajectories && (
        <TrajectoryLines
          entities={entities}
          motions={scene?.motions}
          selected={selected}
          colors={colors}
          px={px}
        />
      )}
    </Group>
  </Layer>
)
