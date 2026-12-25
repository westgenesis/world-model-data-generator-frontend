import { App } from 'antd'
import type Konva from 'konva'
import type { DragEvent } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Group, Layer, Stage } from 'react-konva'
import { useIsDark } from '@/hooks/use-is-dark'
import { ELEMENT_DRAG_TYPE, UPGRADE_NOTICE } from '../../constants/elements'
import type { LaneMesh } from '../../core/opendrive/lanes'
import type { Keyframe } from '../../core/openscenario/edit'
import { clearAffectedHeadings } from '../../core/openscenario/edit'
import type { TrafficSignalController } from '../../core/openscenario/types'
import {
  addElementById,
  appendKeyframe,
  commitKeyframes,
  snapPoint,
} from '../../hooks/scene-actions'
import { toggleTrafficLightLane } from '../../hooks/signal-lane-actions'
import { computeEntityPoses, entityPoseAt } from '../../hooks/use-entity-poses'
import { useSceneModel } from '../../hooks/use-scene-model'
import { useSceneEditorStore } from '../../stores/scene-editor-store'
import { CanvasToolbar } from './CanvasToolbar'
import type { CanvasView, WorldBounds } from './canvas-view'
import { fitView, panViewToTarget, zoomViewAt } from './canvas-view'
import { DynamicEntitiesLayer, DynamicEntityLabelsLayer } from './DynamicLayers'
import { isGroundEntity } from './entity-variant'
import { CANVAS_PALETTE } from './palette'
import { StaticRoadLayer } from './RoadLayer'
import { SelectionRotateOverlay } from './RotationHandle'
import { CanvasStatusBar, LanePickBanner } from './SignalLanesOverlay'
import { TrafficLightClusterPopover } from './TrafficLightClusterPopover'
import { TrafficLightsLayer } from './TrafficLightsLayer'
import { clusterTrafficLights, trafficLightClusterThreshold } from './traffic-light-clusters'
import { KeyframeHandles, KeyframeTimeLabels } from './TrajectoryLayer'

const EMPTY_CONTROLLERS: readonly TrafficSignalController[] = []

interface SceneCanvasProps {
  /** 文件被拖到画布上时 */
  onDropFiles: (files: File[]) => void
}

/**
 * 场景画布：路网、目标物、轨迹与关键帧；支持拖动编辑、绘制轨迹、拖入元件
 * @param props.onDropFiles - 文件拖入回调
 */
