/**
 * OpenDRIVE 道路信号（<signals><signal>：红绿灯）无损 DOM 编辑函数。
 * 从 edit.ts 拆出以保持单文件职责清晰且满足行数规范，由 edit.ts 统一再导出。
 */
import type { ElSpec } from '../dom'
import { build, cloneDoc, fmt, insertPretty, removePretty } from '../dom'
import { children, strAttr } from '../xml'
import {
  ensureSignalsEl,
  findRoadEl,
  findSignalEl,
  firstFollowing,
  removeAllSignalRefsInPlace,
  removeSignalRefsOnRoadInPlace,
  replaceValiditiesInPlace,
} from './edit-signal-lanes'
import type { SignalValidity, TrafficLightKind, TrafficLightMount } from './types'

/** 读取或创建指定 code 的 <userData> */
export const upsertUserData = (
  doc: XMLDocument,
  parent: Element,
  code: string,
  attrs: Record<string, string | number>,
) => {
  let ud = children(parent, 'userData').find((u) => strAttr(u, 'code') === code)
  if (!ud) {
    ud = insertPretty(parent, build(doc, ['userData', { code, ...attrs }]))
    return ud
  }
  for (const [k, v] of Object.entries(attrs)) {
    ud.setAttribute(k, typeof v === 'number' ? fmt(v) : v)
  }
  return ud
}

/** 红绿灯灯型对应的 OpenDRIVE type / subtype 编码 */
const trafficLightCode = (kind: TrafficLightKind): { type: string; subtype: string } => {
  switch (kind) {
    case 'left':
      return { type: '1000011', subtype: '10' }
    case 'right':
      return { type: '1000011', subtype: '20' }
    case 'straight':
      return { type: '1000011', subtype: '30' }
    default:
      return { type: '1000001', subtype: '-1' }
  }
}

/** 新增红绿灯草稿 */
export interface RoadSignalDraft {
  id: string
  name: string
  s: number
  t: number
  orientation: '+' | '-' | 'none'
  zOffset?: number
  hOffset?: number
  lightKind: TrafficLightKind
  mount: TrafficLightMount
  armLength: number
  /** 兼容单区间简写；优先使用 validities */
  validity?: SignalValidity
  /** 适用车道区间列表（空或省略表示按 orientation 全方向生效） */
  validities?: SignalValidity[]
}

/**
 * 向指定道路新增红绿灯 <signal>
 * @param doc - 原文档
 * @param roadId - 目标道路 id
 * @param draft - 红绿灯定义
 * @returns 新文档
 */
export const addRoadSignal = (
  doc: XMLDocument,
  roadId: string,
  draft: RoadSignalDraft,
): XMLDocument => {
  const next = cloneDoc(doc)
  const roadEl = findRoadEl(next, roadId)
  if (!roadEl) throw new Error(`未找到道路「${roadId}」`)
  const signalsEl = ensureSignalsEl(roadEl)
  const { type, subtype } = trafficLightCode(draft.lightKind)
  const zOffset = draft.zOffset ?? (draft.mount === 'cantilever' ? 5.2 : 3.0)
  const kids: ElSpec[] = []
  const validities = draft.validities ?? (draft.validity ? [draft.validity] : [])
  for (const v of validities) {
    kids.push([
      'validity',
      { fromLane: Math.min(v.fromLane, v.toLane), toLane: Math.max(v.fromLane, v.toLane) },
    ])
  }
  kids.push([
    'userData',
    {
      code: 'wmdg:trafficLight',
      lightKind: draft.lightKind,
      mount: draft.mount,
      armLength: draft.armLength,
    },
  ])
  const spec: ElSpec = [
    'signal',
    {
      id: draft.id,
      name: draft.name,
      s: draft.s,
      t: draft.t,
      dynamic: 'yes',
      orientation: draft.orientation,
      zOffset,
      country: 'OpenDRIVE',
      type,
      subtype,
      height: 1.0,
      width: 0.35,
      hOffset: draft.hOffset ?? 0,
    },
    kids,
  ]
  // OpenDRIVE XSD: <signal> 位于 <signalReference> 与 <userData> 之前
  insertPretty(
    signalsEl,
    build(next, spec),
    firstFollowing(signalsEl, ['signalReference', 'userData']),
  )
  return next
}

/** 修改红绿灯可更新的字段 */
export interface RoadSignalPatch {
  name?: string
  s?: number
  t?: number
  orientation?: '+' | '-' | 'none'
  zOffset?: number
  hOffset?: number
  lightKind?: TrafficLightKind
  mount?: TrafficLightMount
  armLength?: number
  /** 替换 <validity> 列表（传空数组清除，恢复按方向全车道生效） */
  validities?: SignalValidity[]
}

