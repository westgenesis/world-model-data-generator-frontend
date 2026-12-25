/**
 * OpenDRIVE 道路物体（<objects><object>）与道路信号（<signals><signal>）解析。
 * 从 parse.ts 拆出以保持单文件职责清晰。
 */
import { child, children, numAttr, strAttr } from '../xml'
import type {
  CrosswalkStyle,
  ObjectMarking,
  ObjectOutline,
  ObjectOutlineCorner,
  ObjectRepeat,
  RoadObject,
  RoadObjectSemantic,
  RoadSignal,
  SignalReference,
  SignalValidity,
  TrafficLightKind,
  TrafficLightMount,
  TrafficSignKind,
  TurnArrowType,
} from './types'

/** 默认斑马线条纹样式 */
export const DEFAULT_CROSSWALK_STYLE: CrosswalkStyle = {
  stripeWidth: 0.45,
  stripeGap: 0.45,
}

/** 导向箭头 subtype 别名映射 */
const ARROW_ALIASES: Record<string, TurnArrowType> = {
  straight: 'straight',
  forward: 'straight',
  ahead: 'straight',
  through: 'straight',
  left: 'left',
  leftturn: 'left',
  turnleft: 'left',
  right: 'right',
  rightturn: 'right',
  turnright: 'right',
  straightleft: 'straight-left',
  'straight-left': 'straight-left',
  straight_left: 'straight-left',
  throughleft: 'straight-left',
  leftstraight: 'straight-left',
  straightright: 'straight-right',
  'straight-right': 'straight-right',
  straight_right: 'straight-right',
  throughright: 'straight-right',
  rightstraight: 'straight-right',
  leftright: 'left-right',
  'left-right': 'left-right',
  left_right: 'left-right',
  straightleftright: 'straight-left-right',
  'straight-left-right': 'straight-left-right',
  straight_left_right: 'straight-left-right',
  uturn: 'u-turn',
  'u-turn': 'u-turn',
  u_turn: 'u-turn',
  turnaround: 'u-turn',
}

/**
 * 归一化导向箭头类型字符串
 * @param raw - 原始 subtype 或关键字
 * @returns 箭头类型，无法识别时返回 undefined
 */
export const parseTurnArrowType = (raw: string | undefined): TurnArrowType | undefined => {
  if (!raw) return undefined
  const key = raw.trim().toLowerCase()
  if (ARROW_ALIASES[key]) return ARROW_ALIASES[key]
  const hasLeft = key.includes('left') || key.includes('左')
  const hasRight = key.includes('right') || key.includes('右')
  const hasStraight = key.includes('straight') || key.includes('ahead') || key.includes('直')
  if (
    key.includes('uturn') ||
    key.includes('u-turn') ||
    key.includes('u_turn') ||
    key.includes('turnaround') ||
    key.includes('掉头') ||
    key.includes('调头')
  ) {
    return 'u-turn'
  }
  if (hasStraight && hasLeft && hasRight) return 'straight-left-right'
  if (hasStraight && hasLeft) return 'straight-left'
  if (hasStraight && hasRight) return 'straight-right'
  if (hasLeft && hasRight) return 'left-right'
  if (hasLeft) return 'left'
  if (hasRight) return 'right'
  if (hasStraight) return 'straight'
  return undefined
}

/** 读取指定 code 的 userData 元素 */
const findUserData = (el: Element, code: string): Element | undefined =>
  children(el, 'userData').find((u) => strAttr(u, 'code') === code)

/** 规范化 orientation 属性 */
const readOrientation = (el: Element): '+' | '-' | 'none' => {
  const o = strAttr(el, 'orientation')
  return o === '+' || o === '-' ? o : 'none'
}

/**
 * 读取 object 的全部 outline 轮廓（支持 OpenDRIVE 1.4 的 <outline> 与 1.6+ 的 <outlines><outline>）
 * 允许 2 顶点参考边轮廓（如斑马线 centerline + <marking>），顶点少于 3 个时自动标记为非闭合。
 * @param el - object 元素
 * @returns 轮廓列表；无有效轮廓时返回 undefined
 */
