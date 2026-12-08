import { useMemo } from 'react'
import type { Pose } from '../core/opendrive/geometry'
import { poseAt } from '../core/openscenario/motion'
import { useSceneEditorStore } from '../stores/scene-editor-store'
import type { SceneModel } from './use-scene-model'

/**
 * 计算指定时刻单个实体的位姿
 * @param scene - 场景派生数据
 * @param name - 实体名
 * @param time - 时刻（秒）
 * @returns 位姿
 */
export const entityPoseAt = (
  scene: SceneModel | undefined,
  name: string,
  time: number,
): Pose | undefined => {
  if (!scene) return undefined
  const motion = scene.motions.get(name)
  const keys = motion?.keyframes ?? []
  const pose = keys.length >= 2 ? poseAt(keys, time, !!motion?.simulated) : scene.poses.get(name)
  return pose ? { x: pose.x, y: pose.y, hdg: pose.hdg } : undefined
}

/**
 * 计算指定时刻单个实体的瞬时速度（m/s）
 * @param scene - 场景派生数据
 * @param name - 实体名
 * @param time - 时刻（秒）
 * @returns 瞬时速度（m/s）
 */
export const entitySpeedAt = (
  scene: SceneModel | undefined,
  name: string,
  time: number,
): number => {
  if (!scene) return 0
  const motion = scene.motions.get(name)
  const keys = motion?.keyframes ?? []
  if (keys.length < 2) return 0
  const first = keys[0]
  const last = keys[keys.length - 1]
  if (time < first.t || time > last.t) return 0
  let lo = 0
  let hi = keys.length - 2
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (keys[mid].t <= time) lo = mid
    else hi = mid - 1
  }
  const a = keys[lo]
  const b = keys[lo + 1]
  const dt = b.t - a.t
  return dt > 1e-6 ? Math.hypot(b.x - a.x, b.y - a.y) / dt : 0
}

/**
 * 计算指定时刻所有实体的位姿（非 Hook，可供事件或聚焦逻辑按需调用）
 * @param scene - 场景派生数据
 * @param time - 时刻（秒）
 * @returns 实体名 → 位姿
 */
export const computeEntityPoses = (
  scene: SceneModel | undefined,
  time: number,
): Map<string, Pose> => {
  const result = new Map<string, Pose>()
  if (!scene) return result
  for (const e of scene.scenario.entities) {
    const motion = scene.motions.get(e.name)
    const keys = motion?.keyframes ?? []
    const pose =
      keys.length >= 2 ? poseAt(keys, time, !!motion?.simulated) : scene.poses.get(e.name)
    if (pose) result.set(e.name, { x: pose.x, y: pose.y, hdg: pose.hdg })
  }
  return result
}

/**
 * 计算播放头时刻各实体的位姿：有轨迹时按关键帧插值，否则取初始位置
 * @param scene - 场景派生数据
 * @returns 实体名 → 位姿
 */
export const useEntityPoses = (scene: SceneModel | undefined): ReadonlyMap<string, Pose> => {
  const time = useSceneEditorStore((s) => s.time)
  return useMemo(() => computeEntityPoses(scene, time), [scene, time])
}
