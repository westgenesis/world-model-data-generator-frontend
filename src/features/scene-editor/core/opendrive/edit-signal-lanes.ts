/**
 * OpenDRIVE 信号车道关联无损 DOM 编辑函数（<signal>/<validity> 与 <signals>/<signalReference>）。
 * 严格遵循 ASAM OpenDRIVE 1.4–1.8 XSD 节点顺序：
 * - <signal>: validity* → dependency* → reference* → position* → userData*
 * - <signals>: signal* → signalReference* → userData*
 * - <signalReference>: validity* → userData*
 */
import { build, cloneDoc, ensureChild, fmt, insertPretty, removePretty } from '../dom'
import { child, children } from '../xml'
import type { SignalReference, SignalValidity } from './types'

/** 查找指定 id 的 <road> 元素 */
export const findRoadEl = (doc: XMLDocument, roadId: string): Element | undefined =>
  children(doc.documentElement, 'road').find((r) => r.getAttribute('id') === roadId)

/** 按 XSD 顺序查找第一个已存在的后续同级元素 */
export const firstFollowing = (parent: Element, tags: readonly string[]): Element | null => {
  const set = new Set(tags)
  return Array.from(parent.children).find((c) => set.has(c.tagName)) ?? null
}

/** 获取或按 XSD 顺序创建 <road>/<signals> */
export const ensureSignalsEl = (roadEl: Element): Element =>
  ensureChild(roadEl, 'signals', firstFollowing(roadEl, ['surface', 'railroad', 'userData']))

/** 查找道路内指定 id 的 <signal> */
export const findSignalEl = (doc: XMLDocument, roadId: string, id: string): Element | undefined =>
  children(child(findRoadEl(doc, roadId), 'signals'), 'signal').find(
    (s) => s.getAttribute('id') === id,
  )

/** 查找道路内指定 id 的 <signalReference> */
const findSignalRefEl = (doc: XMLDocument, roadId: string, id: string): Element | undefined =>
  children(child(findRoadEl(doc, roadId), 'signals'), 'signalReference').find(
    (s) => s.getAttribute('id') === id,
  )

/**
 * 原地替换元素下的全部 <validity> 子节点，保持 XSD 顺序（位于其他子元素之前）
 * @param doc - 所属文档
 * @param parent - <signal> 或 <signalReference> 元素
 * @param validities - 新区间列表（空数组表示移除所有 <validity>）
 */
export const replaceValiditiesInPlace = (
  doc: XMLDocument,
  parent: Element,
  validities: readonly SignalValidity[],
) => {
  for (const old of children(parent, 'validity')) removePretty(old)
  if (!validities.length) {
    // 无其他子节点时清理残留空白，使节点可折叠为自闭合标签
    if (!parent.firstElementChild) {
      while (parent.firstChild) parent.removeChild(parent.firstChild)
    }
    return
  }
  const before = parent.firstElementChild
  for (const v of validities) {
    const lo = Math.min(v.fromLane, v.toLane)
    const hi = Math.max(v.fromLane, v.toLane)
    insertPretty(parent, build(doc, ['validity', { fromLane: lo, toLane: hi }]), before)
  }
}

/**
 * 原地移除指定道路上指向 signalId 的所有 <signalReference>（并清理空 <signals> 容器）
 * @param roadEl - 道路元素
 * @param signalId - 物理信号 id
 */
export const removeSignalRefsOnRoadInPlace = (roadEl: Element, signalId: string) => {
  const signalsEl = child(roadEl, 'signals')
  if (!signalsEl) return
  for (const ref of children(signalsEl, 'signalReference')) {
    if (ref.getAttribute('id') === signalId) removePretty(ref)
  }
  if (!signalsEl.firstElementChild) removePretty(signalsEl)
}

/**
 * 原地移除整张路网中所有指向 signalId 的 <signalReference>
 * @param doc - 已克隆的 OpenDRIVE 文档
 * @param signalId - 物理信号 id
 */
export const removeAllSignalRefsInPlace = (doc: XMLDocument, signalId: string) => {
  for (const roadEl of children(doc.documentElement, 'road')) {
    removeSignalRefsOnRoadInPlace(roadEl, signalId)
  }
}

/**
 * 设置某道路信号 <signal> 的 <validity> 车道关联列表
 * @param doc - 原 OpenDRIVE 文档
 * @param roadId - 所属道路 id
 * @param signalId - 信号 id
 * @param validities - 新的 <validity> 列表（空数组表示清除，恢复按 orientation 全方向生效）
 * @returns 新文档
 */
export const setSignalValidities = (
  doc: XMLDocument,
  roadId: string,
  signalId: string,
  validities: readonly SignalValidity[],
): XMLDocument => {
  const next = cloneDoc(doc)
  const el = findSignalEl(next, roadId, signalId)
  if (!el) return doc
  replaceValiditiesInPlace(next, el, validities)
  return next
}

/**
 * 在目标道路上新增或更新跨道路 <signalReference> 及其 <validity>
 * @param doc - 原 OpenDRIVE 文档
 * @param targetRoadId - 被关联的目标道路 id
 * @param ref - 信号引用定义
 * @returns 新文档
 */
export const upsertSignalReference = (
  doc: XMLDocument,
  targetRoadId: string,
  ref: SignalReference,
): XMLDocument => {
  const next = cloneDoc(doc)
  const roadEl = findRoadEl(next, targetRoadId)
  if (!roadEl) throw new Error(`未找到道路「${targetRoadId}」`)
  const signalsEl = ensureSignalsEl(roadEl)
  let refEl = findSignalRefEl(next, targetRoadId, ref.id)

  if (!refEl) {
    // OpenDRIVE XSD: <signalReference> 位于 <signal> 之后、<userData> 之前
    const before = firstFollowing(signalsEl, ['userData'])
    refEl = insertPretty(
      signalsEl,
      build(next, [
        'signalReference',
        { id: ref.id, s: ref.s, t: ref.t, orientation: ref.orientation },
      ]),
      before,
    )
  } else {
    refEl.setAttribute('s', fmt(ref.s))
    refEl.setAttribute('t', fmt(ref.t))
    refEl.setAttribute('orientation', ref.orientation)
  }

  replaceValiditiesInPlace(next, refEl, ref.validities)
  return next
}

/**
 * 移除目标道路上指向指定 signalId 的 <signalReference>（并清理空 <signals> 容器）
 * @param doc - 原 OpenDRIVE 文档
 * @param targetRoadId - 目标道路 id
 * @param signalId - 被引用的信号 id
 * @returns 新文档
 */
export const removeSignalReference = (
  doc: XMLDocument,
  targetRoadId: string,
  signalId: string,
): XMLDocument => {
  const next = cloneDoc(doc)
  const roadEl = findRoadEl(next, targetRoadId)
  if (!roadEl) return doc
  const existing = findSignalRefEl(next, targetRoadId, signalId)
  if (!existing) return doc
  removeSignalRefsOnRoadInPlace(roadEl, signalId)
  return next
}
