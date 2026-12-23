/**
 * 路网设施与标线编辑动作：斑马线、转弯箭头（写入 .xodr）与红绿灯（主体写入 .xodr，配时写入 .xosc）。
 */
import type { RoadObjectPatch, RoadSignalPatch } from '../core/opendrive/edit'
import {
  addRoadObject,
  addRoadSignal,
  moveRoadObject,
  moveRoadSignal,
  nextRoadElementId,
  removeRoadObject,
  removeRoadSignal,
  uniqueRoadItemName,
  updateRoadObject,
  updateRoadSignal,
} from '../core/opendrive/edit'
import { DEFAULT_CROSSWALK_STYLE } from '../core/opendrive/parse'
import { projectToRoad, roadDrivableSpanAt } from '../core/opendrive/project'
import type { TrafficLightKind, TurnArrowType } from '../core/opendrive/types'
import { createEmptyScenario } from '../core/openscenario/edit'
import type { SimpleSignalPhase } from '../core/openscenario/signals'
import {
  DEFAULT_SIGNAL_PHASES,
  findSignalTiming,
  removeSignalFromControllers,
  setSignalController,
} from '../core/openscenario/signals'
import type { RoadItemSelection } from '../stores/scene-editor-store'
import { useSceneEditorStore } from '../stores/scene-editor-store'
import { getSceneModel } from './use-scene-model'

const store = () => useSceneEditorStore.getState()

