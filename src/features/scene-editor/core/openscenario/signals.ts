/**
 * OpenSCENARIO 红绿灯配时方案（RoadNetwork/TrafficSignals/TrafficSignalController）：
 * 状态解析与格式化、任意时刻灯色求值、常用配时预设与无损 DOM 编辑。
 */
import type { ElSpec } from '../dom'
import {
  build,
  cloneDoc,
  ensureChild,
  fmt,
  insertPretty,
  removePretty,
  replacePretty,
} from '../dom'
import { childOf, childrenOf, PREFIX, rootOf } from './edit-base'
import type { SignalLampState, TrafficSignalController } from './types'

/** 单信号灯简化相位（供编辑器配置与时间轴显示） */
export interface SimpleSignalPhase {
  name: string
  /** 持续时间（秒） */
  duration: number
  lamp: SignalLampState
}

/** 某信号灯解析出的配时方案 */
export interface SignalTimingPlan {
  controllerName: string
  delay: number
  phases: SimpleSignalPhase[]
  cycleDuration: number
}

/** 某时刻红绿灯的实时状态 */
export interface EvaluatedSignalState {
  lamp: SignalLampState
  /** 当前帧灯是否点亮（黄闪时按 1 Hz 交替闪烁） */
  lit: boolean
  /** 是否有配时方案驱动 */
  hasTiming: boolean
  /** 当前所在相位下标；无配时方案时为 -1 */
  phaseIndex: number
  /** 当前相位剩余秒数；无配时方案时为 0 */
  remaining: number
  /** 周期总时长（秒）；无配时方案时为 0 */
  cycleDuration: number
  /** 当前周期内偏移时刻（秒） */
  cycleTime: number
}

/** 灯色中文名 */
export const SIGNAL_LAMP_LABELS: Record<SignalLampState, string> = {
  green: '绿灯',
  yellow: '黄灯',
  red: '红灯',
  'red-yellow': '红黄灯',
  'flashing-yellow': '黄灯闪烁',
  off: '熄灭',
}

/** 默认配时方案：绿 15s → 黄 3s → 红 12s（周期 30s） */
export const DEFAULT_SIGNAL_PHASES: SimpleSignalPhase[] = [
  { name: 'green', duration: 15, lamp: 'green' },
  { name: 'yellow', duration: 3, lamp: 'yellow' },
  { name: 'red', duration: 12, lamp: 'red' },
]

/** 常用配时预设 */
export const SIGNAL_TIMING_PRESETS: { label: string; phases: SimpleSignalPhase[] }[] = [
  {
    label: '标准（绿15 / 黄3 / 红12）',
    phases: [
      { name: 'green', duration: 15, lamp: 'green' },
      { name: 'yellow', duration: 3, lamp: 'yellow' },
      { name: 'red', duration: 12, lamp: 'red' },
    ],
  },
  {
    label: '红灯先行（红15 / 绿12 / 黄3）',
    phases: [
      { name: 'red', duration: 15, lamp: 'red' },
      { name: 'green', duration: 12, lamp: 'green' },
      { name: 'yellow', duration: 3, lamp: 'yellow' },
    ],
  },
  {
    label: '长周期（绿25 / 黄3 / 红25）',
    phases: [
      { name: 'green', duration: 25, lamp: 'green' },
      { name: 'yellow', duration: 3, lamp: 'yellow' },
      { name: 'red', duration: 25, lamp: 'red' },
    ],
  },
  {
    label: '黄灯闪烁',
    phases: [{ name: 'flashing-yellow', duration: 10, lamp: 'flashing-yellow' }],
  },
]

/**
 * 解析 OpenSCENARIO TrafficSignalState/@state 字符串为标准灯色。
 * 支持三灯分号格式（"on;off;off" 等，顺序为 红;黄;绿）以及简写名（"red"、"green" 等）。
 * @param raw - 原始 state 属性值
 * @returns 归一化灯色
 */