/**
 * 更新红绿灯属性
 * @param doc - 原文档
 * @param roadId - 道路 id
 * @param id - 信号 id
 * @param patch - 修改字段
 * @returns 新文档
 */
export const updateRoadSignal = (
  doc: XMLDocument,
  roadId: string,
  id: string,
  patch: RoadSignalPatch,
): XMLDocument => {
  const next = cloneDoc(doc)
  const el = findSignalEl(next, roadId, id)
  if (!el) return doc

  if (patch.name !== undefined) el.setAttribute('name', patch.name)
  if (patch.s !== undefined) el.setAttribute('s', fmt(patch.s))
  if (patch.t !== undefined) el.setAttribute('t', fmt(patch.t))
  if (patch.orientation !== undefined) el.setAttribute('orientation', patch.orientation)
  if (patch.zOffset !== undefined) el.setAttribute('zOffset', fmt(patch.zOffset))
  if (patch.hOffset !== undefined) el.setAttribute('hOffset', fmt(patch.hOffset))
  if (patch.lightKind !== undefined) {
    const { type, subtype } = trafficLightCode(patch.lightKind)
    el.setAttribute('type', type)
    el.setAttribute('subtype', subtype)
  }
  if (patch.validities !== undefined) {
    replaceValiditiesInPlace(next, el, patch.validities)
  }
  if (patch.lightKind !== undefined || patch.mount !== undefined || patch.armLength !== undefined) {
    const existing = children(el, 'userData').find(
      (u) => strAttr(u, 'code') === 'wmdg:trafficLight',
    )
    const curKind = existing?.getAttribute('lightKind') ?? 'standard'
    const nextMount = patch.mount ?? existing?.getAttribute('mount') ?? 'pole'
    const rawArm = existing?.getAttribute('armLength')
    const curArm = rawArm !== null && rawArm !== undefined ? Number(rawArm) : 0
    upsertUserData(next, el, 'wmdg:trafficLight', {
      lightKind: patch.lightKind ?? curKind,
      mount: nextMount,
      armLength:
        patch.armLength ??
        (Number.isFinite(curArm) ? curArm : nextMount === 'cantilever' ? 4.5 : 0),
    })
  }
  return next
}

/**
 * 移动红绿灯（支持跨道路迁移，并自动清理目标道路上重复的同 id <signalReference>）
 * @param doc - 原文档
 * @param fromRoadId - 原道路 id
 * @param id - 信号 id
 * @param toRoadId - 目标道路 id
 * @param s - 新 s 坐标
 * @param t - 新 t 坐标
 * @param orientation - 可选更新生效方向
 * @param validities - 可选替换 <validity> 列表
 * @returns 新文档
 */
export const moveRoadSignal = (
  doc: XMLDocument,
  fromRoadId: string,
  id: string,
  toRoadId: string,
  s: number,
  t: number,
  orientation?: '+' | '-' | 'none',
  validities?: readonly SignalValidity[],
): XMLDocument => {
  const next = cloneDoc(doc)
  const el = findSignalEl(next, fromRoadId, id)
  if (!el) return doc
  el.setAttribute('s', fmt(s))
  el.setAttribute('t', fmt(t))
  if (orientation !== undefined) el.setAttribute('orientation', orientation)
  if (validities !== undefined) replaceValiditiesInPlace(next, el, validities)

  if (fromRoadId !== toRoadId) {
    const toRoad = findRoadEl(next, toRoadId)
    if (!toRoad) return next
    const oldParent = el.parentElement
    removePretty(el)
    if (oldParent && !oldParent.firstElementChild) removePretty(oldParent)
    removeSignalRefsOnRoadInPlace(toRoad, id)
    const targetSignals = ensureSignalsEl(toRoad)
    insertPretty(targetSignals, el, firstFollowing(targetSignals, ['signalReference', 'userData']))
  }
  return next
}

/**
 * 删除道路信号（同步清理其他道路指向该信号的 <signalReference>）
 * @param doc - 原文档
 * @param roadId - 道路 id
 * @param id - 信号 id
 * @returns 新文档
 */
export const removeRoadSignal = (doc: XMLDocument, roadId: string, id: string): XMLDocument => {
  const next = cloneDoc(doc)
  const el = findSignalEl(next, roadId, id)
  if (!el) return doc
  const parent = el.parentElement
  removePretty(el)
  if (parent && !parent.firstElementChild) removePretty(parent)
  removeAllSignalRefsInPlace(next, id)
  return next
}
