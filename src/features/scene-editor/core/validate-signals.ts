/**
 * OpenDRIVE 信号车道关联（<signal>/<validity> 与 <signalReference>）合规性校验。
 */
import { resolveSignalBindingOnRoad } from './opendrive/signal-lanes'
import type { RoadNetwork } from './opendrive/types'
import type { Issue } from './validate'

/**
 * 校验路网中红绿灯的 <validity> 与 <signalReference> 是否符合 ASAM OpenDRIVE 标准
 * @param network - 路网模型
 * @returns 问题列表
 */
export const validateRoadSignals = (network: RoadNetwork | undefined): Issue[] => {
  if (!network) return []
  const issues: Issue[] = []
  const signalOwner = new Map<string, string>()
  const seenRoadIds = new Set<string>()

  for (const w of network.warnings) {
    issues.push({
      level: 'info',
      message: w.roadId ? `道路 ${w.roadId}：${w.message}` : w.message,
      tab: 'road',
    })
  }

  for (const road of network.roads) {
    if (seenRoadIds.has(road.id)) {
      issues.push({ level: 'error', message: `路网存在重复的道路 ID「${road.id}」`, tab: 'road' })
    }
    seenRoadIds.add(road.id)

    const seenObjIds = new Set<string>()
    for (const obj of road.objects) {
      if (obj.id && seenObjIds.has(obj.id)) {
        issues.push({
          level: 'warning',
          message: `道路 ${road.id} 存在重复的物体 ID「${obj.id}」`,
          tab: 'road',
        })
      }
      if (obj.id) seenObjIds.add(obj.id)
      if (obj.s < -1e-3 || obj.s > road.length + 1e-3) {
        issues.push({
          level: 'warning',
          message: `道路 ${road.id} 的物体「${obj.name || obj.id}」位置 s=${obj.s.toFixed(1)} 超出道路长度（0..${road.length.toFixed(1)} m）`,
          tab: 'road',
          roadItem: obj.semantic ? { kind: 'object', roadId: road.id, id: obj.id } : undefined,
        })
      }
    }

    for (const sig of road.signals) {
      if (sig.id && signalOwner.has(sig.id)) {
        issues.push({
          level: 'warning',
          message: `路网存在重复的信号 ID「${sig.id}」（道路 ${signalOwner.get(sig.id)} 与 ${road.id}）`,
          tab: 'road',
        })
      }
      signalOwner.set(sig.id, road.id)
      if (sig.s < -1e-3 || sig.s > road.length + 1e-3) {
        issues.push({
          level: 'warning',
          message: `道路 ${road.id} 的信号「${sig.name || sig.id}」位置 s=${sig.s.toFixed(1)} 超出道路长度（0..${road.length.toFixed(1)} m）`,
          tab: 'road',
          roadItem: sig.isTrafficLight
            ? { kind: 'signal', roadId: road.id, id: sig.id }
            : undefined,
        })
      }
    }
  }

  for (const road of network.roads) {
    for (const sig of road.signals) {
      if (!sig.isTrafficLight) continue
      const label = sig.name || `红绿灯 ${sig.id}`
      const roadItem = { kind: 'signal' as const, roadId: road.id, id: sig.id }

      for (const v of sig.validities) {
        if (v.fromLane > v.toLane) {
          issues.push({
            level: 'warning',
            message: `${label} 的车道关联区间无效（fromLane ${v.fromLane} > toLane ${v.toLane}，标准要求 fromLane ≤ toLane）`,
            tab: 'road',
            roadItem,
          })
        }
        const lo = Math.min(v.fromLane, v.toLane)
        const hi = Math.max(v.fromLane, v.toLane)
        if (lo <= 0 && hi >= 0) {
          issues.push({
            level: 'warning',
            message: `${label} 的车道关联区间（${v.fromLane}..${v.toLane}）包含了中心参考线车道 0`,
            tab: 'road',
            roadItem,
          })
        }
      }

      const binding = resolveSignalBindingOnRoad(road, sig.s, sig.orientation, sig.validities)
      if (binding?.missingLaneIds.length) {
        issues.push({
          level: 'warning',
          message: `${label} 关联了道路 ${road.id} 不存在的车道（${binding.missingLaneIds.join(', ')}）`,
          tab: 'road',
          roadItem,
        })
      }
      if (binding?.directionConflictLaneIds.length) {
        issues.push({
          level: 'warning',
          message: `${label} 的生效方向（${sig.orientation}）与关联车道（${binding.directionConflictLaneIds.join(', ')}）行驶方向相反`,
          tab: 'road',
          roadItem,
        })
      }
    }

    for (const ref of road.signalReferences) {
      const ownerRoadId = signalOwner.get(ref.id)
      if (!ownerRoadId) {
        issues.push({
          level: 'warning',
          message: `道路 ${road.id} 的 signalReference 引用了不存在的信号 ID「${ref.id}」`,
          tab: 'road',
        })
        continue
      }
      const roadItem = { kind: 'signal' as const, roadId: ownerRoadId, id: ref.id }
      for (const v of ref.validities) {
        if (v.fromLane > v.toLane) {
          issues.push({
            level: 'warning',
            message: `道路 ${road.id} 对信号 ${ref.id} 的引用区间无效（fromLane ${v.fromLane} > toLane ${v.toLane}）`,
            tab: 'road',
            roadItem,
          })
        }
      }
      const binding = resolveSignalBindingOnRoad(road, ref.s, ref.orientation, ref.validities)
      if (binding?.missingLaneIds.length) {
        issues.push({
          level: 'warning',
          message: `道路 ${road.id} 对信号 ${ref.id} 的引用包含不存在的车道（${binding.missingLaneIds.join(', ')}）`,
          tab: 'road',
          roadItem,
        })
      }
    }
  }

  return issues
}
