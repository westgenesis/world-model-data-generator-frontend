import { memo } from 'react'
import { Group, Line, Rect, Shape } from 'react-konva'
import type {
  ResolvedMarkingEdge,
  ResolvedObjectOutline,
} from '../../core/opendrive/object-geometry'
import { computeCrosswalkLayout } from '../../core/opendrive/object-geometry'
import { DEFAULT_CROSSWALK_STYLE } from '../../core/opendrive/parse'
import type { TurnArrowType } from '../../core/opendrive/types'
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

/** 按 OpenDRIVE <markings><marking color="..."/> 取标线颜色，缺省为白色 */
const markingFill = (markingColor: string | undefined, colors: CanvasColors): string => {
  switch (markingColor) {
    case 'yellow':
      return colors.yellow
    case 'red':
      return colors.signalRed
    case 'green':
      return colors.signalGreen
    case 'blue':
      return colors.sirenBlue
    case 'orange':
      return colors.cone
    default:
      return colors.marking
  }
}

/**
 * 道路物体层（OpenDRIVE <objects>）：斑马线与地面导向箭头。
 * 位于静态路网层内（车道与标线之上、车辆与轨迹之下），播放期间零重绘。
 * 每个物体 Group 按 OpenDRIVE 规范定位在 (pose.x, pose.y) 并旋转 worldHdg = refHdg + object.hdg。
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
    const {
      roadId,
      object: obj,
      x,
      y,
      hdg,
      length,
      width,
      centerU,
      centerV,
      localOutlines,
      markingEdge,
    } = item
    const active =
      selected?.kind === 'object' && selected.roadId === roadId && selected.id === obj.id
    const pad = Math.max(0.25, 4 * px)
    const hitL = Math.max(length, 16 * px)
    const hitW = Math.max(width, 16 * px)
    const boxAngleDeg = markingEdge ? (markingEdge.angleRad * 180) / Math.PI : 0
    const fill = markingFill(obj.markingColor, colors)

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
        <Group x={centerU} y={centerV} rotation={boxAngleDeg}>
          <Rect x={-hitL / 2} y={-hitW / 2} width={hitL} height={hitW} fill="transparent" />
        </Group>

        {obj.semantic === 'crosswalk' && (
          <CrosswalkGraphic
            length={length}
            width={width}
            centerU={centerU}
            centerV={centerV}
            localOutlines={localOutlines}
            markingEdge={markingEdge}
            stripeWidth={obj.crosswalkStyle?.stripeWidth ?? DEFAULT_CROSSWALK_STYLE.stripeWidth}
            stripeGap={obj.crosswalkStyle?.stripeGap ?? DEFAULT_CROSSWALK_STYLE.stripeGap}
            fill={fill}
          />
        )}

        {obj.semantic === 'arrow' && (
          <ArrowGraphic
            arrowType={obj.arrowType ?? 'straight'}
            length={length}
            width={width}
            centerU={centerU}
            centerV={centerV}
            localOutlines={localOutlines}
            fill={fill}
          />
        )}

        {obj.semantic === 'roadMark' && (
          <RoadMarkGraphic
            length={length}
            width={width}
            centerU={centerU}
            centerV={centerV}
            localOutlines={localOutlines}
            fill={fill}
          />
        )}

        {active && (
          <Group x={centerU} y={centerV} rotation={boxAngleDeg} listening={false}>
            <Rect
              x={-length / 2 - pad}
              y={-width / 2 - pad}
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
          </Group>
        )}
      </Group>
    )
  })
})

/**
 * 绘制 OpenDRIVE 物体轮廓多边形组（支持多 <outline>、outer="false" 内孔镂空与 closed="false" 折线）
 */
const OutlinePolygons = ({
  localOutlines,
  fill,
}: {
  localOutlines: readonly ResolvedObjectOutline[]
  fill: string
}) => {
  const closedOutlines = localOutlines.filter((o) => o.closed)
  const openOutlines = localOutlines.filter((o) => !o.closed)
  const hasHole = closedOutlines.some((o) => !o.outer)

  return (
    <Group listening={false}>
      {hasHole && closedOutlines.length > 0 ? (
        <Shape
          fill={fill}
          fillRule="evenodd"
          perfectDrawEnabled={false}
          sceneFunc={(ctx, shape) => {
            ctx.beginPath()
            for (const o of closedOutlines) {
              const pts = o.points
              if (pts.length < 6) continue
              ctx.moveTo(pts[0], pts[1])
              for (let i = 2; i < pts.length; i += 2) {
                ctx.lineTo(pts[i], pts[i + 1])
              }
              ctx.closePath()
            }
            ctx.fillShape(shape)
          }}
        />
      ) : (
        closedOutlines.map((o, idx) => (
          <Line
            key={`closed-${idx}`}
            closed
            points={o.points}
            fill={fill}
            perfectDrawEnabled={false}
          />
        ))
      )}
      {openOutlines.map((o, idx) => (
        <Line
          key={`open-${idx}`}
          closed={false}
          points={o.points}
          stroke={fill}
          strokeWidth={0.15}
          lineCap="round"
          lineJoin="round"
          perfectDrawEnabled={false}
        />
      ))}
    </Group>
  )
}