const readOutlines = (el: Element): ObjectOutline[] | undefined => {
  const outlineEls = [
    ...children(el, 'outline'),
    ...children(el, 'outlines').flatMap((container) => children(container, 'outline')),
  ]
  if (!outlineEls.length) return undefined
  const outlines: ObjectOutline[] = []
  for (const outlineEl of outlineEls) {
    const rawClosed = strAttr(outlineEl, 'closed').toLowerCase() !== 'false'
    const outer = strAttr(outlineEl, 'outer').toLowerCase() !== 'false'
    const corners: ObjectOutlineCorner[] = []
    for (const c of children(outlineEl)) {
      const cornerId = strAttr(c, 'id') || undefined
      if (c.tagName === 'cornerLocal') {
        corners.push({
          kind: 'local',
          ...(cornerId ? { id: cornerId } : {}),
          u: numAttr(c, 'u'),
          v: numAttr(c, 'v'),
        })
      } else if (c.tagName === 'cornerRoad') {
        corners.push({
          kind: 'road',
          ...(cornerId ? { id: cornerId } : {}),
          s: numAttr(c, 's'),
          t: numAttr(c, 't'),
        })
      }
    }
    if (corners.length >= 2) {
      outlines.push({
        id: strAttr(outlineEl, 'id') || undefined,
        fillType: strAttr(outlineEl, 'fillType') || undefined,
        closed: rawClosed && corners.length >= 3,
        outer,
        corners,
      })
    }
  }
  return outlines.length > 0 ? outlines : undefined
}

/** 读取物体 <markings><marking> 列表 */
const readMarkings = (el: Element): ObjectMarking[] | undefined => {
  const markingEls = children(el, 'markings').flatMap((container) => children(container, 'marking'))
  if (!markingEls.length) return undefined
  const markings: ObjectMarking[] = markingEls.map((m) => {
    const color = strAttr(m, 'color').trim().toLowerCase() || undefined
    const width = m.hasAttribute('width') ? numAttr(m, 'width') : undefined
    const lineLength = m.hasAttribute('lineLength') ? numAttr(m, 'lineLength') : undefined
    const spaceLength = m.hasAttribute('spaceLength') ? numAttr(m, 'spaceLength') : undefined
    const startOffset = m.hasAttribute('startOffset') ? numAttr(m, 'startOffset') : undefined
    const stopOffset = m.hasAttribute('stopOffset') ? numAttr(m, 'stopOffset') : undefined
    const refs = children(m, 'cornerReference')
      .map((r) => strAttr(r, 'id'))
      .filter(Boolean)
    return {
      ...(color ? { color } : {}),
      ...(width !== undefined && width > 0 ? { width } : {}),
      ...(lineLength !== undefined && lineLength > 0 ? { lineLength } : {}),
      ...(spaceLength !== undefined && spaceLength > 0 ? { spaceLength } : {}),
      ...(startOffset !== undefined && startOffset > 0 ? { startOffset } : {}),
      ...(stopOffset !== undefined && stopOffset > 0 ? { stopOffset } : {}),
      ...(refs.length > 0 ? { cornerRefs: refs } : {}),
    }
  })
  return markings.length > 0 ? markings : undefined
}

/** 读取物体 <repeat> 列表 */
const readRepeats = (el: Element): ObjectRepeat[] | undefined => {
  const els = children(el, 'repeat')
  if (!els.length) return undefined
  const optNum = (node: Element, key: string) =>
    node.hasAttribute(key) ? numAttr(node, key) : undefined
  const repeats: ObjectRepeat[] = els
    .map((r) => ({
      s: numAttr(r, 's'),
      length: numAttr(r, 'length'),
      distance: numAttr(r, 'distance'),
      tStart: numAttr(r, 'tStart'),
      tEnd: numAttr(r, 'tEnd'),
      widthStart: optNum(r, 'widthStart'),
      widthEnd: optNum(r, 'widthEnd'),
      lengthStart: optNum(r, 'lengthStart'),
      lengthEnd: optNum(r, 'lengthEnd'),
      heightStart: optNum(r, 'heightStart'),
      heightEnd: optNum(r, 'heightEnd'),
      radiusStart: optNum(r, 'radiusStart'),
      radiusEnd: optNum(r, 'radiusEnd'),
    }))
    .filter((r) => r.length > 0)
  return repeats.length > 0 ? repeats : undefined
}

/** 读取物体标线颜色（支持 <markings><marking color="..."/> 与 <material roadMarkColor="..."/>） */
const readMarkingColor = (
  el: Element,
  markings: readonly ObjectMarking[] | undefined,
): string | undefined => {
  const fromMarkings = markings?.find((m) => m.color)?.color
  if (fromMarkings) return fromMarkings
  for (const m of children(child(el, 'markings'), 'marking')) {
    const color = strAttr(m, 'color').trim().toLowerCase()
    if (color) return color
  }
  for (const mat of children(el, 'material')) {
    const color = strAttr(mat, 'roadMarkColor').trim().toLowerCase()
    if (color) return color
  }
  return undefined
}

/**
 * 读取道路物体 <object>
 * @param el - object 元素
 * @returns 道路物体
 */
