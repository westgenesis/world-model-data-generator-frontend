/**
 * OpenDRIVE 编辑函数：输入旧文档，返回修改后的新文档（旧文档不变）。
 * 负责道路物体（<objects><object>：斑马线、转弯箭头）与道路信号（<signals><signal>：红绿灯）的增删改，
 * 其余内容与注释原样保留，插入位置遵循 OpenDRIVE XSD 元素顺序。
 * 信号编辑位于 edit-signals.ts，这里统一再导出。
 */
import type { ElSpec } from '../dom'
import { build, cloneDoc, ensureChild, fmt, insertPretty, removePretty } from '../dom'
import { child, children, numAttr, strAttr } from '../xml'
import { findRoadEl, firstFollowing } from './edit-signal-lanes'
import { upsertUserData } from './edit-signals'
import type { CrosswalkStyle, RoadObjectSemantic, TurnArrowType } from './types'

export type { RoadSignalDraft, RoadSignalPatch } from './edit-signals'
export { addRoadSignal, moveRoadSignal, removeRoadSignal, updateRoadSignal } from './edit-signals'

/** 获取或按 XSD 顺序创建 <road>/<objects> */
const ensureObjectsEl = (roadEl: Element): Element =>
  ensureChild(
    roadEl,
    'objects',
    firstFollowing(roadEl, ['signals', 'surface', 'railroad', 'userData']),
  )

/** 查找道路内指定 id 的 <object> */
const findObjectEl = (doc: XMLDocument, roadId: string, id: string): Element | undefined =>
  children(child(findRoadEl(doc, roadId), 'objects'), 'object').find(
    (o) => o.getAttribute('id') === id,
  )

/**
 * 生成路网内不重复的数字字符串 ID（扫描现有 object 与 signal 的 id，取最大值 + 1）
 * @param doc - OpenDRIVE 文档
 * @param minStart - 起始最小值（避免与简单道路 id 混淆）
 * @returns 新 ID 字符串
 */
export const nextRoadElementId = (doc: XMLDocument, minStart = 100): string => {
  const used = new Set<string>()
  let maxNum = minStart - 1
  for (const tag of ['object', 'signal']) {
    for (const el of Array.from(doc.getElementsByTagName(tag))) {
      const id = el.getAttribute('id') ?? ''
      used.add(id)
      const n = Number(id)
      if (Number.isInteger(n) && n > maxNum) maxNum = n
    }
  }
  for (let n = maxNum + 1; ; n++) {
    const candidate = String(n)
    if (!used.has(candidate)) return candidate
  }
}

/** 生成不重复的道路物体 / 信号中文名称 */
export const uniqueRoadItemName = (existing: Iterable<string>, prefix: string): string => {
  const set = new Set(existing)
  for (let i = 1; ; i++) if (!set.has(`${prefix}${i}`)) return `${prefix}${i}`
}

/** 新增斑马线、转弯箭头或通用路面标线的草稿 */
export interface RoadObjectDraft {
  id: string
  name: string
  semantic: RoadObjectSemantic
  subtype?: string
  markingColor?: string
  s: number
  t: number
  hdg: number
  length: number
  width: number
  height?: number
  arrowType?: TurnArrowType
  crosswalkStyle?: CrosswalkStyle
}

/** 构造 <object> 的 ElSpec（严格遵守 OpenDRIVE XSD 顺序：material → markings → userData） */
const roadObjectSpec = (d: RoadObjectDraft): ElSpec => {
  const isCrosswalk = d.semantic === 'crosswalk'
  const subtype = isCrosswalk
    ? undefined
    : d.semantic === 'arrow'
      ? (d.arrowType ?? 'straight')
      : d.subtype
  const attrs: Record<string, string | number> = {
    id: d.id,
    name: d.name,
    type: isCrosswalk ? 'crosswalk' : 'roadMark',
    ...(subtype ? { subtype } : {}),
    s: d.s,
    t: d.t,
    zOffset: 0,
    orientation: 'none',
    length: d.length,
    width: d.width,
    height: d.height ?? 0.01,
    hdg: d.hdg,
    pitch: 0,
    roll: 0,
  }
  const kids: ElSpec[] = []
  if (d.markingColor) kids.push(['material', { roadMarkColor: d.markingColor }])
  if (isCrosswalk && d.crosswalkStyle) {
    const { stripeWidth, stripeGap } = d.crosswalkStyle
    kids.push(['userData', { code: 'wmdg:crosswalk', stripeWidth, stripeGap }])
  }
  return ['object', attrs, kids]
}

/**
 * 向指定道路新增物体（斑马线 / 转弯箭头）
 * @param doc - 原 OpenDRIVE 文档
 * @param roadId - 目标道路 id
 * @param draft - 物体定义
 * @returns 新文档
 */
export const addRoadObject = (
  doc: XMLDocument,
  roadId: string,
  draft: RoadObjectDraft,
): XMLDocument => {
  const next = cloneDoc(doc)
  const roadEl = findRoadEl(next, roadId)
  if (!roadEl) throw new Error(`未找到道路「${roadId}」`)
  const objectsEl = ensureObjectsEl(roadEl)
  insertPretty(objectsEl, build(next, roadObjectSpec(draft)))
  return next
}

/** 修改道路物体可更新的字段 */
export interface RoadObjectPatch {
  name?: string
  s?: number
  t?: number
  hdg?: number
  length?: number
  width?: number
  arrowType?: TurnArrowType
  crosswalkStyle?: Partial<CrosswalkStyle>
}

