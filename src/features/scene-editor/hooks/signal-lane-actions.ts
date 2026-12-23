/**
 * 红绿灯车道关联编辑动作（写入 .xodr 的 <signal>/<validity> 与跨道路 <signals>/<signalReference>）。
 */
import {
  removeSignalReference,
  setSignalValidities,
  upsertSignalReference,
} from '../core/opendrive/edit-signal-lanes'
import {
  compressLaneIdsToValidities,
  defaultLanesForOrientation,
  inferOrientationForLanes,
  laneTravelOrientation,
  projectPointToRoadRef,
  resolveSignalBindingOnRoad,
  sectionLanesAt,
} from '../core/opendrive/signal-lanes'
import { useSceneEditorStore } from '../stores/scene-editor-store'
import { getSceneModel } from './use-scene-model'

const store = () => useSceneEditorStore.getState()

/** 读取当前已加载的 xodr 与派生路网 */
const requireRoadContext = () => {
  const { xodr } = store()
  const { road } = getSceneModel()
  if (!xodr || !road) throw new Error('请先导入路网（.xodr）')
  return { xodr, road }
}

/**
 * 切换红绿灯在本道路上的车道关联模式：
 * - 'all'：清除 <validity>（OpenDRIVE 标准：按 orientation 对整侧所有车道生效）
 * - 'explicit'：显式写入当前方向可通行车道的 <validity>
 * @param roadId - 红绿灯所在道路 ID
 * @param signalId - 红绿灯信号 ID
 * @param mode - 目标模式
 */
export const setTrafficLightLaneMode = (
  roadId: string,
  signalId: string,
  mode: 'all' | 'explicit',
) => {
  const { xodr, road } = requireRoadContext()
  const targetRoad = road.network.roads.find((r) => r.id === roadId)
  const sig = targetRoad?.signals.find((s) => s.id === signalId)
  if (!targetRoad || !sig) return

  if (mode === 'all') {
    if (!sig.validities.length) return
    const next = setSignalValidities(xodr.doc, roadId, signalId, [])
    store().commit('xodr', next, `设置红绿灯 ${sig.name || signalId} 为按方向全车道生效`)
    return
  }

  const defaults = defaultLanesForOrientation(targetRoad, sig.s, sig.orientation)
  const validities = compressLaneIdsToValidities(defaults)
  const next = setSignalValidities(xodr.doc, roadId, signalId, validities)
  store().commit('xodr', next, `设置红绿灯 ${sig.name || signalId} 为指定车道关联`)
}

/**
 * 直接设置红绿灯在本道路上关联的车道 ID 列表（空数组清除 <validity>，恢复按方向全车道生效）
 * @param roadId - 红绿灯所在道路 ID
 * @param signalId - 红绿灯信号 ID
 * @param laneIds - 关联的车道 ID 列表
 */
export const setTrafficLightLanes = (
  roadId: string,
  signalId: string,
  laneIds: readonly number[],
) => {
  const { xodr, road } = requireRoadContext()
  const sig = road.network.roads
    .find((r) => r.id === roadId)
    ?.signals.find((s) => s.id === signalId)
  if (!sig) return
  const validities = compressLaneIdsToValidities(laneIds)
  const next = setSignalValidities(xodr.doc, roadId, signalId, validities)
  store().commit('xodr', next, `更新红绿灯 ${sig.name || signalId} 关联车道`)
}

/**
 * 一键按当前生效方向（orientation）匹配红绿灯所在道路的同向可通行车道
 * @param roadId - 红绿灯所在道路 ID
 * @param signalId - 红绿灯信号 ID
 */
export const matchTrafficLightLanesToOrientation = (roadId: string, signalId: string) => {
  const { xodr, road } = requireRoadContext()
  const targetRoad = road.network.roads.find((r) => r.id === roadId)
  const sig = targetRoad?.signals.find((s) => s.id === signalId)
  if (!targetRoad || !sig) return
  const defaults = defaultLanesForOrientation(targetRoad, sig.s, sig.orientation)
  const validities = compressLaneIdsToValidities(defaults)
  const next = setSignalValidities(xodr.doc, roadId, signalId, validities)
  store().commit('xodr', next, `匹配红绿灯 ${sig.name || signalId} 同向车道`)
}

