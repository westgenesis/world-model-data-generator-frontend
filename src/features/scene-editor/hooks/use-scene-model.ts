import { useMemo } from 'react'
import type { NetworkMesh } from '../core/opendrive/lanes'
import { buildNetworkMesh, roadToWorld } from '../core/opendrive/lanes'
import type {
  ResolvedMarkingEdge,
  ResolvedObjectOutline,
  ResolvedRepeatInstance,
} from '../core/opendrive/object-geometry'
import {
  expandRoadObjectRepeats,
  resolveRoadObjectGeometry,
} from '../core/opendrive/object-geometry'
import { parseOpenDrive } from '../core/opendrive/parse'
import type {
  Road,
  RoadNetwork,
  RoadObject,
  RoadSignal,
  TrafficSignKind,
} from '../core/opendrive/types'
import type { EntityMotion } from '../core/openscenario/motion'
import { buildMotions } from '../core/openscenario/motion'
import { parseOpenScenario } from '../core/openscenario/parse'
import type { ResolvedPose } from '../core/openscenario/resolve'
import { resolveInitPoses } from '../core/openscenario/resolve'
import type { Scenario } from '../core/openscenario/types'
import type { XmlSource } from '../core/xml'
import { useSceneEditorStore } from '../stores/scene-editor-store'

/** 解析后的道路物体（斑马线、转弯箭头），含世界坐标与有效包围尺寸 */
export interface ResolvedRoadObject {
  roadId: string
  object: RoadObject
  x: number
  y: number
  /** 道路参考线在 s 处的切线方向（弧度） */
  refHdg: number
  /** 世界坐标系航向 = refHdg + object.hdg（弧度） */
  hdg: number
  /** 有效局部尺寸（outline 物体会自动由轮廓算出） */
  length: number
  width: number
  /** 有效局部中心偏移（无 outline 时为 0） */
  centerU: number
  centerV: number
  /** 包围盒中心的世界坐标 */
  centerX: number
  centerY: number
  /** 若原始对象带 <outline>/<outlines>，提供全部局部与世界轮廓 */
  localOutlines?: ResolvedObjectOutline[]
  /** 首个轮廓的局部坐标系顶点 [u0, v0, …]（兼容字段） */
  localPolygon?: number[]
  /** 斑马线 2 点参考边与标线宽度信息 */
  markingEdge?: ResolvedMarkingEdge
}

/** 解析后的红绿灯信号，含立柱与灯头世界坐标 */
export interface ResolvedTrafficLight {
  roadId: string
  signal: RoadSignal
  /** 立柱基座世界坐标 */
  x: number
  y: number
  /** 所控车流的行进方向（弧度）；灯面朝向为其反方向 */
  travelHdg: number
  /** 灯头世界坐标（悬臂式在悬臂末端，立柱式与基座重合） */
  headX: number
  headY: number
}

/** 解析后的 OpenDRIVE 静态道路物体（建筑、行道树、护栏、路灯、停车位等，含 <repeat> 展开） */
export interface ResolvedStaticRoadObject {
  roadId: string
  object: RoadObject
  x: number
  y: number
  hdg: number
  length: number
  width: number
  centerU: number
  centerV: number
  localOutlines?: ResolvedObjectOutline[]
  repeats?: ResolvedRepeatInstance[]
}

/** 解析后的 OpenDRIVE 静态交通标志（限速、停车让行、减速让行、禁入、人行横道等） */
export interface ResolvedTrafficSign {
  roadId: string
  signal: RoadSignal
  x: number
  y: number
  travelHdg: number
  signKind: TrafficSignKind
}

/** 路网派生数据 */
export interface RoadModel {
  network: RoadNetwork
  mesh: NetworkMesh
  /** 可渲染与编辑的道路物体（斑马线、转弯箭头、通用路面标线） */
  roadObjects: ResolvedRoadObject[]
  /** 可渲染的静态道路物体（建筑、树木、护栏、路灯、repeat 设施等） */
  staticObjects: ResolvedStaticRoadObject[]
  /** 可渲染与编辑的红绿灯 */
  trafficLights: ResolvedTrafficLight[]
  /** 可渲染的静态交通标志（限速、让行、禁止驶入等） */
  trafficSigns: ResolvedTrafficSign[]
  /** 解析与采样耗时（毫秒） */
  timings: { parse: number; mesh: number }
}