export const readRoadObject = (el: Element): RoadObject => {
  const id = strAttr(el, 'id')
  const name = strAttr(el, 'name')
  const type = strAttr(el, 'type')
  const subtype = strAttr(el, 'subtype') || undefined
  const typeLower = type.toLowerCase()
  const subtypeLower = (subtype ?? '').toLowerCase()
  const nameLower = name.toLowerCase()
  const subtypeArrow = parseTurnArrowType(subtype)

  const cwData = findUserData(el, 'wmdg:crosswalk')
  const arrowData = findUserData(el, 'wmdg:arrow')
  const resolvedArrowType =
    parseTurnArrowType(strAttr(arrowData, 'arrowType')) ?? subtypeArrow ?? parseTurnArrowType(name)

  const outlines = readOutlines(el)
  const repeats = readRepeats(el)
  const markings = readMarkings(el)
  const radius = el.hasAttribute('radius') ? numAttr(el, 'radius') : undefined
  const cwMarking = markings?.find((m) => m.lineLength !== undefined || m.spaceLength !== undefined)

  let semantic: RoadObjectSemantic | undefined
  let arrowType: TurnArrowType | undefined
  let crosswalkStyle: CrosswalkStyle | undefined

  if (
    typeLower === 'crosswalk' ||
    cwData ||
    nameLower.includes('crosswalk') ||
    nameLower.includes('zebra') ||
    name.includes('斑马线') ||
    name.includes('人行横道')
  ) {
    semantic = 'crosswalk'
    crosswalkStyle = {
      stripeWidth: Math.max(
        0.1,
        numAttr(
          cwData,
          'stripeWidth',
          cwMarking?.lineLength ?? DEFAULT_CROSSWALK_STYLE.stripeWidth,
        ),
      ),
      stripeGap: Math.max(
        0.1,
        numAttr(cwData, 'stripeGap', cwMarking?.spaceLength ?? DEFAULT_CROSSWALK_STYLE.stripeGap),
      ),
    }
  } else if (
    typeLower === 'arrow' ||
    arrowData ||
    resolvedArrowType !== undefined ||
    subtypeLower.includes('arrow') ||
    nameLower.includes('arrow') ||
    name.includes('箭头') ||
    name.includes('导向')
  ) {
    semantic = 'arrow'
    arrowType = resolvedArrowType ?? 'straight'
  } else if (
    typeLower === 'roadmark' ||
    typeLower === 'marking' ||
    typeLower === 'roadmarking' ||
    typeLower === 'pavementmarking'
  ) {
    semantic = 'roadMark'
  }

  return {
    id,
    name,
    type,
    subtype,
    s: numAttr(el, 's'),
    t: numAttr(el, 't'),
    zOffset: numAttr(el, 'zOffset'),
    hdg: numAttr(el, 'hdg'),
    length: numAttr(el, 'length'),
    width: numAttr(el, 'width'),
    height: numAttr(el, 'height'),
    ...(radius !== undefined && radius > 0 ? { radius } : {}),
    orientation: readOrientation(el),
    outline: outlines?.[0]?.corners,
    outlines,
    ...(repeats ? { repeats } : {}),
    markings,
    markingColor: readMarkingColor(el, markings),
    semantic,
    arrowType,
    crosswalkStyle,
  }
}

/** OpenDRIVE / StVO 常见红绿灯 type 编码 */
const TRAFFIC_LIGHT_TYPES = new Set([
  '1000001',
  '1000002',
  '1000007',
  '1000008',
  '1000009',
  '1000010',
  '1000011',
  '1000012',
  '1000013',
  'trafficlight',
  'traffic_light',
  'signal',
])

/** 推断红绿灯灯型 */
const inferTrafficLightKind = (
  type: string,
  subtype: string,
  udKind: string,
  name: string,
): TrafficLightKind => {
  if (udKind === 'standard' || udKind === 'straight' || udKind === 'left' || udKind === 'right') {
    return udKind
  }
  if (type === '1000011') {
    if (subtype === '10' || subtype === '40') return 'left'
    if (subtype === '20' || subtype === '50') return 'right'
    if (subtype === '30') return 'straight'
  }
  const lower = `${subtype} ${name}`.toLowerCase()
  if (lower.includes('left') || lower.includes('左')) return 'left'
  if (lower.includes('right') || lower.includes('右')) return 'right'
  if (lower.includes('straight') || lower.includes('直')) return 'straight'
  return 'standard'
}

/** 读取元素下的全部 <validity> 子节点 */
const readValidities = (el: Element): SignalValidity[] =>
  children(el, 'validity').map((v) => ({
    fromLane: numAttr(v, 'fromLane'),
    toLane: numAttr(v, 'toLane'),
  }))

