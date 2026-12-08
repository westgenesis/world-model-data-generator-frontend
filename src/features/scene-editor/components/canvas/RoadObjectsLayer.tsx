import { memo } from 'react'
import { Group, Line, Rect } from 'react-konva'
import { DEFAULT_CROSSWALK_STYLE } from '../../core/opendrive/parse'
import { moveRoadObjectByWorld } from '../../hooks/road-actions'
import type { ResolvedRoadObject } from '../../hooks/use-scene-model'
import type { CanvasTool, RoadItemSelection } from '../../stores/scene-editor-store'
import { turnArrowPolygons } from './arrow-shapes'
import type { CanvasColors } from './palette'

interface RoadObjectsLayerProps {
  items: readonly ResolvedRoadObject[]
  selected?: RoadItemSelection
  tool: CanvasTool
  colors: CanvasColors
  px: number
  onSelect: (item: RoadItemSelection) => void
  onOpenRoadTab: () => void
}

/**
 * 道路物体层（OpenDRIVE <objects>）：斑马线与地面导向箭头。
 * 位于静态路网层内（车道与标线之上、车辆与轨迹之下），播放期间零重绘。
 */
export const RoadObjectsLayer = memo(function RoadObjectsLayer({
  items,
  selected,
  tool,
  colors,
  px,
  onSelect,
  onOpenRoadTab,
}: RoadObjectsLayerProps) {
  return items.map((item) => {
    const { roadId, object: obj, x, y, hdg, length, width, centerU, centerV, localPolygon } = item
    const active =
      selected?.kind === 'object' && selected.roadId === roadId && selected.id === obj.id
    const pad = Math.max(0.25, 4 * px)
    const hitL = Math.max(length, 16 * px)
    const hitW = Math.max(width, 16 * px)

    return (
      <Group
        key={`${roadId}/${obj.id}`}
        name="road-item"
        x={x}
        y={y}
        rotation={(hdg * 180) / Math.PI}
        draggable={tool === 'select'}
        onMouseDown={(e) => {
          if (tool === 'select') {
            e.cancelBubble = true
            onSelect({ kind: 'object', roadId, id: obj.id })
          }
        }}
        onClick={(e) => {
          if (tool !== 'draw') {
            e.cancelBubble = true
            onSelect({ kind: 'object', roadId, id: obj.id })
            onOpenRoadTab()
          }
        }}
        onDragStart={() => onSelect({ kind: 'object', roadId, id: obj.id })}
        onDragEnd={(ev) => {
          const node = ev.target
          const pos = node.position()
          node.position({ x, y })
          moveRoadObjectByWorld(roadId, obj.id, pos.x, pos.y)
        }}
      >
        {/* 点击与拖拽命中区 */}
        <Rect
          x={centerU - hitL / 2}
          y={centerV - hitW / 2}
          width={hitL}
          height={hitW}
          fill="transparent"
        />

        {obj.semantic === 'crosswalk' && (
          <CrosswalkGraphic
            length={length}
            width={width}
            centerU={centerU}
            centerV={centerV}
            localPolygon={localPolygon}
            stripeWidth={obj.crosswalkStyle?.stripeWidth ?? DEFAULT_CROSSWALK_STYLE.stripeWidth}
            stripeGap={obj.crosswalkStyle?.stripeGap ?? DEFAULT_CROSSWALK_STYLE.stripeGap}
            colors={colors}
          />
        )}

        {obj.semantic === 'arrow' && (
          <Group listening={false}>
            {turnArrowPolygons(obj.arrowType ?? 'straight').map((poly, idx) => (
              <Line
                key={idx}
                closed
                points={poly.flatMap(([u, v]) => [centerU + u * length, centerV + v * width])}
                fill={colors.marking}
                perfectDrawEnabled={false}
              />
            ))}
          </Group>
        )}

        {active && (
          <Rect
            x={centerU - length / 2 - pad}
            y={centerV - width / 2 - pad}
            width={length + pad * 2}
            height={width + pad * 2}
            cornerRadius={pad * 0.6}
            stroke={colors.selected}
            strokeWidth={2}
            strokeScaleEnabled={false}
            shadowColor={colors.selected}
            shadowBlur={8}
            shadowOpacity={0.55}
            listening={false}
          />
        )}
      </Group>
    )
  })
})

/**
 * 斑马线图形：按条纹宽与间距沿横跨方向（v 轴）均匀排布白色矩形条纹。
 * 当原对象带 outline 时同时绘制淡色边界提示。
 */
const CrosswalkGraphic = ({
  length,
  width,
  centerU,
  centerV,
  localPolygon,
  stripeWidth,
  stripeGap,
  colors,
}: {
  length: number
  width: number
  centerU: number
  centerV: number
  localPolygon?: number[]
  stripeWidth: number
  stripeGap: number
  colors: CanvasColors
}) => {
  const sw = Math.max(0.1, stripeWidth)
  const sg = Math.max(0.05, stripeGap)
  const pitch = sw + sg
  const count = Math.max(1, Math.floor((width + sg) / pitch))
  const totalSpan = count * sw + (count - 1) * sg
  const startV = centerV - totalSpan / 2

  return (
    <Group listening={false}>
      {localPolygon && (
        <Line
          closed
          points={localPolygon}
          fill={colors.marking}
          opacity={0.12}
          stroke={colors.marking}
          strokeWidth={1}
          strokeScaleEnabled={false}
          perfectDrawEnabled={false}
        />
      )}
      {Array.from({ length: count }, (_, i) => (
        <Rect
          key={i}
          x={centerU - length / 2}
          y={startV + i * pitch}
          width={length}
          height={sw}
          fill={colors.marking}
          perfectDrawEnabled={false}
        />
      ))}
    </Group>
  )
}