/** 解析单条道路的物体、静态设施、红绿灯与静态交通标志到世界坐标 */
const resolveRoadItems = (
  road: Road,
  roadObjects: ResolvedRoadObject[],
  staticObjects: ResolvedStaticRoadObject[],
  trafficLights: ResolvedTrafficLight[],
  trafficSigns: ResolvedTrafficSign[],
) => {
  for (const obj of road.objects) {
    if (obj.semantic) {
      const geom = resolveRoadObjectGeometry(road, obj)
      if (!geom) continue
      roadObjects.push({
        roadId: road.id,
        object: obj,
        ...geom,
      })
      continue
    }
    const repeats = obj.repeats?.length ? expandRoadObjectRepeats(road, obj) : undefined
    const geom = resolveRoadObjectGeometry(road, obj)
    if (!geom && !repeats?.length) continue
    staticObjects.push({
      roadId: road.id,
      object: obj,
      x: geom?.x ?? 0,
      y: geom?.y ?? 0,
      hdg: geom?.hdg ?? 0,
      length: geom?.length ?? 1,
      width: geom?.width ?? 1,
      centerU: geom?.centerU ?? 0,
      centerV: geom?.centerV ?? 0,
      localOutlines: geom?.localOutlines,
      repeats,
    })
  }

  for (const sig of road.signals) {
    const pose = roadToWorld(road, sig.s, sig.t)
    if (!pose) continue
    const travelHdg =
      sig.orientation === '-' ? pose.hdg + Math.PI + sig.hOffset : pose.hdg + sig.hOffset
    if (sig.isTrafficLight) {
      const arm = sig.mount === 'cantilever' ? sig.armLength : 0
      const headX = pose.x - arm * Math.sin(travelHdg)
      const headY = pose.y + arm * Math.cos(travelHdg)
      trafficLights.push({
        roadId: road.id,
        signal: sig,
        x: pose.x,
        y: pose.y,
        travelHdg,
        headX,
        headY,
      })
    } else if (!sig.isStopLine && sig.signKind) {
      trafficSigns.push({
        roadId: road.id,
        signal: sig,
        x: pose.x,
        y: pose.y,
        travelHdg,
        signKind: sig.signKind,
      })
    }
  }
}

/** 场景派生数据 */
export interface SceneModel {
  scenario: Scenario
  poses: ReadonlyMap<string, ResolvedPose>
  motions: ReadonlyMap<string, EntityMotion>
}

// 文档对象不可变，按引用缓存派生结果；多个组件共用同一份
const roadCache = new WeakMap<XmlSource, RoadModel>()
const sceneCache = new WeakMap<XmlSource, { road?: RoadModel; model: SceneModel }>()

/**
 * 解析并采样路网（带缓存）
 * @param source - xodr 源
 * @returns 路网派生数据
 */
export const deriveRoad = (source: XmlSource): RoadModel => {
  const cached = roadCache.get(source)
  if (cached) return cached
  const t0 = performance.now()
  const network = parseOpenDrive(source.doc)
  const t1 = performance.now()
  const mesh = buildNetworkMesh(network)
  const roadObjects: ResolvedRoadObject[] = []
  const staticObjects: ResolvedStaticRoadObject[] = []
  const trafficLights: ResolvedTrafficLight[] = []
  const trafficSigns: ResolvedTrafficSign[] = []
  for (const road of network.roads) {
    resolveRoadItems(road, roadObjects, staticObjects, trafficLights, trafficSigns)
  }
  const model: RoadModel = {
    network,
    mesh,
    roadObjects,
    staticObjects,
    trafficLights,
    trafficSigns,
    timings: { parse: t1 - t0, mesh: performance.now() - t1 },
  }
  roadCache.set(source, model)
  return model
}

/**
 * 解析场景并计算初始位姿与运动（带缓存，路网变化时重新计算）
 * @param source - xosc 源
 * @param road - 路网派生数据
 * @returns 场景派生数据
 */
export const deriveScene = (source: XmlSource, road: RoadModel | undefined): SceneModel => {
  const cached = sceneCache.get(source)
  if (cached && cached.road === road) return cached.model
  const scenario = parseOpenScenario(source.doc)
  const poses = resolveInitPoses(scenario, road?.network)
  const model = { scenario, poses, motions: buildMotions(scenario, road?.network, poses) }
  sceneCache.set(source, { road, model })
  return model
}

/**
 * 订阅当前文档的派生模型
 * @returns 路网与场景派生数据（未加载时为 undefined）
 */
export const useSceneModel = () => {
  const xodr = useSceneEditorStore((s) => s.xodr)
  const xosc = useSceneEditorStore((s) => s.xosc)
  const road = useMemo(() => (xodr ? deriveRoad(xodr) : undefined), [xodr])
  const scene = useMemo(() => (xosc ? deriveScene(xosc, road) : undefined), [xosc, road])
  return { road, scene }
}

/**
 * 在事件处理等非渲染场景中读取当前派生模型
 * @returns 路网与场景派生数据
 */
export const getSceneModel = () => {
  const { xodr, xosc } = useSceneEditorStore.getState()
  const road = xodr ? deriveRoad(xodr) : undefined
  return { road, scene: xosc ? deriveScene(xosc, road) : undefined }
}