/** 将角度归一化到 (-π, π] */
const normalizeAngle = (rad: number): number => {
  let a = ((((rad + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI
  if (a <= -Math.PI) a += 2 * Math.PI
  return Math.abs(a) < 1e-6 ? 0 : a
}

/** 确保已加载含道路的路网 */
const requireRoad = () => {
  const { xodr } = store()
  const { road } = getSceneModel()
  if (!xodr || !road || !road.network.roads.length) {
    throw new Error('请先导入路网（.xodr）后再放置或编辑斑马线、转弯箭头与红绿灯')
  }
  return { xodr, road }
}

/** 收集路网中所有物体与信号名称（用于生成不重复默认名） */
const existingRoadNames = () => {
  const { road } = getSceneModel()
  const names: string[] = []
  if (!road) return names
  for (const r of road.network.roads) {
    for (const o of r.objects) if (o.name) names.push(o.name)
    for (const s of r.signals) if (s.name) names.push(s.name)
  }
  return names
}

/**
 * 在指定世界坐标放置斑马线，自动适配所在道路的可通行宽度
 * @param x - 世界坐标 x
 * @param y - 世界坐标 y
 * @returns 新建的斑马线标识与名称
 */
export const addCrosswalkAt = (x: number, y: number) => {
  const { xodr, road } = requireRoad()
  const proj = projectToRoad(road.mesh, road.network, x, y)
  if (!proj) throw new Error('当前路网缺少有效道路几何，无法放置斑马线')
  const targetRoad = road.network.roads.find((r) => r.id === proj.roadId)
  const span = targetRoad ? roadDrivableSpanAt(targetRoad, proj.s) : undefined

  const id = nextRoadElementId(xodr.doc, 100)
  const name = uniqueRoadItemName(existingRoadNames(), '斑马线')
  const t = span ? span.centerT : proj.t
  const width = span ? Number(span.width.toFixed(2)) : 7
  const nextDoc = addRoadObject(xodr.doc, proj.roadId, {
    id,
    name,
    semantic: 'crosswalk',
    s: proj.s,
    t,
    hdg: 0,
    length: 3.5,
    width,
    crosswalkStyle: { ...DEFAULT_CROSSWALK_STYLE },
  })
  store().commit('xodr', nextDoc, `添加 ${name}`)
  store().selectRoadItem({ kind: 'object', roadId: proj.roadId, id })
  store().setUi({ inspectorTab: 'road' })
  return { roadId: proj.roadId, id, name }
}

/**
 * 在指定世界坐标放置转弯箭头，自动沿车道中心线与行驶方向吸附
 * @param arrowType - 导向箭头类型
 * @param label - 中文名称前缀（如「左转箭头」）
 * @param x - 世界坐标 x
 * @param y - 世界坐标 y
 * @returns 新建的箭头标识与名称
 */
export const addTurnArrowAt = (arrowType: TurnArrowType, label: string, x: number, y: number) => {
  const { xodr, road } = requireRoad()
  const proj = projectToRoad(road.mesh, road.network, x, y)
  if (!proj) throw new Error('当前路网缺少有效道路几何，无法放置转弯箭头')

  const { snapToLane } = store()
  const id = nextRoadElementId(xodr.doc, 200)
  const name = uniqueRoadItemName(existingRoadNames(), label)
  const t = snapToLane ? proj.laneCenterT : proj.t
  const hdg = normalizeAngle(proj.laneHdg - proj.refHdg)
  const width = Number(Math.min(2.2, Math.max(1.2, proj.laneWidth * 0.55)).toFixed(2))
  const nextDoc = addRoadObject(xodr.doc, proj.roadId, {
    id,
    name,
    semantic: 'arrow',
    arrowType,
    s: proj.s,
    t,
    hdg,
    length: 6,
    width,
  })
  store().commit('xodr', nextDoc, `添加 ${name}`)
  store().selectRoadItem({ kind: 'object', roadId: proj.roadId, id })
  store().setUi({ inspectorTab: 'road' })
  return { roadId: proj.roadId, id, name }
}

/**
 * 在指定世界坐标放置红绿灯：主体写入 .xodr <signal>，同时在 .xosc TrafficSignals 写入默认配时方案
 * @param lightKind - 灯型（标准三灯 / 左转 / 直行 / 右转箭头灯）
 * @param label - 中文名称前缀
 * @param x - 世界坐标 x
 * @param y - 世界坐标 y
 * @returns 新建的红绿灯标识与名称
 */
export const addTrafficLightAt = (
  lightKind: TrafficLightKind,
  label: string,
  x: number,
  y: number,
) => {
  const { xodr, road } = requireRoad()
  const proj = projectToRoad(road.mesh, road.network, x, y)
  if (!proj) throw new Error('当前路网缺少有效道路几何，无法放置红绿灯')

  const targetRoad = road.network.roads.find((r) => r.id === proj.roadId)
  const span = targetRoad ? roadDrivableSpanAt(targetRoad, proj.s) : undefined
  const reversed = targetRoad?.rule === 'LHT' ? proj.laneId < 0 : proj.laneId > 0
  const orientation: '+' | '-' = reversed ? '-' : '+'

  // 悬臂式红绿灯：如果落点在车道内且开启吸附，则自动把立柱放到该方向最外侧路缘外 0.8 m，悬臂伸向所控车道上方
  const { snapToLane } = store()
  let poleT = proj.t
  if (snapToLane && span && proj.t >= span.minT - 0.5 && proj.t <= span.maxT + 0.5) {
    // 顺参考线行驶（orientation === '+'）右路缘在 minT 侧；逆参考线行驶（orientation === '-'）右路缘在 maxT 侧
    poleT = orientation === '+' ? span.minT - 0.8 : span.maxT + 0.8
  }
  // 在所控车流坐标系中，+y 指向行进方向左侧：顺参考线时 +y = +t，逆参考线时 +y = -t
  const deltaTowardLane = orientation === '+' ? proj.laneCenterT - poleT : poleT - proj.laneCenterT
  const armLength = Number(
    (
      Math.sign(deltaTowardLane || 1) * Math.min(7, Math.max(2.2, Math.abs(deltaTowardLane)))
    ).toFixed(2),
  )

  const id = nextRoadElementId(xodr.doc, 300)
  const name = uniqueRoadItemName(existingRoadNames(), label)
  const nextXodr = addRoadSignal(xodr.doc, proj.roadId, {
    id,
    name,
    s: proj.s,
    t: poleT,
    orientation,
    zOffset: 5.2,
    hOffset: 0,
    lightKind,
    mount: 'cantilever',
    armLength,
    validities: [{ fromLane: proj.laneId, toLane: proj.laneId }],
  })

  // 写入默认配时方案到 .xosc（若尚未创建场景则先构建空场景）
  const s = store()
  const baseXosc = s.xosc?.doc ?? createEmptyScenario({ logicFile: s.xodrName || 'road.xodr' }).doc
  const nextXosc = setSignalController(baseXosc, id, DEFAULT_SIGNAL_PHASES, 0)

  s.commitDocs({ xodr: nextXodr, xosc: nextXosc }, `添加 ${name}`)
  s.selectRoadItem({ kind: 'signal', roadId: proj.roadId, id })
  s.setUi({ inspectorTab: 'road' })
  return { roadId: proj.roadId, id, name }
}

/**
 * 拖动移动斑马线或转弯箭头到新的世界坐标
 * @param fromRoadId - 原道路 id
 * @param id - 物体 id
 * @param x - 新世界坐标 x
 * @param y - 新世界坐标 y
 */
export const moveRoadObjectByWorld = (fromRoadId: string, id: string, x: number, y: number) => {
  const { xodr, road } = requireRoad()
  const item = road.roadObjects.find((o) => o.roadId === fromRoadId && o.object.id === id)
  if (!item) return
  const proj = projectToRoad(road.mesh, road.network, x, y)
  if (!proj) return

  const { snapToLane } = store()
  const targetRoad = road.network.roads.find((r) => r.id === proj.roadId)
  let t = proj.t
  let hdg: number | undefined

  if (item.object.semantic === 'crosswalk') {
    if (snapToLane && targetRoad) {
      const span = roadDrivableSpanAt(targetRoad, proj.s)
      if (span) t = span.centerT
    }
  } else if (item.object.semantic === 'arrow') {
    if (snapToLane) {
      t = proj.laneCenterT
      // 仅当箭头此前与所在车道方向一致（未手动反向或改角度）时，换道拖动才自动跟随新车道方向；
      // 已手动反向 180° 或自定义角度的箭头拖动时保持原朝向
      const prevProj = projectToRoad(road.mesh, road.network, item.x, item.y)
      const prevDefaultHdg = prevProj
        ? normalizeAngle(prevProj.laneHdg - prevProj.refHdg)
        : undefined
      const isDefaultAligned =
        prevDefaultHdg !== undefined &&
        Math.abs(normalizeAngle(item.object.hdg - prevDefaultHdg)) < 1e-3
      if (isDefaultAligned) {
        const nextHdg = normalizeAngle(proj.laneHdg - proj.refHdg)
        if (Math.abs(normalizeAngle(nextHdg - item.object.hdg)) >= 1e-3) hdg = nextHdg
      }
    }
  }

  const next = moveRoadObject(xodr.doc, fromRoadId, id, proj.roadId, proj.s, t, hdg)
  store().commit('xodr', next, `移动 ${item.object.name || '道路标记'}`)
  if (fromRoadId !== proj.roadId) {
    store().selectRoadItem({ kind: 'object', roadId: proj.roadId, id })
  }
}

/**
 * 拖动移动红绿灯立柱到新的世界坐标
 * @param fromRoadId - 原道路 id
 * @param id - 信号 id
 * @param x - 新世界坐标 x
 * @param y - 新世界坐标 y
 */
export const moveRoadSignalByWorld = (fromRoadId: string, id: string, x: number, y: number) => {
  const { xodr, road } = requireRoad()
  const item = road.trafficLights.find((tl) => tl.roadId === fromRoadId && tl.signal.id === id)
  if (!item) return
  const proj = projectToRoad(road.mesh, road.network, x, y)
  if (!proj) return

  // 跨道路拖动时若原信号带显式车道关联，重映射到新道路落点所在车道以避免残留旧道路车道 ID
  const nextValidities =
    fromRoadId !== proj.roadId && item.signal.validities.length > 0
      ? [{ fromLane: proj.laneId, toLane: proj.laneId }]
      : undefined
  const next = moveRoadSignal(
    xodr.doc,
    fromRoadId,
    id,
    proj.roadId,
    proj.s,
    proj.t,
    undefined,
    nextValidities,
  )
  store().commit('xodr', next, `移动 ${item.signal.name || '红绿灯'}`)
  if (fromRoadId !== proj.roadId) {
    store().selectRoadItem({ kind: 'signal', roadId: proj.roadId, id })
  }
}

/** 更新斑马线或转弯箭头属性 */
export const patchRoadObject = (
  roadId: string,
  id: string,
  patch: RoadObjectPatch,
  label = '修改道路标记属性',
) => {
  const { xodr } = requireRoad()
  const next = updateRoadObject(xodr.doc, roadId, id, patch)
  if (next !== xodr.doc) store().commit('xodr', next, label)
}

/** 斑马线一键自适应当前道路可通行宽度 */
export const refitCrosswalkWidth = (roadId: string, id: string) => {
  const { xodr, road } = requireRoad()
  const targetRoad = road.network.roads.find((r) => r.id === roadId)
  const obj = targetRoad?.objects.find((o) => o.id === id)
  if (!targetRoad || !obj) return
  const span = roadDrivableSpanAt(targetRoad, obj.s)
  if (!span) return
  const next = updateRoadObject(xodr.doc, roadId, id, {
    t: span.centerT,
    width: Number(span.width.toFixed(2)),
    hdg: 0,
  })
  store().commit('xodr', next, `${obj.name || '斑马线'} 自适应道路宽度`)
}

/** 转弯箭头一键吸附所在车道中心并沿行驶方向对齐 */
export const alignArrowToLane = (roadId: string, id: string) => {
  const { xodr, road } = requireRoad()
  const item = road.roadObjects.find((o) => o.roadId === roadId && o.object.id === id)
  if (!item) return
  const proj = projectToRoad(road.mesh, road.network, item.x, item.y)
  if (!proj) return
  const next = moveRoadObject(
    xodr.doc,
    roadId,
    id,
    proj.roadId,
    proj.s,
    proj.laneCenterT,
    normalizeAngle(proj.laneHdg - proj.refHdg),
  )
  store().commit('xodr', next, `${item.object.name || '箭头'} 对齐车道方向`)
}

/** 转弯箭头反向 180° */
export const flipArrowDirection = (roadId: string, id: string) => {
  const { xodr, road } = requireRoad()
  const obj = road.network.roads.find((r) => r.id === roadId)?.objects.find((o) => o.id === id)
  if (!obj) return
  const next = updateRoadObject(xodr.doc, roadId, id, { hdg: normalizeAngle(obj.hdg + Math.PI) })
  store().commit('xodr', next, `${obj.name || '箭头'} 反向`)
}

/** 更新红绿灯属性 */
export const patchRoadSignal = (
  roadId: string,
  id: string,
  patch: RoadSignalPatch,
  label = '修改红绿灯属性',
) => {
  const { xodr } = requireRoad()
  const next = updateRoadSignal(xodr.doc, roadId, id, patch)
  if (next !== xodr.doc) store().commit('xodr', next, label)
}

/**
 * 更新红绿灯配时方案（写入 .xosc TrafficSignals）
 * @param signalId - OpenDRIVE signal id
 * @param phases - 相位列表（空数组清除配时）
 * @param delay - 起始延迟（秒）
 */
export const updateTrafficLightTiming = (
  signalId: string,
  phases: readonly SimpleSignalPhase[],
  delay: number,
) => {
  const s = store()
  const baseXosc = s.xosc?.doc ?? createEmptyScenario({ logicFile: s.xodrName || 'road.xodr' }).doc
  const nextXosc = setSignalController(baseXosc, signalId, phases, delay)
  s.commit('xosc', nextXosc, `修改信号灯 ${signalId} 配时`)
}

/**
 * 复制选中的路网元素（斑马线 / 转弯箭头 / 红绿灯，沿道路偏移 6 m；红绿灯同时复制配时方案）
 * @param item - 源路网元素
 * @returns 新建元素标识；不存在时返回 undefined
 */
export const duplicateRoadItem = (item: RoadItemSelection): RoadItemSelection | undefined => {
  const { xodr, road } = requireRoad()
  const targetRoad = road.network.roads.find((r) => r.id === item.roadId)
  if (!targetRoad) return undefined

  if (item.kind === 'object') {
    const src = targetRoad.objects.find((o) => o.id === item.id)
    if (!src || !src.semantic) return undefined
    const id = nextRoadElementId(xodr.doc, src.semantic === 'crosswalk' ? 100 : 200)
    const fallbackBase =
      src.semantic === 'crosswalk' ? '斑马线' : src.semantic === 'arrow' ? '箭头' : '标线'
    const base = (src.name || fallbackBase).replace(/\d+$/, '')
    const name = uniqueRoadItemName(existingRoadNames(), base || '标线')
    const nextS = Math.min(targetRoad.length, src.s + 6)
    const defaultL = src.semantic === 'crosswalk' ? 3.5 : src.semantic === 'roadMark' ? 3 : 6
    const defaultW = src.semantic === 'crosswalk' ? 7 : src.semantic === 'roadMark' ? 1.5 : 1.8
    const nextDoc = addRoadObject(xodr.doc, item.roadId, {
      id,
      name,
      semantic: src.semantic,
      subtype: src.subtype,
      markingColor: src.markingColor,
      arrowType: src.arrowType,
      crosswalkStyle: src.crosswalkStyle,
      s: nextS,
      t: src.t,
      hdg: src.hdg,
      length: src.length > 0 ? src.length : defaultL,
      width: src.width > 0 ? src.width : defaultW,
      height: src.height > 0 ? src.height : 0.01,
    })
    store().commit('xodr', nextDoc, `复制 ${src.name || '道路标记'} → ${name}`)
    const nextSel: RoadItemSelection = { kind: 'object', roadId: item.roadId, id }
    store().selectRoadItem(nextSel)
    return nextSel
  }

  const sig = targetRoad.signals.find((s) => s.id === item.id)
  if (!sig) return undefined
  const id = nextRoadElementId(xodr.doc, 300)
  const base = (sig.name || '红绿灯').replace(/\d+$/, '')
  const name = uniqueRoadItemName(existingRoadNames(), base || '红绿灯')
  const nextS = Math.min(targetRoad.length, sig.s + 6)
  const nextXodr = addRoadSignal(xodr.doc, item.roadId, {
    id,
    name,
    s: nextS,
    t: sig.t,
    orientation: sig.orientation,
    zOffset: sig.zOffset,
    hOffset: sig.hOffset,
    lightKind: sig.lightKind,
    mount: sig.mount,
    armLength: sig.armLength,
    validities: sig.validities,
  })

  const s = store()
  const { scene } = getSceneModel()
  const plan = findSignalTiming(scene?.scenario.trafficSignalControllers ?? [], sig.id)
  const nextXosc =
    plan && s.xosc ? setSignalController(s.xosc.doc, id, plan.phases, plan.delay) : undefined
  s.commitDocs({ xodr: nextXodr, xosc: nextXosc }, `复制 ${sig.name || '红绿灯'} → ${name}`)
  const nextSel: RoadItemSelection = { kind: 'signal', roadId: item.roadId, id }
  s.selectRoadItem(nextSel)
  return nextSel
}

/**
 * 按角度增量旋转路网元素（斑马线/箭头改 hdg，红绿灯改 hOffset）
 * @param item - 路网元素
 * @param deltaRad - 增量（弧度）
 */
export const rotateRoadItemBy = (item: RoadItemSelection, deltaRad: number) => {
  const { xodr, road } = requireRoad()
  const targetRoad = road.network.roads.find((r) => r.id === item.roadId)
  if (!targetRoad) return
  if (item.kind === 'object') {
    const obj = targetRoad.objects.find((o) => o.id === item.id)
    if (!obj) return
    const next = updateRoadObject(xodr.doc, item.roadId, item.id, {
      hdg: normalizeAngle(obj.hdg + deltaRad),
    })
    store().commit('xodr', next, `旋转 ${obj.name || '道路标记'}`)
  } else {
    const sig = targetRoad.signals.find((s) => s.id === item.id)
    if (!sig) return
    const next = updateRoadSignal(xodr.doc, item.roadId, item.id, {
      hOffset: normalizeAngle(sig.hOffset + deltaRad),
    })
    store().commit('xodr', next, `旋转 ${sig.name || '红绿灯'}`)
  }
}

/**
 * 删除选中的路网元素（斑马线 / 转弯箭头 / 红绿灯）；删除红绿灯时同步清理 .xosc 配时
 * @param item - 路网元素标识
 */
export const deleteRoadItem = (item: RoadItemSelection) => {
  const s = store()
  if (!s.xodr) return
  if (item.kind === 'object') {
    const nextXodr = removeRoadObject(s.xodr.doc, item.roadId, item.id)
    s.commit('xodr', nextXodr, `删除道路标记 ${item.id}`)
    s.selectRoadItem(undefined)
    return
  }
  const nextXodr = removeRoadSignal(s.xodr.doc, item.roadId, item.id)
  const nextXosc = s.xosc ? removeSignalFromControllers(s.xosc.doc, item.id) : undefined
  s.commitDocs({ xodr: nextXodr, xosc: nextXosc }, `删除红绿灯 ${item.id}`)
  s.selectRoadItem(undefined)
}
