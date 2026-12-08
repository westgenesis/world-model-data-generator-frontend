import { useMemo } from 'react'
import type { NetworkMesh } from '../core/opendrive/lanes'
import { buildNetworkMesh, roadToWorld } from '../core/opendrive/lanes'
import { parseOpenDrive } from '../core/opendrive/parse'
import type { Road, RoadNetwork, RoadObject, RoadSignal } from '../core/opendrive/types'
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
  /** 世界坐标系航向（弧度） */
  hdg: number
  /** 有效局部尺寸（outline 物体会自动由轮廓算出） */
  length: number
  width: number
  /** 有效局部中心偏移（无 outline 时为 0） */
  centerU: number
  centerV: number
  /** 若原始对象带 outline，提供局部坐标系闭合多边形 [u0, v0, …] */
  localPolygon?: number[]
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

/** 路网派生数据 */
export interface RoadModel {
  network: RoadNetwork
  mesh: NetworkMesh
  /** 可渲染与编辑的道路物体（斑马线、转弯箭头） */
  roadObjects: ResolvedRoadObject[]
  /** 可渲染与编辑的红绿灯 */
  trafficLights: ResolvedTrafficLight[]
  /** 解析与采样耗时（毫秒） */
  timings: { parse: number; mesh: number }
}

/** 解析单条道路的物体与红绿灯到世界坐标 */
const resolveRoadItems = (
  road: Road,
  roadObjects: ResolvedRoadObject[],
  trafficLights: ResolvedTrafficLight[],
) => {
  for (const obj of road.objects) {
    if (!obj.semantic) continue
    const pose = roadToWorld(road, obj.s, obj.t)
    if (!pose) continue
    const worldHdg = pose.hdg + obj.hdg
    const cos = Math.cos(worldHdg)
    const sin = Math.sin(worldHdg)

    let length = obj.length > 0 ? obj.length : obj.semantic === 'crosswalk' ? 3.5 : 6
    let width = obj.width > 0 ? obj.width : obj.semantic === 'crosswalk' ? 7 : 1.8
    let centerU = 0
    let centerV = 0
    let localPolygon: number[] | undefined

    if (obj.outline && obj.outline.length >= 3) {
      const pts: number[] = []
      let minU = Infinity
      let maxU = -Infinity
      let minV = Infinity
      let maxV = -Infinity
      for (const c of obj.outline) {
        let u: number
        let v: number
        if (c.kind === 'local') {
          u = c.u
          v = c.v
        } else {
          const wp = roadToWorld(road, c.s, c.t)
          if (!wp) continue
          const dx = wp.x - pose.x
          const dy = wp.y - pose.y
          u = dx * cos + dy * sin
          v = -dx * sin + dy * cos
        }
        pts.push(u, v)
        minU = Math.min(minU, u)
        maxU = Math.max(maxU, u)
        minV = Math.min(minV, v)
        maxV = Math.max(maxV, v)
      }
      if (pts.length >= 6 && Number.isFinite(minU)) {
        localPolygon = pts
        length = Math.max(0.2, maxU - minU)
        width = Math.max(0.2, maxV - minV)
        centerU = (minU + maxU) / 2
        centerV = (minV + maxV) / 2
      }
    }

    roadObjects.push({
      roadId: road.id,
      object: obj,
      x: pose.x,
      y: pose.y,
      hdg: worldHdg,
      length,
      width,
      centerU,
      centerV,
      localPolygon,
    })
  }

  for (const sig of road.signals) {
    if (!sig.isTrafficLight) continue
    const pose = roadToWorld(road, sig.s, sig.t)
    if (!pose) continue
    const travelHdg =
      sig.orientation === '-' ? pose.hdg + Math.PI + sig.hOffset : pose.hdg + sig.hOffset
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
  const trafficLights: ResolvedTrafficLight[] = []
  for (const road of network.roads) resolveRoadItems(road, roadObjects, trafficLights)
  const model: RoadModel = {
    network,
    mesh,
    roadObjects,
    trafficLights,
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