/** 推断静态交通标志类型（OpenDRIVE / StVO / MUTCD 编码与常见命名） */
const inferTrafficSignKind = (
  type: string,
  name: string,
  value: number | undefined,
): TrafficSignKind => {
  const t = type.trim().toLowerCase()
  const n = name.trim().toLowerCase()
  if (
    t === '274' ||
    t === 'r2-1' ||
    t.startsWith('speed') ||
    n.includes('speed') ||
    n.includes('限速')
  ) {
    return 'speedLimit'
  }
  if (t === '206' || t === 'r1-1' || t === 'stop' || n.includes('stop') || n.includes('停车让行')) {
    return 'stop'
  }
  if (
    t === '205' ||
    t === 'r1-2' ||
    t === 'yield' ||
    t === 'giveway' ||
    n.includes('yield') ||
    n.includes('减速让行')
  ) {
    return 'yield'
  }
  if (t === '267' || t === 'r5-1' || n.includes('noentry') || n.includes('禁止驶入')) {
    return 'noEntry'
  }
  if (
    t === '350' ||
    n.includes('crosswalk') ||
    n.includes('pedestrian') ||
    n.includes('人行横道')
  ) {
    return 'crosswalk'
  }
  if (value !== undefined && value > 0 && value <= 200) return 'speedLimit'
  return 'generic'
}

/**
 * 读取道路信号 <signal>
 * @param el - signal 元素
 * @returns 道路信号
 */
export const readRoadSignal = (el: Element): RoadSignal => {
  const id = strAttr(el, 'id')
  const name = strAttr(el, 'name')
  const dynamic = strAttr(el, 'dynamic').toLowerCase() === 'yes'
  const type = strAttr(el, 'type')
  const subtype = strAttr(el, 'subtype')
  const zOffset = numAttr(el, 'zOffset')
  const value = el.hasAttribute('value') ? numAttr(el, 'value') : undefined
  const typeLower = type.toLowerCase()
  const nameLower = name.toLowerCase()
  const tlData = findUserData(el, 'wmdg:trafficLight')

  const isTrafficLight =
    !!tlData ||
    TRAFFIC_LIGHT_TYPES.has(typeLower) ||
    (dynamic &&
      (typeLower === '' ||
        typeLower === '-1' ||
        nameLower.includes('light') ||
        nameLower.includes('signal') ||
        name.includes('红绿灯') ||
        name.includes('信号灯')))

  const udMount = strAttr(tlData, 'mount')
  // 仅在显式配置 wmdg:trafficLight mount="cantilever" 时按悬臂渲染；
  // 外部标准 OpenDRIVE <signal> 的 (s, t) 本身就是信号灯坐标，不再按 zOffset 凭空附加 4.5 m 偏移
  const mount: TrafficLightMount = udMount === 'cantilever' ? 'cantilever' : 'pole'

  const defaultArm = mount === 'cantilever' ? 4.5 : 0
  const armLength = tlData?.hasAttribute('armLength')
    ? numAttr(tlData, 'armLength', defaultArm)
    : defaultArm

  const validities = readValidities(el)

  const isStopLine =
    !isTrafficLight &&
    (type === '294' ||
      nameLower.includes('stopline') ||
      nameLower.includes('stop_line') ||
      name.includes('停止线'))

  const signKind =
    !isTrafficLight && !isStopLine ? inferTrafficSignKind(type, name, value) : undefined

  return {
    id,
    name,
    s: numAttr(el, 's'),
    t: numAttr(el, 't'),
    dynamic,
    orientation: readOrientation(el),
    zOffset,
    country: strAttr(el, 'country'),
    type,
    subtype,
    value,
    unit: strAttr(el, 'unit') || undefined,
    height: numAttr(el, 'height', 1),
    width: numAttr(el, 'width', 0.35),
    hOffset: numAttr(el, 'hOffset'),
    validities,
    isTrafficLight,
    isStopLine,
    ...(signKind ? { signKind } : {}),
    lightKind: inferTrafficLightKind(type, subtype, strAttr(tlData, 'lightKind'), name),
    mount,
    armLength,
  }
}

/**
 * 读取道路信号引用 <signalReference>
 * @param el - signalReference 元素
 * @returns 道路信号引用
 */
export const readSignalReference = (el: Element): SignalReference => ({
  id: strAttr(el, 'id'),
  s: numAttr(el, 's'),
  t: numAttr(el, 't'),
  orientation: readOrientation(el),
  validities: readValidities(el),
})