export const parseSignalLampState = (raw: string): SignalLampState => {
  const s = raw.trim().toLowerCase()
  if (!s || s === 'off' || s === 'none') return 'off'

  // 三灯分号格式：red;yellow;green
  if (s.includes(';')) {
    const parts = s.split(';').map((p) => p.trim())
    const r = parts[0] ?? 'off'
    const y = parts[1] ?? 'off'
    const g = parts[2] ?? 'off'
    const isOn = (v: string) => v === 'on' || v === 'true' || v === '1'
    const isFlash = (v: string) => v.includes('flash') || v.includes('blink')
    if (isFlash(y) && !isOn(r) && !isOn(g)) return 'flashing-yellow'
    if (isOn(r) && isOn(y)) return 'red-yellow'
    if (isOn(r) || isFlash(r)) return 'red'
    if (isOn(y) || isFlash(y)) return 'yellow'
    if (isOn(g) || isFlash(g)) return 'green'
    return 'off'
  }

  if (s.includes('flash') || s.includes('blink')) return 'flashing-yellow'
  if (s.includes('red') && (s.includes('yellow') || s.includes('amber'))) return 'red-yellow'
  if (s.includes('green')) return 'green'
  if (s.includes('yellow') || s.includes('amber')) return 'yellow'
  if (s.includes('red')) return 'red'
  return 'off'
}

/**
 * 将标准灯色序列化为 OpenSCENARIO 标准三灯分号格式（红;黄;绿）
 * @param lamp - 灯色
 * @returns state 属性值
 */
export const formatSignalLampState = (lamp: SignalLampState): string => {
  switch (lamp) {
    case 'red':
      return 'on;off;off'
    case 'yellow':
      return 'off;on;off'
    case 'green':
      return 'off;off;on'
    case 'red-yellow':
      return 'on;on;off'
    case 'flashing-yellow':
      return 'off;flashing;off'
    case 'off':
      return 'off;off;off'
  }
}

/**
 * 解析控制器的累计有效延迟（沿 TrafficSignalController/@reference 链累加，带环路防护）
 * @param controllers - 全部控制器
 * @param ctrl - 目标控制器
 * @returns 有效延迟（秒）
 */
const resolveControllerDelay = (
  controllers: readonly TrafficSignalController[],
  ctrl: TrafficSignalController,
): number => {
  const byName = new Map(controllers.map((c) => [c.name, c]))
  const visited = new Set<string>([ctrl.name])
  let total = ctrl.delay
  let refName = ctrl.reference
  while (refName && !visited.has(refName)) {
    visited.add(refName)
    const parent = byName.get(refName)
    if (!parent) break
    total += parent.delay
    refName = parent.reference
  }
  return total
}

/**
 * 查找控制指定 signalId 的配时方案
 * @param controllers - 场景中的所有信号控制器
 * @param signalId - OpenDRIVE signal id
 * @returns 配时方案；未配置时返回 undefined
 */
export const findSignalTiming = (
  controllers: readonly TrafficSignalController[],
  signalId: string,
): SignalTimingPlan | undefined => {
  for (const ctrl of controllers) {
    const relevant = ctrl.phases.some((p) => p.states.some((st) => st.trafficSignalId === signalId))
    if (!relevant) continue
    const phases: SimpleSignalPhase[] = ctrl.phases.map((p) => {
      const entry = p.states.find((st) => st.trafficSignalId === signalId)
      return {
        name: p.name || entry?.lamp || 'phase',
        duration: p.duration,
        lamp: entry?.lamp ?? 'off',
      }
    })
    const cycleDuration = phases.reduce((sum, p) => sum + Math.max(0, p.duration), 0)
    return {
      controllerName: ctrl.name,
      delay: resolveControllerDelay(controllers, ctrl),
      phases,
      cycleDuration,
    }
  }
  return undefined
}

/**
 * 计算指定信号灯在时刻 time 的实时亮灯状态
 * @param controllers - 信号控制器列表
 * @param initStates - Init 中静态信号状态
 * @param signalId - OpenDRIVE signal id
 * @param time - 播放时刻（秒）
 * @returns 实时状态
 */