/** 清理物体上的 <outline> / <outlines>（修改尺寸或切换模板箭头时调用） */
const clearOutlines = (el: Element) => {
  for (const tag of ['outline', 'outlines']) {
    for (const node of children(el, tag)) removePretty(node)
  }
}

/**
 * 更新道路物体属性；当修改 length/width 或切换箭头类型时清理旧 outline 以便新几何生效
 * @param doc - 原文档
 * @param roadId - 道路 id
 * @param id - 物体 id
 * @param patch - 修改字段
 * @returns 新文档
 */
export const updateRoadObject = (
  doc: XMLDocument,
  roadId: string,
  id: string,
  patch: RoadObjectPatch,
): XMLDocument => {
  const next = cloneDoc(doc)
  const el = findObjectEl(next, roadId, id)
  if (!el) return doc

  if (patch.name !== undefined) el.setAttribute('name', patch.name)
  if (patch.s !== undefined) el.setAttribute('s', fmt(patch.s))
  if (patch.t !== undefined) el.setAttribute('t', fmt(patch.t))
  if (patch.hdg !== undefined) el.setAttribute('hdg', fmt(patch.hdg))
  if (patch.length !== undefined || patch.width !== undefined) {
    if (patch.length !== undefined) el.setAttribute('length', fmt(patch.length))
    if (patch.width !== undefined) el.setAttribute('width', fmt(patch.width))
    clearOutlines(el)
  }
  if (patch.arrowType !== undefined) {
    el.setAttribute('subtype', patch.arrowType)
    clearOutlines(el)
    if (numAttr(el, 'length') <= 0) el.setAttribute('length', '6')
    if (numAttr(el, 'width') <= 0) el.setAttribute('width', '1.8')
    const ud = children(el, 'userData').find((u) => strAttr(u, 'code') === 'wmdg:arrow')
    if (ud) ud.setAttribute('arrowType', patch.arrowType)
  }
  if (patch.crosswalkStyle) {
    const existing = children(el, 'userData').find((u) => strAttr(u, 'code') === 'wmdg:crosswalk')
    const marking = children(el, 'markings')
      .flatMap((c) => children(c, 'marking'))
      .find((m) => m.hasAttribute('lineLength') || m.hasAttribute('spaceLength'))
    const curW =
      Number(
        existing?.getAttribute('stripeWidth') ?? marking?.getAttribute('lineLength') ?? 0.45,
      ) || 0.45
    const curG =
      Number(existing?.getAttribute('stripeGap') ?? marking?.getAttribute('spaceLength') ?? 0.45) ||
      0.45
    const nextW = patch.crosswalkStyle.stripeWidth ?? curW
    const nextG = patch.crosswalkStyle.stripeGap ?? curG
    if (marking) {
      if (marking.hasAttribute('lineLength')) marking.setAttribute('lineLength', fmt(nextW))
      if (marking.hasAttribute('spaceLength')) marking.setAttribute('spaceLength', fmt(nextG))
    }
    upsertUserData(next, el, 'wmdg:crosswalk', { stripeWidth: nextW, stripeGap: nextG })
  }
  return next
}

/**
 * 移动道路物体（支持跨道路迁移；若含 <cornerRoad> 则同步平移其道路坐标）
 * @param doc - 原文档
 * @param fromRoadId - 原道路 id
 * @param id - 物体 id
 * @param toRoadId - 目标道路 id
 * @param s - 新 s 坐标
 * @param t - 新 t 坐标
 * @param hdg - 可选新局部航向（弧度）
 * @returns 新文档
 */
export const moveRoadObject = (
  doc: XMLDocument,
  fromRoadId: string,
  id: string,
  toRoadId: string,
  s: number,
  t: number,
  hdg?: number,
): XMLDocument => {
  const next = cloneDoc(doc)
  const el = findObjectEl(next, fromRoadId, id)
  if (!el) return doc
  const ds = s - numAttr(el, 's')
  const dt = t - numAttr(el, 't')
  el.setAttribute('s', fmt(s))
  el.setAttribute('t', fmt(t))
  if (hdg !== undefined) el.setAttribute('hdg', fmt(hdg))
  if (ds !== 0 || dt !== 0) {
    for (const cr of Array.from(el.getElementsByTagName('cornerRoad'))) {
      cr.setAttribute('s', fmt(numAttr(cr, 's') + ds))
      cr.setAttribute('t', fmt(numAttr(cr, 't') + dt))
    }
  }

  if (fromRoadId !== toRoadId) {
    const toRoad = findRoadEl(next, toRoadId)
    if (!toRoad) return next
    const oldParent = el.parentElement
    removePretty(el)
    if (oldParent && !oldParent.firstElementChild) removePretty(oldParent)
    insertPretty(ensureObjectsEl(toRoad), el)
  }
  return next
}

/**
 * 删除道路物体
 * @param doc - 原文档
 * @param roadId - 道路 id
 * @param id - 物体 id
 * @returns 新文档
 */
export const removeRoadObject = (doc: XMLDocument, roadId: string, id: string): XMLDocument => {
  const next = cloneDoc(doc)
  const el = findObjectEl(next, roadId, id)
  if (!el) return doc
  const parent = el.parentElement
  removePretty(el)
  if (parent && !parent.firstElementChild) removePretty(parent)
  return next
}