/**
 * 地面导向箭头图形：
 * - 携带 <outline>/<outlines> 时直接按 OpenDRIVE 原始轮廓绘制；
 * - 仅由 length / width / subtype 定义时按标准导向箭头模板缩放绘制。
 */
const ArrowGraphic = ({
  arrowType,
  length,
  width,
  centerU,
  centerV,
  localOutlines,
  fill,
}: {
  arrowType: TurnArrowType
  length: number
  width: number
  centerU: number
  centerV: number
  localOutlines?: readonly ResolvedObjectOutline[]
  fill: string
}) => {
  if (localOutlines && localOutlines.length > 0) {
    return <OutlinePolygons localOutlines={localOutlines} fill={fill} />
  }

  return (
    <Group listening={false}>
      {turnArrowPolygons(arrowType).map((poly, idx) => (
        <Line
          key={idx}
          closed
          points={poly.flatMap(([u, v]) => [centerU + u * length, centerV + v * width])}
          fill={fill}
          perfectDrawEnabled={false}
        />
      ))}
    </Group>
  )
}

/**
 * 通用路面标线图形（如 type="roadMark" subtype="other"）：
 * 优先按原始 <outline>/<outlines> 绘制，无轮廓时按 length × width 矩形填充。
 */
const RoadMarkGraphic = ({
  length,
  width,
  centerU,
  centerV,
  localOutlines,
  fill,
}: {
  length: number
  width: number
  centerU: number
  centerV: number
  localOutlines?: readonly ResolvedObjectOutline[]
  fill: string
}) => {
  if (localOutlines && localOutlines.length > 0) {
    return <OutlinePolygons localOutlines={localOutlines} fill={fill} />
  }

  return (
    <Rect
      x={centerU - length / 2}
      y={centerV - width / 2}
      width={length}
      height={width}
      fill={fill}
      listening={false}
      perfectDrawEnabled={false}
    />
  )
}

/**
 * 斑马线图形：按条纹宽与间距沿长轴方向均匀重复排列白色条纹，单根条纹沿短轴延伸。
 * 当原对象带闭合 outline 时，沿轮廓最小面积外接矩形的长轴排布并将条纹裁剪在轮廓多边形内，同时绘制淡色边界提示。
 */
const CrosswalkGraphic = ({
  length,
  width,
  centerU,
  centerV,
  localOutlines,
  markingEdge,
  stripeWidth,
  stripeGap,
  fill,
}: {
  length: number
  width: number
  centerU: number
  centerV: number
  localOutlines?: readonly ResolvedObjectOutline[]
  markingEdge?: ResolvedMarkingEdge
  stripeWidth: number
  stripeGap: number
  fill: string
}) => {
  const layout = computeCrosswalkLayout({
    length,
    width,
    centerU,
    centerV,
    localOutlines,
    markingEdge,
    stripeWidth,
    stripeGap,
  })
  const closedOutlines = localOutlines?.filter((o) => o.closed && o.points.length >= 6) ?? []
  const hasHole = closedOutlines.some((o) => !o.outer)

  return (
    <Group listening={false}>
      {localOutlines?.map((o, idx) => (
        <Line
          key={idx}
          closed={o.closed}
          points={o.points}
          fill={o.closed ? fill : undefined}
          opacity={0.12}
          stroke={fill}
          strokeWidth={1}
          strokeScaleEnabled={false}
          perfectDrawEnabled={false}
        />
      ))}
      <Shape
        fill={fill}
        perfectDrawEnabled={false}
        sceneFunc={(ctx, shape) => {
          ctx.save()
          if (closedOutlines.length > 0) {
            ctx.beginPath()
            for (const o of closedOutlines) {
              const pts = o.points
              ctx.moveTo(pts[0], pts[1])
              for (let i = 2; i < pts.length; i += 2) {
                ctx.lineTo(pts[i], pts[i + 1])
              }
              ctx.closePath()
            }
            ctx.clip(hasHole ? 'evenodd' : 'nonzero')
          }
          ctx.translate(layout.originU, layout.originV)
          ctx.rotate(layout.angleRad)
          ctx.beginPath()
          const halfLen = layout.stripeLength / 2
          for (let i = 0; i < layout.count; i++) {
            ctx.rect(
              layout.start + i * layout.pitch,
              -halfLen,
              layout.stripeWidth,
              layout.stripeLength,
            )
          }
          ctx.fillShape(shape)
          ctx.restore()
        }}
      />
    </Group>
  )
}