export const signalStateAt = (
  controllers: readonly TrafficSignalController[],
  initStates: ReadonlyMap<string, SignalLampState> | undefined,
  signalId: string,
  time: number,
): EvaluatedSignalState => {
  const plan = findSignalTiming(controllers, signalId)
  if (plan && plan.cycleDuration > 0) {
    const shifted = time - plan.delay
    const cycleTime = ((shifted % plan.cycleDuration) + plan.cycleDuration) % plan.cycleDuration
    let acc = 0
    for (let i = 0; i < plan.phases.length; i++) {
      const p = plan.phases[i]
      const dur = Math.max(0, p.duration)
      if (cycleTime < acc + dur || i === plan.phases.length - 1) {
        const remaining = Math.max(0, acc + dur - cycleTime)
        const lit =
          p.lamp === 'off'
            ? false
            : p.lamp === 'flashing-yellow'
              ? Math.floor(Math.max(0, time) * 2) % 2 === 0
              : true
        return {
          lamp: p.lamp,
          lit,
          hasTiming: true,
          phaseIndex: i,
          remaining,
          cycleDuration: plan.cycleDuration,
          cycleTime,
        }
      }
      acc += dur
    }
  }

  const staticLamp = initStates?.get(signalId) ?? 'red'
  return {
    lamp: staticLamp,
    lit: staticLamp !== 'off',
    hasTiming: false,
    phaseIndex: -1,
    remaining: 0,
    cycleDuration: 0,
    cycleTime: 0,
  }
}

/** 编辑器生成的信号控制器命名 */
export const managedControllerName = (signalId: string) => `${PREFIX}Signal_${signalId}`

/** 构造 <TrafficSignalController> 的 ElSpec */
const controllerSpec = (
  name: string,
  signalId: string,
  phases: readonly SimpleSignalPhase[],
  delay: number,
): ElSpec => [
  'TrafficSignalController',
  { name, delay },
  phases.map((p): ElSpec => [
    'Phase',
    { name: p.name || p.lamp, duration: Math.max(0.1, p.duration) },
    [['TrafficSignalState', { trafficSignalId: signalId, state: formatSignalLampState(p.lamp) }]],
  ]),
]

/** 获取控制器中涉及的所有 signalId */
const signalIdsInController = (ctrlEl: Element): Set<string> => {
  const ids = new Set<string>()
  for (const state of Array.from(ctrlEl.getElementsByTagName('TrafficSignalState'))) {
    const id = state.getAttribute('trafficSignalId')
    if (id) ids.add(id)
  }
  return ids
}

/** 从 DOM 中移除指定 signalId 在所有控制器中的状态条目（原地操作已克隆文档） */
const stripSignalFromControllersInPlace = (doc: XMLDocument, signalId: string) => {
  const network = childOf(rootOf(doc), 'RoadNetwork')
  const signals = childOf(network, 'TrafficSignals')
  if (!signals) return
  for (const ctrl of childrenOf(signals, 'TrafficSignalController')) {
    for (const phase of childrenOf(ctrl, 'Phase')) {
      for (const st of childrenOf(phase, 'TrafficSignalState')) {
        if (st.getAttribute('trafficSignalId') === signalId) removePretty(st)
      }
    }
    if (ctrl.getElementsByTagName('TrafficSignalState').length === 0) {
      removePretty(ctrl)
    }
  }
  if (!signals.firstElementChild) removePretty(signals)
}

/**
 * 设置某红绿灯的配时方案（写入 RoadNetwork/TrafficSignals/TrafficSignalController）。
 * 若原控制器仅控制此信号则原地替换；若原控制器同时控制多个信号则从中拆出本信号并新建独立控制器，
 * 避免影响其他红绿灯。
 * @param doc - 原 OpenSCENARIO 文档
 * @param signalId - OpenDRIVE signal id
 * @param phases - 相位列表（传空数组则清除配时）
 * @param delay - 周期延迟（秒）
 * @returns 新文档
 */