/**
 * 在目标道路上新增跨道路 <signalReference>（自动投影计算 s 并默认关联同侧可通行车道）
 * @param signalRoadId - 红绿灯定义所在道路 ID
 * @param signalId - 红绿灯信号 ID
 * @param targetRoadId - 目标关联道路 ID
 */
export const addTrafficLightRoadReference = (
  signalRoadId: string,
  signalId: string,
  targetRoadId: string,
) => {
  if (signalRoadId === targetRoadId) return
  const { xodr, road } = requireRoadContext()
  const resolved = road.trafficLights.find(
    (tl) => tl.roadId === signalRoadId && tl.signal.id === signalId,
  )
  const targetRoad = road.network.roads.find((r) => r.id === targetRoadId)
  if (!resolved || !targetRoad) return

  const proj = projectPointToRoadRef(targetRoad, resolved.x, resolved.y)
  const s = proj ? Number(proj.s.toFixed(3)) : 0
  const info = sectionLanesAt(targetRoad, s)
  const drivable = info?.lanes.filter((l) => l.type === 'driving') ?? []
  // 优先选择与当前道路规则一致的顺向车道；若无则取同段全部可通行车道
  const plusLanes = defaultLanesForOrientation(targetRoad, s, '+')
  const minusLanes = defaultLanesForOrientation(targetRoad, s, '-')
  const initialLanes = plusLanes.length
    ? plusLanes
    : minusLanes.length
      ? minusLanes
      : drivable.map((l) => l.id)
  const orientation = inferOrientationForLanes(targetRoad, initialLanes)
  const validities = compressLaneIdsToValidities(initialLanes)

  const next = upsertSignalReference(xodr.doc, targetRoadId, {
    id: signalId,
    s,
    t: 0,
    orientation,
    validities,
  })
  store().commit(
    'xodr',
    next,
    `红绿灯 ${resolved.signal.name || signalId} 关联道路 ${targetRoadId}`,
  )
}

/**
 * 更新跨道路 <signalReference> 的关联车道；若车道列表为空则移除该跨道路引用
 * @param signalId - 红绿灯信号 ID
 * @param targetRoadId - 跨道路 ID
 * @param laneIds - 新的车道 ID 列表
 */
export const setTrafficLightReferenceLanes = (
  signalId: string,
  targetRoadId: string,
  laneIds: readonly number[],
) => {
  const { xodr, road } = requireRoadContext()
  const targetRoad = road.network.roads.find((r) => r.id === targetRoadId)
  const ref = targetRoad?.signalReferences.find((r) => r.id === signalId)
  if (!targetRoad || !ref) return

  const validities = compressLaneIdsToValidities(laneIds)
  if (!validities.length) {
    const next = removeSignalReference(xodr.doc, targetRoadId, signalId)
    store().commit('xodr', next, `移除信号 ${signalId} 对道路 ${targetRoadId} 的关联`)
    return
  }
  const orientation = inferOrientationForLanes(targetRoad, laneIds)
  const next = upsertSignalReference(xodr.doc, targetRoadId, {
    ...ref,
    orientation,
    validities,
  })
  store().commit('xodr', next, `更新信号 ${signalId} 在道路 ${targetRoadId} 的关联车道`)
}

/**
 * 移除指定跨道路 <signalReference>
 * @param signalId - 红绿灯信号 ID
 * @param targetRoadId - 跨道路 ID
 */
export const removeTrafficLightRoadReference = (signalId: string, targetRoadId: string) => {
  const { xodr } = requireRoadContext()
  const next = removeSignalReference(xodr.doc, targetRoadId, signalId)
  if (next !== xodr.doc) {
    store().commit('xodr', next, `移除信号 ${signalId} 对道路 ${targetRoadId} 的关联`)
  }
}