export const SceneCanvas = ({ onDropFiles }: SceneCanvasProps) => {
  const { message } = App.useApp()
  const colors = CANVAS_PALETTE[useIsDark() ? 'dark' : 'light']
  const { road, scene } = useSceneModel()
  const tool = useSceneEditorStore((s) => s.tool)
  const layers = useSceneEditorStore((s) => s.layers)
  const sensorConfig = useSceneEditorStore((s) => s.sensors?.config)
  const selectedSensor = useSceneEditorStore((s) => s.selectedSensor)
  const selected = useSceneEditorStore((s) => s.selected)
  const selectedKey = useSceneEditorStore((s) => s.selectedKey)
  const selectedRoadItem = useSceneEditorStore((s) => s.selectedRoadItem)
  const lanePickMode = useSceneEditorStore((s) => s.lanePickMode)
  const xodrLoadId = useSceneEditorStore((s) => s.xodrLoadId)
  const select = useSceneEditorStore((s) => s.select)
  const selectRoadItem = useSceneEditorStore((s) => s.selectRoadItem)
  const setUi = useSceneEditorStore((s) => s.setUi)

  const containerRef = useRef<HTMLDivElement>(null)
  const statusRef = useRef<HTMLSpanElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [view, setView] = useState<CanvasView>({ x: 0, y: 0, scale: 4 })
  const [hovered, setHovered] = useState<LaneMesh>()
  const [openClusterKey, setOpenClusterKey] = useState<string>()

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) =>
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height }),
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  /** 内容包围盒：优先路网，否则按当前时刻实体位置计算 */
  const contentBounds = useCallback((): WorldBounds | undefined => {
    if (road?.mesh.bounds) return road.mesh.bounds
    const pts = [...computeEntityPoses(scene, useSceneEditorStore.getState().time).values()]
    if (!pts.length) return undefined
    const xs = pts.map((p) => p.x)
    const ys = pts.map((p) => p.y)
    return [Math.min(...xs) - 30, Math.min(...ys) - 30, Math.max(...xs) + 30, Math.max(...ys) + 30]
  }, [road, scene])

  const fit = useCallback(() => {
    const bounds = contentBounds()
    if (bounds && size.width > 0) setView(fitView(bounds, size.width, size.height))
  }, [contentBounds, size])

  // 仅在导入新路网（或首次加载场景）时自动适配视图；编辑路网设施（拖动斑马线/箭头/红绿灯等）保持当前缩放与平移
  const fitKey = road ? `xodr:${xodrLoadId}` : scene ? 'scene' : undefined
  const [fittedFor, setFittedFor] = useState<unknown>()
  if (fitKey && size.width > 0 && fittedFor !== fitKey) {
    const bounds = contentBounds()
    if (bounds) {
      setFittedFor(fitKey)
      setOpenClusterKey(undefined)
      setView(fitView(bounds, size.width, size.height))
    }
  }

  // 外部请求：适应全部（快捷键 F）
  const fitRequest = useSceneEditorStore((s) => s.fitRequest)
  const [handledFit, setHandledFit] = useState(fitRequest)
  if (fitRequest !== handledFit && size.width > 0) {
    setHandledFit(fitRequest)
    const bounds = contentBounds()
    if (bounds) setView(fitView(bounds, size.width, size.height))
  }

  // 外部请求：平移到实体或世界坐标（在列表中选中时），已在视野内则不动
  const canvasFocus = useSceneEditorStore((s) => s.canvasFocus)
  const [handledFocus, setHandledFocus] = useState(canvasFocus)
  if (canvasFocus !== handledFocus && size.width > 0) {
    setHandledFocus(canvasFocus)
    const target = canvasFocus
      ? 'name' in canvasFocus
        ? entityPoseAt(scene, canvasFocus.name, useSceneEditorStore.getState().time)
        : { x: canvasFocus.x, y: canvasFocus.y }
      : undefined
    if (target) {
      const next = panViewToTarget(view, target, size.width, size.height)
      if (next) setView(next)
    }
  }

  // 视野中心同步到 store，供单击元件时放置
  useEffect(() => {
    if (size.width === 0) return
    setUi({
      viewCenter: {
        x: (size.width / 2 - view.x) / view.scale,
        y: (view.y - size.height / 2) / view.scale,
      },
    })
  }, [view, size, setUi])

  const toWorld = useCallback(
    (px: number, py: number) => ({ x: (px - view.x) / view.scale, y: (view.y - py) / view.scale }),
    [view],
  )

  const zoomAt = useCallback(
    (factor: number, px: number, py: number) => setView((v) => zoomViewAt(v, factor, px, py)),
    [],
  )

  const handleWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault()
    const pointer = e.target.getStage()?.getPointerPosition()
    if (pointer) zoomAt(Math.exp(-e.evt.deltaY * 0.0015), pointer.x, pointer.y)
  }

  /** 鼠标位置的世界坐标与车道信息写到状态栏（直接改 DOM，避免整画布重渲染） */
  const handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>) => {
    const pointer = e.target.getStage()?.getPointerPosition()
    if (!pointer || !statusRef.current) return
    const w = toWorld(pointer.x, pointer.y)
    statusRef.current.textContent = `x ${w.x.toFixed(2)}  y ${w.y.toFixed(2)}`
  }

  const handleStageClick = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (e.evt.button !== 0) return
    const stage = e.target.getStage()
    const pointer = stage?.getPointerPosition()
    if (!pointer) return
    if (tool === 'draw') {
      if (!selected) {
        message.info('先选中一个目标物，再在画布上逐点绘制轨迹')
        return
      }
      const entity = scene?.scenario.entities.find((x) => x.name === selected)
      if (entity?.kind === 'misc') {
        message.info('静态障碍物不能设置轨迹')
        return
      }
      const w = toWorld(pointer.x, pointer.y)
      appendKeyframe(selected, w.x, w.y, useSceneEditorStore.getState().drawSpeed)
      return
    }
    if (lanePickMode) return
    // 点击空白处取消选中（点到车道也视为空白）
    const onEntity = e.target.findAncestor?.('.entity', true)
    const onRoadItem = e.target.findAncestor?.('.road-item', true)
    const targetName = e.target.name()
    if (!onEntity && !onRoadItem && targetName !== 'keyframe' && targetName !== 'rotate-handle') {
      setOpenClusterKey(undefined)
      select(undefined)
    }
  }

  // 拖入元件或文件
  const handleDragOver = (e: DragEvent) => {
    const types = Array.from(e.dataTransfer.types)
    if (types.includes(ELEMENT_DRAG_TYPE) || types.includes('Files')) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
    }
  }
  const handleDrop = (e: DragEvent) => {
    e.preventDefault()
    const id = e.dataTransfer.getData(ELEMENT_DRAG_TYPE)
    if (id) {
      const rect = containerRef.current?.getBoundingClientRect()
      if (!rect) return
      const w = toWorld(e.clientX - rect.left, e.clientY - rect.top)
      try {
        const result = addElementById(id, w.x, w.y)
        if (result?.upgraded) message.info(UPGRADE_NOTICE)
        if (result?.autoEgo) {
          message.info(`「${result.name}」已设为自车`)
        }
        setUi({ inspectorTab: result?.isRoadItem ? 'road' : 'entity' })
      } catch (err) {
        message.error(err instanceof Error ? err.message : String(err))
      }
      return
    }
    const files = Array.from(e.dataTransfer.files)
    if (files.length) onDropFiles(files)
  }

  const entities = useMemo(() => scene?.scenario.entities ?? [], [scene])
  // 贴地的标记（人行横道、停车位等）先画，车辆和行人画在上面；sort 为稳定排序，其余保持原顺序
  const drawOrder = useMemo(
    () => [...entities].sort((a, b) => Number(isGroundEntity(b)) - Number(isGroundEntity(a))),
    [entities],
  )
  const selectedMotion = selected ? scene?.motions.get(selected) : undefined
  const selectedRoadObj =
    selectedRoadItem?.kind === 'object'
      ? road?.roadObjects.find(
          (o) => o.roadId === selectedRoadItem.roadId && o.object.id === selectedRoadItem.id,
        )
      : undefined
  const selectedLight =
    selectedRoadItem?.kind === 'signal'
      ? road?.trafficLights.find(
          (t) => t.roadId === selectedRoadItem.roadId && t.signal.id === selectedRoadItem.id,
        )
      : undefined
  const handlePickLane = useMemo(
    () =>
      lanePickMode && selectedLight
        ? (lane: LaneMesh) =>
            toggleTrafficLightLane(
              selectedLight.roadId,
              selectedLight.signal.id,
              lane.roadId,
              lane.laneId,
            )
        : undefined,
    [lanePickMode, selectedLight],
  )
  // 唯一自车名称（多辆车标记为自车时不显示传感器覆盖范围，由校验面板提示）
  const egoName = useMemo(() => {
    const egos = entities.filter((e) => e.ego)
    return egos.length === 1 ? egos[0].name : undefined
  }, [entities])
  const px = 1 / view.scale
  const lightClusters = useMemo(
    () =>
      road?.trafficLights.length
        ? clusterTrafficLights(road.trafficLights, trafficLightClusterThreshold(px))
        : [],
    [road, px],
  )
  const openCluster = useMemo(
    () =>
      openClusterKey
        ? lightClusters.find((c) => c.key === openClusterKey && c.items.length > 1)
        : undefined,
    [lightClusters, openClusterKey],
  )

  const handleOpenEntityTab = useCallback(() => setUi({ inspectorTab: 'entity' }), [setUi])
  const handleOpenRoadTab = useCallback(() => setUi({ inspectorTab: 'road' }), [setUi])

  const handleKeySelect = useCallback(
    (i: number, t: number) => {
      if (!selected) return
      select(selected, i)
      setUi({ time: t })
    },
    [selected, select, setUi],
  )

  const handleKeyDragStart = useCallback(
    (i: number) => {
      if (selected) select(selected, i)
    },
    [selected, select],
  )

  /** 关键帧手柄拖动结束：更新该关键帧 */
  const handleKeyDragEnd = useCallback(
    (index: number, node: Konva.Node) => {
      if (!selected || !selectedMotion) return
      const keys: Keyframe[] = selectedMotion.keyframes.map((k) => ({ ...k }))
      const hit = snapPoint(node.x(), node.y())
      keys[index] = { ...keys[index], x: hit?.x ?? node.x(), y: hit?.y ?? node.y() }
      node.position({ x: selectedMotion.keyframes[index].x, y: selectedMotion.keyframes[index].y })
      commitKeyframes(selected, clearAffectedHeadings(keys, index), `移动 ${selected} 关键帧`)
      select(selected, index)
    },
    [selected, selectedMotion, select],
  )

  return (
    <div
      ref={containerRef}
      data-tour="canvas"
      style={{ backgroundColor: colors.bg }}
      className={`relative size-full overflow-hidden ${
        tool === 'draw' || (lanePickMode && selectedLight)
          ? 'cursor-crosshair'
          : tool === 'pan'
            ? 'cursor-grab'
            : ''
      }`}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {size.width > 0 && (
        <Stage
          width={size.width}
          height={size.height}
          draggable
          onWheel={handleWheel}
          onMouseMove={handleMouseMove}
          onClick={handleStageClick}
          onDragEnd={(e) => {
            const stage = e.target
            if (stage !== stage.getStage()) return
            // 先读出拖动位移再归零：setView 的更新函数可能延后执行，届时 stage 已被归零，读到的位移会是 0，
            // 导致视图弹回原位
            const dx = stage.x()
            const dy = stage.y()
            stage.position({ x: 0, y: 0 })
            setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }))
          }}
        >
          <StaticRoadLayer
            road={road}
            scene={scene}
            entities={entities}
            view={view}
            px={px}
            layers={layers}
            tool={tool}
            selected={selected}
            selectedRoadItem={selectedRoadItem}
            selectedLight={selectedLight}
            hovered={hovered}
            lanePickMode={lanePickMode}
            colors={colors}
            onHover={setHovered}
            onPickLane={handlePickLane}
            onSelectRoadItem={selectRoadItem}
            onOpenRoadTab={handleOpenRoadTab}
          />

          {/* 层 2：动态目标物与自车传感器范围（仅此层与标签层、信号灯层随播放头重绘） */}
          <DynamicEntitiesLayer
            scene={scene}
            drawOrder={drawOrder}
            egoName={egoName}
            view={view}
            px={px}
            tool={tool}
            showEntities={layers.entities}
            showSensors={layers.sensors}
            sensorConfig={sensorConfig}
            selected={selected}
            selectedSensor={selectedSensor}
            listening={!lanePickMode}
            colors={colors}
            select={select}
            onOpenEntityTab={handleOpenEntityTab}
          />

          {/* 层 2.5：动态红绿灯（悬臂/立柱位于车辆上方，播放时实时切换灯色） */}
          {lightClusters.length > 0 && (
            <TrafficLightsLayer
              clusters={lightClusters}
              controllers={scene?.scenario.trafficSignalControllers ?? EMPTY_CONTROLLERS}
              initSignalStates={scene?.scenario.initSignalStates}
              view={view}
              px={px}
              tool={tool}
              selected={selectedRoadItem}
              openClusterKey={openCluster?.key}
              colors={colors}
              onSelect={selectRoadItem}
              onOpenCluster={setOpenClusterKey}
              onOpenRoadTab={handleOpenRoadTab}
            />
          )}

          {/* 层 3：选中目标物的静态关键帧手柄、旋转手柄与时刻标签（位于实体之上、播放期间零重绘） */}
          <Layer>
            <SelectionRotateOverlay
              tool={tool}
              view={view}
              px={px}
              colors={colors}
              scene={scene}
              selected={selected}
              selectedRoadObj={selectedRoadObj}
            />
            {layers.trajectories &&
              selected &&
              selectedMotion &&
              !selectedMotion.simulated &&
              selectedMotion.keyframes.length >= 2 && (
                <>
                  <Group x={view.x} y={view.y} scaleX={view.scale} scaleY={-view.scale}>
                    <KeyframeHandles
                      keyframes={selectedMotion.keyframes}
                      selectedKey={selectedKey}
                      draggable={tool !== 'pan'}
                      colors={colors}
                      px={px}
                      onSelect={handleKeySelect}
                      onDragStart={handleKeyDragStart}
                      onDragEnd={handleKeyDragEnd}
                    />
                  </Group>
                  <KeyframeTimeLabels
                    keyframes={selectedMotion.keyframes}
                    selectedKey={selectedKey}
                    viewX={view.x}
                    viewY={view.y}
                    scale={view.scale}
                    colors={colors}
                  />
                </>
              )}
          </Layer>

          {/* 层 4：动态目标物名称标签 */}
          <DynamicEntityLabelsLayer
            scene={scene}
            entities={entities}
            view={view}
            selected={selected}
            colors={colors}
            visible={layers.labels && layers.entities}
          />
        </Stage>
      )}

      <div className="pointer-events-none absolute top-3 left-3">
        <CanvasToolbar onZoom={(f) => zoomAt(f, size.width / 2, size.height / 2)} onFit={fit} />
      </div>

      {openCluster && (
        <TrafficLightClusterPopover
          cluster={openCluster}
          controllers={scene?.scenario.trafficSignalControllers ?? EMPTY_CONTROLLERS}
          initSignalStates={scene?.scenario.initSignalStates}
          view={view}
          canvasWidth={size.width}
          canvasHeight={size.height}
          selected={selectedRoadItem}
          onSelect={selectRoadItem}
          onOpenRoadTab={handleOpenRoadTab}
          onClose={() => setOpenClusterKey(undefined)}
        />
      )}

      {lanePickMode && selectedLight && (
        <LanePickBanner
          lightName={selectedLight.signal.name || `红绿灯 ${selectedLight.signal.id}`}
          onExit={() => setUi({ lanePickMode: false })}
        />
      )}

      <CanvasStatusBar
        statusRef={statusRef}
        scene={scene}
        selected={selected}
        hovered={hovered}
        tool={tool}
        lanePickActive={Boolean(lanePickMode && selectedLight)}
      />
    </div>
  )
}
