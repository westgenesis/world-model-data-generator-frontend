import { memo } from 'react'
import { Group, Label, Layer, Rect, Tag, Text } from 'react-konva'
import type { OscEntity } from '../../core/openscenario/types'
import type { SensorConfig } from '../../core/sensors/types'
import { moveEntity } from '../../hooks/scene-actions'
import { useEntityPoses } from '../../hooks/use-entity-poses'
import type { SceneModel } from '../../hooks/use-scene-model'
import type { CanvasTool } from '../../stores/scene-editor-store'
import { SensorCoverage, SensorMounts } from './EgoSensors'
import { EntityShape } from './EntityShape'
import type { CanvasColors } from './palette'

/** 画布视图变换 */
export interface CanvasView {
  x: number
  y: number
  scale: number
}

interface DynamicEntitiesLayerProps {
  scene: SceneModel | undefined
  drawOrder: readonly OscEntity[]
  egoName?: string
  view: CanvasView
  px: number
  tool: CanvasTool
  showEntities: boolean
  showSensors: boolean
  sensorConfig?: SensorConfig
  selected?: string
  selectedSensor?: string
  /** 是否响应指针事件（车道点选模式下置 false，避免实体遮挡下方车道点击） */
  listening?: boolean
  colors: CanvasColors
  select: (name: string | undefined, key?: number) => void
  onOpenEntityTab: () => void
}

/**
 * 动态实体与自车传感器覆盖范围层：独立订阅播放时刻，播放时仅重绘本层，
 * 不触发底层海量路网车道、标线、轨迹与关键帧手柄重绘
 */
export const DynamicEntitiesLayer = memo(function DynamicEntitiesLayer({
  scene,
  drawOrder,
  egoName,
  view,
  px,
  tool,
  showEntities,
  showSensors,
  sensorConfig,
  selected,
  selectedSensor,
  listening = true,
  colors,
  select,
  onOpenEntityTab,
}: DynamicEntitiesLayerProps) {
  const poses = useEntityPoses(scene)
  const egoPose = egoName ? poses.get(egoName) : undefined
  const coverage = sensorConfig?.sensors.find((s) => s.id === selectedSensor)

  return (
    <Layer listening={listening}>
      <Group x={view.x} y={view.y} scaleX={view.scale} scaleY={-view.scale}>
        {showSensors && egoPose && coverage && (
          <Group
            x={egoPose.x}
            y={egoPose.y}
            rotation={(egoPose.hdg * 180) / Math.PI}
            listening={false}
          >
            <SensorCoverage sensor={coverage} colors={colors} px={px} />
          </Group>
        )}

        {showEntities &&
          drawOrder.map((e) => {
            const pose = poses.get(e.name)
            if (!pose) return null
            const active = e.name === selected
            return (
              <Group
                key={e.name}
                name="entity"
                x={pose.x}
                y={pose.y}
                rotation={(pose.hdg * 180) / Math.PI}
                draggable={tool === 'select'}
                onMouseDown={() => {
                  if (tool === 'select') select(e.name)
                }}
                onClick={() => {
                  if (tool !== 'draw') select(e.name)
                  onOpenEntityTab()
                }}
                onDragStart={() => select(e.name)}
                onDragEnd={(ev) => {
                  const node = ev.target
                  const { x, y } = node.position()
                  node.position({ x: pose.x, y: pose.y })
                  moveEntity(e.name, x, y)
                }}
              >
                {/* 放大点击区域，避免小目标难以选中 */}
                <Rect
                  x={e.centerX - Math.max(e.length, 12 * px) / 2}
                  y={-Math.max(e.width, 12 * px) / 2}
                  width={Math.max(e.length, 12 * px)}
                  height={Math.max(e.width, 12 * px)}
                  fill="transparent"
                />
                <EntityShape entity={e} colors={colors} active={active} px={px} />
                {e.ego && showSensors && sensorConfig && (
                  <SensorMounts
                    sensors={sensorConfig.sensors}
                    colors={colors}
                    px={px}
                    selected={selectedSensor}
                  />
                )}
              </Group>
            )
          })}
      </Group>
    </Layer>
  )
})

interface DynamicEntityLabelsLayerProps {
  scene: SceneModel | undefined
  entities: readonly OscEntity[]
  view: CanvasView
  selected?: string
  colors: CanvasColors
  visible: boolean
}

/**
 * 动态实体名称标签层：独立订阅播放时刻，不监听指针事件
 */
export const DynamicEntityLabelsLayer = memo(function DynamicEntityLabelsLayer({
  scene,
  entities,
  view,
  selected,
  colors,
  visible,
}: DynamicEntityLabelsLayerProps) {
  const poses = useEntityPoses(scene)
  if (!visible) return null

  return (
    <Layer listening={false}>
      {entities.map((e) => {
        const pose = poses.get(e.name)
        if (!pose) return null
        const sx = view.x + pose.x * view.scale
        const sy = view.y - pose.y * view.scale
        return (
          <Label key={e.name} x={sx + 10} y={sy - 26}>
            <Tag fill={colors.labelBg} cornerRadius={4} />
            <Text
              text={e.name}
              fontSize={11}
              fontStyle={e.name === selected ? 'bold' : 'normal'}
              fill={e.name === selected ? colors.selected : colors.label}
              padding={3}
            />
          </Label>
        )
      })}
    </Layer>
  )
})
