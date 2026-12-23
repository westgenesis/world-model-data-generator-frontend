import { useEffect, useRef, useState } from 'react'
import { Circle, Group, Line } from 'react-konva'
import { headingToDeg } from '../../core/openscenario/motion'
import { patchRoadObject } from '../../hooks/road-actions'
import { updateInitPose } from '../../hooks/scene-actions'
import { entityPoseAt, entitySpeedAt } from '../../hooks/use-entity-poses'
import type { ResolvedRoadObject, SceneModel } from '../../hooks/use-scene-model'
import type { CanvasTool } from '../../stores/scene-editor-store'
import { useSceneEditorStore } from '../../stores/scene-editor-store'
import type { CanvasView } from './DynamicLayers'
import type { CanvasColors } from './palette'

interface RotationHandleProps {
  /** 旋转中心（世界坐标） */
  pivotX: number
  pivotY: number
  /** 当前世界航向（弧度） */
  hdg: number
  /** 旋转柄半径（世界坐标，米） */
  radius: number
  px: number
  colors: CanvasColors
  /** 松手提交新的世界航向（弧度） */
  onCommit: (worldHdg: number) => void
}

const SNAP_STEP = Math.PI / 12

/**
 * 画布直接旋转手柄：拖动圆柄实时旋转选中目标物或斑马线/箭头，按住 Shift 按 15° 吸附。
 * 位于世界坐标系 Group 内，松手后才提交修改（一步撤销）。
 */
export const RotationHandle = ({
  pivotX,
  pivotY,
  hdg,
  radius,
  px,
  colors,
  onCommit,
}: RotationHandleProps) => {
  const [previewHdg, setPreviewHdg] = useState<number>()
  const curHdg = previewHdg ?? hdg
  const kx = pivotX + radius * Math.cos(curHdg)
  const ky = pivotY + radius * Math.sin(curHdg)

  const calcAngle = (nx: number, ny: number, snap: boolean) => {
    const raw = Math.atan2(ny - pivotY, nx - pivotX)
    return snap ? Math.round(raw / SNAP_STEP) * SNAP_STEP : raw
  }

  return (
    <Group>
      {/* 从旋转中心指向手柄的连线 */}
      <Line
        points={[pivotX, pivotY, kx, ky]}
        stroke={colors.selected}
        strokeWidth={1.5}
        strokeScaleEnabled={false}
        dash={[4 * px, 3 * px]}
        listening={false}
      />
      {/* 拖拽预览圆环 */}
      {previewHdg !== undefined && (
        <Circle
          x={pivotX}
          y={pivotY}
          radius={radius}
          stroke={colors.selected}
          strokeWidth={1}
          strokeScaleEnabled={false}
          dash={[4 * px, 4 * px]}
          opacity={0.5}
          listening={false}
        />
      )}
      <Circle
        name="rotate-handle"
        x={kx}
        y={ky}
        radius={6 * px}
        fill={colors.keyframe}
        stroke={colors.selected}
        strokeWidth={2}
        strokeScaleEnabled={false}
        hitStrokeWidth={12}
        draggable
        onMouseEnter={(e) => {
          const el = e.target.getStage()?.container()
          if (el) el.style.cursor = 'grab'
        }}
        onMouseLeave={(e) => {
          const el = e.target.getStage()?.container()
          if (el) el.style.cursor = ''
        }}
        onMouseDown={(e) => {
          e.cancelBubble = true
        }}
        onClick={(e) => {
          e.cancelBubble = true
        }}
        onDragMove={(e) => {
          e.cancelBubble = true
          const node = e.target
          const next = calcAngle(node.x(), node.y(), e.evt.shiftKey)
          // 约束圆柄始终贴合旋转半径
          node.position({
            x: pivotX + radius * Math.cos(next),
            y: pivotY + radius * Math.sin(next),
          })
          setPreviewHdg(next)
        }}
        onDragEnd={(e) => {
          e.cancelBubble = true
          const node = e.target
          const finalHdg = calcAngle(node.x(), node.y(), e.evt.shiftKey)
          setPreviewHdg(undefined)
          node.position({
            x: pivotX + radius * Math.cos(finalHdg),
            y: pivotY + radius * Math.sin(finalHdg),
          })
          onCommit(finalHdg)
        }}
      />
    </Group>
  )
}

