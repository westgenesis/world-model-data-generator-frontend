import type { ResolvedTrafficLight } from '../../hooks/use-scene-model'
import type { RoadItemSelection } from '../../stores/scene-editor-store'

/** 同杆/近距离重叠红绿灯的聚合组 */
export interface TrafficLightCluster {
  /** 稳定聚合键（按组内首位成员 roadId/id 生成） */
  key: string
  /** 组内红绿灯列表（按安装高度 zOffset 降序、id 升序排列） */
  items: ResolvedTrafficLight[]
  /** 聚合锚点世界坐标 x（成员灯头均值） */
  anchorX: number
  /** 聚合锚点世界坐标 y（成员灯头均值） */
  anchorY: number
}

/** 比较两个信号 id（优先按数值升序，非数字按字典序） */
const compareSignalId = (a: string, b: string): number => {
  const na = Number(a)
  const nb = Number(b)
  if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb
  return a.localeCompare(b)
}

/**
 * 按当前画布缩放比例计算红绿灯聚合距离阈值（世界坐标，单位 m）。
 * 高倍放大时仅聚合真正同杆/极近信号（约 1.38 m 内），低倍缩小时随灯箱图标占位自适应聚合。
 * @param px - 1 屏幕像素对应的世界长度（m）
 * @returns 聚合距离阈值（m）
 */
export const trafficLightClusterThreshold = (px: number): number => {
  const lampR = Math.max(0.28, 4.4 * px)
  const boxH = lampR * 2.35 * 2 + lampR * 2.9
  return Math.max(1.0, boxH * 0.65)
}

/**
 * 将灯头 2D 距离不超过阈值的红绿灯按连通分量聚合。
 * 组内按 zOffset 降序（同杆从高到低）、id 升序排列，便于 2D 俯视下逐个区分点选。
 * @param lights - 解析后的红绿灯列表
 * @param threshold - 2D 聚合距离阈值（m）
 * @returns 聚合组列表
 */
export const clusterTrafficLights = (
  lights: readonly ResolvedTrafficLight[],
  threshold: number,
): TrafficLightCluster[] => {
  const n = lights.length
  if (n === 0) return []
  const maxDistSq = Math.max(0, threshold) ** 2
  const visited = new Uint8Array(n)
  const clusters: TrafficLightCluster[] = []

  for (let i = 0; i < n; i++) {
    if (visited[i]) continue
    visited[i] = 1
    const queue = [i]
    const members: ResolvedTrafficLight[] = []

    while (queue.length > 0) {
      const curIdx = queue.shift()!
      const cur = lights[curIdx]
      members.push(cur)
      for (let j = 0; j < n; j++) {
        if (visited[j]) continue
        const other = lights[j]
        const dx = cur.headX - other.headX
        const dy = cur.headY - other.headY
        if (dx * dx + dy * dy <= maxDistSq) {
          visited[j] = 1
          queue.push(j)
        }
      }
    }

    members.sort((a, b) => {
      const dz = b.signal.zOffset - a.signal.zOffset
      if (Math.abs(dz) > 1e-4) return dz
      return compareSignalId(a.signal.id, b.signal.id)
    })

    let sumX = 0
    let sumY = 0
    for (const m of members) {
      sumX += m.headX
      sumY += m.headY
    }
    const first = members[0]
    clusters.push({
      key: `${first.roadId}/${first.signal.id}`,
      items: members,
      anchorX: sumX / members.length,
      anchorY: sumY / members.length,
    })
  }

  return clusters
}

/**
 * 判断当前选中的路网元素是否属于该聚合组
 * @param cluster - 聚合组
 * @param selected - 当前选中项
 * @returns 是否命中
 */
export const hasClusterMember = (
  cluster: TrafficLightCluster,
  selected?: RoadItemSelection,
): boolean =>
  selected?.kind === 'signal' &&
  cluster.items.some((m) => m.roadId === selected.roadId && m.signal.id === selected.id)

/**
 * 选取聚合组在画布上展示的代表信号灯：优先展示组内已选中项，否则取最高安装的信号灯
 * @param cluster - 聚合组
 * @param selected - 当前选中项
 * @returns 代表信号灯
 */
export const pickClusterRepresentative = (
  cluster: TrafficLightCluster,
  selected?: RoadItemSelection,
): ResolvedTrafficLight => {
  if (selected?.kind === 'signal') {
    const hit = cluster.items.find(
      (m) => m.roadId === selected.roadId && m.signal.id === selected.id,
    )
    if (hit) return hit
  }
  return cluster.items[0]
}
