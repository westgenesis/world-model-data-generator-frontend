import type Konva from 'konva'
import { memo, useMemo } from 'react'
import { Circle, Group, Line, Text } from 'react-konva'
import type { Keyframe } from '../../core/openscenario/edit'
import type { EntityMotion } from '../../core/openscenario/motion'
import { headingToDeg } from '../../core/openscenario/motion'
import type { OscEntity } from '../../core/openscenario/types'
import type { CanvasColors } from './palette'
import { computeTrajectoryArrows, thinCanvasKeyframes } from './trajectory-arrows'

interface TrajectoryLinesProps {
  entities: readonly OscEntity[]
  motions: ReadonlyMap<string, EntityMotion> | undefined
  selected?: string
  colors: CanvasColors
  /** 一个屏幕像素对应的世界长度（米） */
  px: number
}

/**
 * 所有实体的运动轨迹虚线与沿线方向箭头（memo 化，播放时不重算也不重绘）
 */
export const TrajectoryLines = memo(function TrajectoryLines({
  entities,
  motions,
  selected,
  colors,
  px,
}: TrajectoryLinesProps) {
  return (
    <>
      {entities.map((e) => {
        const motion = motions?.get(e.name)
        const keys = motion?.keyframes ?? []
        if (keys.length < 2) return null
        const active = e.name === selected
        const color = active ? colors.trajectory : colors.trajectoryMuted
        const arrows = computeTrajectoryArrows(keys, px, Boolean(motion?.simulated))
        // 燕尾箭头顶点（局部坐标系，指向 +x）
        const tip = (active ? 5 : 4) * px
        const tail = (active ? -4 : -3.2) * px
        const notch = (active ? -2 : -1.6) * px
        const wing = (active ? 3.5 : 2.8) * px
        const arrowPoints = [tip, 0, tail, wing, notch, 0, tail, -wing]
        return (
          <Group key={`traj-${e.name}`} listening={false}>
            <Line
              points={keys.flatMap((k) => [k.x, k.y])}
              stroke={color}
              strokeWidth={active ? 2 : 1.5}
              strokeScaleEnabled={false}
              dash={[8 * px, 5 * px]}
              perfectDrawEnabled={false}
            />
            {arrows.map((a, i) => (
              <Line
                key={`arr-${i}`}
                x={a.x}
                y={a.y}
                rotation={(a.angle * 180) / Math.PI}
                points={arrowPoints}
                closed
                fill={color}
                perfectDrawEnabled={false}
              />
            ))}
          </Group>
        )
      })}
    </>
  )
})

interface KeyframeHandlesProps {
  keyframes: readonly Required<Keyframe>[]
  selectedKey?: number
  draggable: boolean
  colors: CanvasColors
  /** 一个屏幕像素对应的世界长度（米） */
  px: number
  onSelect: (index: number, t: number) => void
  onDragStart: (index: number) => void
  onDragEnd: (index: number, node: Konva.Node) => void
}

/**
 * 选中实体的关键帧朝向指示箭头与可拖动关键帧手柄（memo + 屏幕间距抽稀）
 */
export const KeyframeHandles = memo(function KeyframeHandles({
  keyframes,
  selectedKey,
  draggable,
  colors,
  px,
  onSelect,
  onDragStart,
  onDragEnd,
}: KeyframeHandlesProps) {
  const shown = useMemo(
    () => thinCanvasKeyframes(keyframes, px, selectedKey),
    [keyframes, px, selectedKey],
  )
  return (
    <>
      {/* 先画朝向箭头（不响应事件），让关键帧圆点压在箭尾中心上 */}
      {shown.map(({ keyframe: k, index: i }) => {
        const isSelected = i === selectedKey
        const color = isSelected ? colors.selected : colors.trajectory
        const shaft = (isSelected ? 22 : 17) * px
        const headLen = (isSelected ? 6.5 : 5.5) * px
        const headHalfW = (isSelected ? 3.6 : 3) * px
        return (
          <Group key={`kh-${i}`} x={k.x} y={k.y} rotation={(k.h * 180) / Math.PI} listening={false}>
            {/* 衬底描边：确保箭头压在同色车辆或深浅路面上都清晰可辨 */}
            <Line
              points={[0, 0, shaft - headLen * 0.6, 0]}
              stroke={colors.keyframe}
              strokeWidth={isSelected ? 4.4 : 3.6}
              strokeScaleEnabled={false}
              lineCap="round"
            />
            <Line
              points={[0, 0, shaft - headLen * 0.6, 0]}
              stroke={color}
              strokeWidth={isSelected ? 2.2 : 1.6}
              strokeScaleEnabled={false}
              lineCap="round"
            />
            <Line
              points={[shaft, 0, shaft - headLen, headHalfW, shaft - headLen, -headHalfW]}
              closed
              fill={color}
              stroke={colors.keyframe}
              strokeWidth={1}
              strokeScaleEnabled={false}
              perfectDrawEnabled={false}
            />
          </Group>
        )
      })}

      {shown.map(({ keyframe: k, index: i }) => (
        <Circle
          key={`key-${i}`}
          name="keyframe"
          x={k.x}
          y={k.y}
          radius={(i === selectedKey ? 6 : 4.5) * px}
          fill={i === selectedKey ? colors.selected : colors.keyframe}
          stroke={colors.trajectory}
          strokeWidth={2}
          strokeScaleEnabled={false}
          hitStrokeWidth={10}
          draggable={draggable}
          onClick={() => onSelect(i, k.t)}
          onDragStart={() => onDragStart(i)}
          onDragEnd={(ev) => onDragEnd(i, ev.target)}
        />
      ))}
    </>
  )
})

interface KeyframeTimeLabelsProps {
  keyframes: readonly Required<Keyframe>[]
  selectedKey?: number
  viewX: number
  viewY: number
  scale: number
  colors: CanvasColors
}

/**
 * 选中实体的关键帧时刻标签（位于静态层，播放时不重绘；过密时按屏幕间距抽稀）
 */
export const KeyframeTimeLabels = memo(function KeyframeTimeLabels({
  keyframes,
  selectedKey,
  viewX,
  viewY,
  scale,
  colors,
}: KeyframeTimeLabelsProps) {
  const px = 1 / scale
  const shown = useMemo(
    () => thinCanvasKeyframes(keyframes, px, selectedKey, 36),
    [keyframes, px, selectedKey],
  )
  return (
    <Group listening={false}>
      {shown.map(({ keyframe: k, index: i }) => {
        const isSelected = i === selectedKey
        const deg = headingToDeg(k.h).toFixed(1)
        return (
          <Text
            key={`kt-${i}`}
            x={viewX + k.x * scale + 7}
            y={viewY - k.y * scale + 6}
            text={isSelected ? `${k.t.toFixed(1)}s · ${deg}°` : `${k.t.toFixed(1)}s`}
            fontSize={10}
            fill={isSelected ? colors.selected : colors.label}
          />
        )
      })}
    </Group>
  )
})