/**
 * 选中目标物的实时遥测读数（速度 m/s · km/h、航向 °）：
 * 直接订阅 store.time 更新 DOM，播放期间零 React 重渲染。
 */
export const SelectedTelemetry = ({
  scene,
  selected,
}: {
  scene: SceneModel | undefined
  selected: string | undefined
}) => {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!scene || !selected) return
    const sync = (t: number) => {
      if (!ref.current) return
      const pose = entityPoseAt(scene, selected, t)
      if (!pose) {
        ref.current.textContent = ''
        return
      }
      const speed = entitySpeedAt(scene, selected, t)
      const deg = headingToDeg(pose.hdg)
      ref.current.textContent = `${selected} · ${speed.toFixed(1)} m/s (${(speed * 3.6).toFixed(0)} km/h) · ${deg.toFixed(1)}°`
    }
    sync(useSceneEditorStore.getState().time)
    return useSceneEditorStore.subscribe((state, prev) => {
      if (state.time !== prev.time) sync(state.time)
    })
  }, [scene, selected])

  if (!scene || !selected) return null
  return <span ref={ref} className="text-primary" />
}

/** 选中目标物或道路标记时的画布旋转手柄容器 */
export const SelectionRotateOverlay = ({
  tool,
  view,
  px,
  colors,
  scene,
  selected,
  selectedRoadObj,
}: {
  tool: CanvasTool
  view: CanvasView
  px: number
  colors: CanvasColors
  scene: SceneModel | undefined
  selected: string | undefined
  selectedRoadObj: ResolvedRoadObject | undefined
}) => {
  const playing = useSceneEditorStore((s) => s.playing)
  const atStart = useSceneEditorStore((s) => s.time < 1e-3)
  if (tool !== 'select' || playing) return null
  const entity = selected ? scene?.scenario.entities.find((e) => e.name === selected) : undefined
  const initPose = selected ? scene?.poses.get(selected) : undefined
  const motion = selected ? scene?.motions.get(selected) : undefined
  const showEntity =
    !!entity &&
    !!initPose &&
    (!motion || motion.keyframes.length < 2 || (motion.simulated && atStart))
  if (!showEntity && !selectedRoadObj) return null

  return (
    <Group x={view.x} y={view.y} scaleX={view.scale} scaleY={-view.scale}>
      {showEntity && entity && initPose && (
        <RotationHandle
          pivotX={initPose.x}
          pivotY={initPose.y}
          hdg={initPose.hdg}
          radius={Math.max(entity.centerX + entity.length / 2, 1) + 20 * px}
          px={px}
          colors={colors}
          onCommit={(h) =>
            updateInitPose(entity.name, { kind: 'world', x: initPose.x, y: initPose.y, h })
          }
        />
      )}
      {selectedRoadObj && (
        <RotationHandle
          pivotX={selectedRoadObj.x}
          pivotY={selectedRoadObj.y}
          hdg={selectedRoadObj.hdg}
          radius={
            Math.max(
              selectedRoadObj.centerU + selectedRoadObj.length / 2,
              selectedRoadObj.length / 2,
            ) +
            20 * px
          }
          px={px}
          colors={colors}
          onCommit={(worldHdg) => {
            const refHdg = selectedRoadObj.refHdg
            let localHdg =
              ((((worldHdg - refHdg + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) -
              Math.PI
            if (localHdg <= -Math.PI) localHdg += 2 * Math.PI
            patchRoadObject(
              selectedRoadObj.roadId,
              selectedRoadObj.object.id,
              { hdg: localHdg },
              `旋转 ${selectedRoadObj.object.name || '道路标记'}`,
            )
          }}
        />
      )}
    </Group>
  )
}