export const setSignalController = (
  doc: XMLDocument,
  signalId: string,
  phases: readonly SimpleSignalPhase[],
  delay = 0,
): XMLDocument => {
  const next = cloneDoc(doc)
  const root = rootOf(next)
  if (!phases.length) {
    stripSignalFromControllersInPlace(next, signalId)
    return next
  }

  const network = ensureChild(root, 'RoadNetwork', childOf(root, 'Entities') ?? null)
  // OpenSCENARIO 1.2 XSD：RoadNetwork 下 TrafficSignals 位于 UsedArea 之前
  const signals = ensureChild(network, 'TrafficSignals', childOf(network, 'UsedArea') ?? null)
  const existing = childrenOf(signals, 'TrafficSignalController').find((c) =>
    signalIdsInController(c).has(signalId),
  )

  if (existing && signalIdsInController(existing).size === 1) {
    const keepName = existing.getAttribute('name') || managedControllerName(signalId)
    replacePretty(existing, build(next, controllerSpec(keepName, signalId, phases, delay)))
    return next
  }

  if (existing) {
    stripSignalFromControllersInPlace(next, signalId)
  }
  const ensuredSignals = ensureChild(
    network,
    'TrafficSignals',
    childOf(network, 'UsedArea') ?? null,
  )
  const name = managedControllerName(signalId)
  // 若同名空壳控制器存在则替换
  const sameName = childrenOf(ensuredSignals, 'TrafficSignalController').find(
    (c) => c.getAttribute('name') === name,
  )
  const built = build(next, controllerSpec(name, signalId, phases, delay))
  if (sameName) replacePretty(sameName, built)
  else insertPretty(ensuredSignals, built)
  return next
}

/**
 * 从 OpenSCENARIO 中移除指定红绿灯的所有配时条目
 * @param doc - 原文档
 * @param signalId - OpenDRIVE signal id
 * @returns 新文档
 */
export const removeSignalFromControllers = (doc: XMLDocument, signalId: string): XMLDocument => {
  const next = cloneDoc(doc)
  stripSignalFromControllersInPlace(next, signalId)
  return next
}

/**
 * 将指定时间区间 [0, span] 内某配时方案展开为颜色段列表（供时间轴绘制）
 * @param plan - 配时方案
 * @param span - 时间轴总时长（秒）
 * @returns 颜色段 [{ start, end, lamp }]
 */
export const expandSignalBands = (
  plan: SignalTimingPlan,
  span: number,
): { start: number; end: number; lamp: SignalLampState }[] => {
  if (plan.cycleDuration <= 0 || span <= 0) return []
  const bands: { start: number; end: number; lamp: SignalLampState }[] = []
  const startCycle = Math.floor((0 - plan.delay) / plan.cycleDuration)
  const endCycle = Math.ceil((span - plan.delay) / plan.cycleDuration)
  for (let c = startCycle; c <= endCycle; c++) {
    let cursor = plan.delay + c * plan.cycleDuration
    for (const p of plan.phases) {
      const dur = Math.max(0, p.duration)
      const s0 = Math.max(0, cursor)
      const s1 = Math.min(span, cursor + dur)
      if (s1 > s0) bands.push({ start: s0, end: s1, lamp: p.lamp })
      cursor += dur
    }
  }
  return bands
}

/**
 * 统计路网中已配置有效配时方案的红绿灯数量
 * @param controllers - 信号控制器列表
 * @param signalIds - 路网红绿灯 ID 列表
 * @returns 数量
 */
export const countTimedSignals = (
  controllers: readonly TrafficSignalController[],
  signalIds: readonly string[],
): number => {
  if (!controllers.length || !signalIds.length) return 0
  return signalIds.filter((id) => {
    const plan = findSignalTiming(controllers, id)
    return !!plan && plan.cycleDuration > 0
  }).length
}

/** 供测试或辅助：序列化数值属性 */
export { fmt }