/**
 * 切换某条车道与指定红绿灯的关联状态（同时支持本道路 <validity> 与跨道路 <signalReference>，
 * 供属性面板车道按钮与画布点选车道共用）
 * @param signalRoadId - 红绿灯定义所在道路 ID
 * @param signalId - 红绿灯信号 ID
 * @param targetRoadId - 被点击车道的道路 ID
 * @param laneId - 被点击车道的车道 ID（非 0）
 * @returns 切换后的关联状态：'linked' | 'unlinked' | 'all' | undefined
 */
export const toggleTrafficLightLane = (
  signalRoadId: string,
  signalId: string,
  targetRoadId: string,
  laneId: number,
): 'linked' | 'unlinked' | 'all' | undefined => {
  if (laneId === 0) return undefined
  const { xodr, road } = requireRoadContext()
  const resolved = road.trafficLights.find(
    (tl) => tl.roadId === signalRoadId && tl.signal.id === signalId,
  )
  const targetRoad = road.network.roads.find((r) => r.id === targetRoadId)
  if (!resolved || !targetRoad) return undefined

  const sig = resolved.signal
  const sigLabel = sig.name || `红绿灯 ${signalId}`

  // 1. 本道路：读写 <signal>/<validity>
  if (targetRoadId === signalRoadId) {
    const binding = resolveSignalBindingOnRoad(targetRoad, sig.s, sig.orientation, sig.validities)
    if (!binding) return undefined
    const nextSet = new Set(binding.laneIds)
    const wasLinked = nextSet.has(laneId)
    if (wasLinked) nextSet.delete(laneId)
    else nextSet.add(laneId)

    const validities = compressLaneIdsToValidities(nextSet)
    const nextDoc = setSignalValidities(xodr.doc, signalRoadId, signalId, validities)
    const actionLabel =
      validities.length === 0
        ? `${sigLabel} 恢复按方向全车道生效`
        : wasLinked
          ? `${sigLabel} 取消关联车道 ${laneId}`
          : `${sigLabel} 关联车道 ${laneId}`
    store().commit('xodr', nextDoc, actionLabel)
    return validities.length === 0 ? 'all' : wasLinked ? 'unlinked' : 'linked'
  }

  // 2. 跨道路：读写目标道路 <signals>/<signalReference>
  const existingRef = targetRoad.signalReferences.find((r) => r.id === signalId)
  if (existingRef) {
    const binding = resolveSignalBindingOnRoad(
      targetRoad,
      existingRef.s,
      existingRef.orientation,
      existingRef.validities,
    )
    const nextSet = new Set(binding?.laneIds ?? [])
    const wasLinked = nextSet.has(laneId)
    if (wasLinked) nextSet.delete(laneId)
    else nextSet.add(laneId)

    const validities = compressLaneIdsToValidities(nextSet)
    if (!validities.length) {
      const nextDoc = removeSignalReference(xodr.doc, targetRoadId, signalId)
      store().commit('xodr', nextDoc, `${sigLabel} 取消关联道路 ${targetRoadId}`)
      return 'unlinked'
    }
    const orientation = inferOrientationForLanes(targetRoad, [...nextSet])
    const nextDoc = upsertSignalReference(xodr.doc, targetRoadId, {
      ...existingRef,
      orientation,
      validities,
    })
    store().commit(
      'xodr',
      nextDoc,
      wasLinked
        ? `${sigLabel} 取消关联道路 ${targetRoadId} 车道 ${laneId}`
        : `${sigLabel} 关联道路 ${targetRoadId} 车道 ${laneId}`,
    )
    return wasLinked ? 'unlinked' : 'linked'
  }

  const proj = projectPointToRoadRef(targetRoad, resolved.x, resolved.y)
  const s = proj ? Number(proj.s.toFixed(3)) : 0
  const orientation = laneTravelOrientation(targetRoad, laneId)
  const nextDoc = upsertSignalReference(xodr.doc, targetRoadId, {
    id: signalId,
    s,
    t: 0,
    orientation,
    validities: [{ fromLane: laneId, toLane: laneId }],
  })
  store().commit('xodr', nextDoc, `${sigLabel} 关联道路 ${targetRoadId} 车道 ${laneId}`)
  return 'linked'
}
