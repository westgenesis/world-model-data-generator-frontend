import type { LaneMesh } from '../../core/opendrive/lanes'
import type { OscEntity } from '../../core/openscenario/types'

/** 画布配色：Konva 不读取 CSS 变量，按亮 / 暗主题给出具体色值（与 styles/index.css 中的 token 对应） */
export const CANVAS_PALETTE = {
  light: {
    bg: '#e8ecf1',
    driving: '#525b68',
    junction: '#5c6674',
    sidewalk: '#cfd5de',
    sidewalkEdge: '#a9b3c1',
    shoulder: '#8e98a6',
    biking: '#4e7a6d',
    parking: '#636d7b',
    median: '#9ca894',
    curb: '#dde2e8',
    rail: '#78716c',
    other: '#b4bcc7',
    hover: '#0a9ee0',
    white: '#ffffff',
    yellow: '#f5c518',
    markBlue: '#3b82f6',
    markGreen: '#22c55e',
    markRed: '#ef4444',
    markOrange: '#f97316',
    markViolet: '#a855f7',
    vehicle: '#2b7fd9',
    pedestrian: '#e07a22',
    misc: '#64748b',
    label: '#111827',
    labelBg: 'rgba(255,255,255,0.88)',
    selected: '#f04438',
    trajectory: '#0a9ee0',
    trajectoryMuted: 'rgba(10,158,224,0.45)',
    keyframe: '#ffffff',
    shadow: 'rgba(15,23,42,0.28)',
    chassisStroke: 'rgba(15,23,42,0.52)',
    glass: '#182436',
    glassHighlight: 'rgba(226,240,255,0.28)',
    roofSheen: 'rgba(255,255,255,0.18)',
    metalLight: '#cbd5e1',
    metalDark: '#475569',
    headlight: '#fff6c7',
    headlightBeam: 'rgba(255,244,185,0.22)',
    taillight: '#ef4444',
    tire: '#1b2029',
    cone: '#f97316',
    tree: '#2f8f5b',
    treeDeep: '#1f6d43',
    treeLight: '#58b87d',
    bushDeep: '#26784b',
    police: '#18263f',
    policeAccent: '#f8fafc',
    ambulance: '#f4f7fb',
    fire: '#d92d20',
    rescue: '#f59e0b',
    military: '#556338',
    militaryCamo: '#3c4728',
    militarySand: '#8b845c',
    garbage: '#16a34a',
    construction: '#ea580c',
    siren: '#ef4444',
    sirenBlue: '#2563eb',
    sign: '#15803d',
    signBlue: '#1d4ed8',
    signRed: '#dc2626',
    signYellow: '#eab308',
    island: '#7f996e',
    islandCurb: '#cbd2dc',
    marking: 'rgba(255,255,255,0.94)',
    crateWood: '#b8864b',
    crateDark: '#8c6232',
    crateTape: '#e8d5b5',
    concreteLight: '#b9c2ce',
    concreteDark: '#7b8696',
    asphaltPatch: '#3a414d',
    asphaltTar: '#1e242e',
    roofSlate: '#8a96a6',
    roofShade: '#6d7989',
    roofHighlight: '#a5b0bf',
    hvacMetal: '#cfd7e2',
    pedCoat: '#3b82f6',
    pedChildCoat: '#f97316',
    pedHair: '#2b241f',
    pedSkin: '#e8be9e',
    dogFur: '#a87544',
    animalFur: '#8a623f',
    ego: '#2563eb',
    sensorCamera: '#0ea5e9',
    sensorLidar: '#a855f7',
    sensorRadar: '#f59e0b',
    signalHousing: '#1a202c',
    signalPole: '#526072',
    signalRed: '#ef4444',
    signalYellow: '#f59e0b',
    signalGreen: '#22c55e',
    signalOff: 'rgba(148,163,184,0.28)',
    signalLaneFill: 'rgba(14,165,233,0.26)',
    signalLaneStroke: '#0284c7',
    signalLaneRefFill: 'rgba(139,92,246,0.22)',
    signalLaneRefStroke: '#7c3aed',
    paints: {
      white: '#eef2f6',
      black: '#262d38',
      silver: '#b7c0cc',
      red: '#d63b3b',
      blue: '#2b74c9',
      yellow: '#eab308',
      green: '#2d8a5e',
      orange: '#ea6a1f',
      brown: '#85583a',
    },
  },
  dark: {
    bg: '#0b0f17',
    driving: '#28313f',
    junction: '#2f3847',
    sidewalk: '#475060',
    sidewalkEdge: '#616c80',
    shoulder: '#374151',
    biking: '#284a42',
    parking: '#313b4b',
    median: '#3f4f3c',
    curb: '#636f82',
    rail: '#44403c',
    other: '#3b4453',
    hover: '#2bb3f0',
    white: '#e2e8f0',
    yellow: '#e5b80b',
    markBlue: '#60a5fa',
    markGreen: '#4ade80',
    markRed: '#f87171',
    markOrange: '#fb923c',
    markViolet: '#c084fc',
    vehicle: '#3898e8',
    pedestrian: '#f59e0b',
    misc: '#7c8ba1',
    label: '#e6eaf0',
    labelBg: 'rgba(15,23,36,0.88)',
    selected: '#f97066',
    trajectory: '#2bb3f0',
    trajectoryMuted: 'rgba(43,179,240,0.45)',
    keyframe: '#121823',
    shadow: 'rgba(0,0,0,0.48)',
    chassisStroke: 'rgba(226,232,240,0.24)',
    glass: '#09111e',
    glassHighlight: 'rgba(186,230,253,0.24)',
    roofSheen: 'rgba(255,255,255,0.12)',
    metalLight: '#94a3b8',
    metalDark: '#334155',
    headlight: '#fff1b0',
    headlightBeam: 'rgba(255,241,176,0.24)',
    taillight: '#f87171',
    tire: '#0c1018',
    cone: '#fb923c',
    tree: '#2f9664',
    treeDeep: '#1d6644',
    treeLight: '#4cc387',
    bushDeep: '#23704b',
    police: '#1e3252',
    policeAccent: '#e2e8f0',
    ambulance: '#dde4ee',
    fire: '#e53e3e',
    rescue: '#f59e0b',
    military: '#657542',
    militaryCamo: '#46522e',
    militarySand: '#9a9268',
    garbage: '#22c55e',
    construction: '#f97316',
    siren: '#f87171',
    sirenBlue: '#60a5fa',
    sign: '#1f9d55',
    signBlue: '#3b82f6',
    signRed: '#ef4444',
    signYellow: '#facc15',
    island: '#4c6344',
    islandCurb: '#64748b',
    marking: 'rgba(226,232,240,0.9)',
    crateWood: '#a67944',
    crateDark: '#7a552b',
    crateTape: '#d4be98',
    concreteLight: '#7b8799',
    concreteDark: '#4b5565',
    asphaltPatch: '#1d2430',
    asphaltTar: '#0d1118',
    roofSlate: '#596577',
    roofShade: '#424d5e',
    roofHighlight: '#728094',
    hvacMetal: '#8b98ab',
    pedCoat: '#60a5fa',
    pedChildCoat: '#fb923c',
    pedHair: '#1c1917',
    pedSkin: '#d9ae8d',
    dogFur: '#b5804e',
    animalFur: '#996e49',
    ego: '#60a5fa',
    sensorCamera: '#38bdf8',
    sensorLidar: '#c084fc',
    sensorRadar: '#fbbf24',
    signalHousing: '#0f172a',
    signalPole: '#8b9bb0',
    signalRed: '#f87171',
    signalYellow: '#fbbf24',
    signalGreen: '#4ade80',
    signalOff: 'rgba(148,163,184,0.22)',
    signalLaneFill: 'rgba(56,189,248,0.24)',
    signalLaneStroke: '#38bdf8',
    signalLaneRefFill: 'rgba(192,132,252,0.22)',
    signalLaneRefStroke: '#c084fc',
    paints: {
      white: '#dce3ec',
      black: '#333d4d',
      silver: '#98a4b5',
      red: '#e04f4f',
      blue: '#3b88df',
      yellow: '#eab308',
      green: '#34a06d',
      orange: '#f27c32',
      brown: '#9c6b49',
    },
  },
} as const

/** 当前主题的画布配色 */
export type CanvasColors = (typeof CANVAS_PALETTE)[keyof typeof CANVAS_PALETTE]

const DRIVING = new Set([
  'driving',
  'entry',
  'exit',
  'onRamp',
  'offRamp',
  'connectingRamp',
  'bidirectional',
])
const WALKING = new Set(['sidewalk', 'walking', 'crosswalk'])
const EDGE = new Set(['shoulder', 'border', 'restricted'])
const BIKING = new Set(['biking'])
const PARKING = new Set(['parking'])
const MEDIAN = new Set(['median'])
const CURB = new Set(['curb'])
const RAIL = new Set(['rail', 'tram'])

/**
 * 按车道类型取填充色（覆盖 OpenDRIVE 标准车道类型）
 * @param lane - 车道
 * @param colors - 当前配色
 * @returns 颜色
 */
export const laneFill = (lane: LaneMesh, colors: CanvasColors): string => {
  if (DRIVING.has(lane.type)) return lane.inJunction ? colors.junction : colors.driving
  if (WALKING.has(lane.type)) return colors.sidewalk
  if (BIKING.has(lane.type)) return colors.biking
  if (PARKING.has(lane.type)) return colors.parking
  if (MEDIAN.has(lane.type)) return colors.median
  if (CURB.has(lane.type)) return colors.curb
  if (RAIL.has(lane.type)) return colors.rail
  if (EDGE.has(lane.type)) return colors.shoulder
  return colors.other
}

/**
 * 按 OpenDRIVE e_roadMarkColor 映射标线颜色
 * @param color - 标线颜色属性
 * @param colors - 当前画布配色
 * @returns 渲染色值
 */
export const resolveMarkColor = (color: string, colors: CanvasColors): string => {
  switch (color.trim().toLowerCase()) {
    case 'yellow':
      return colors.yellow
    case 'blue':
      return colors.markBlue
    case 'green':
      return colors.markGreen
    case 'red':
      return colors.markRed
    case 'orange':
      return colors.markOrange
    case 'violet':
      return colors.markViolet
    default:
      return colors.white
  }
}

/**
 * 按角色、外观颜色提示与自车标记解析车辆主体涂装色
 * @param entity - 实体
 * @param colors - 当前画布配色
 * @returns 涂装色值
 */
export const resolveVehicleBodyColor = (
  entity: Pick<OscEntity, 'kind' | 'category' | 'role' | 'ego' | 'colorHint'>,
  colors: CanvasColors,
): string => {
  if (entity.role) {
    const roleMap: Record<string, string> = {
      police: colors.police,
      ambulance: colors.ambulance,
      fire: colors.fire,
      roadAssistance: colors.rescue,
      military: colors.military,
      garbageCollection: colors.garbage,
      roadConstruction: colors.construction,
    }
    if (roleMap[entity.role]) return roleMap[entity.role]
  }
  if (entity.colorHint) {
    const hint = entity.colorHint.trim().toLowerCase()
    if (/^#[0-9a-f]{3,8}$/i.test(hint)) return hint
    const mapped = (colors.paints as Record<string, string>)[hint]
    if (mapped) return mapped
  }
  if (entity.kind === 'vehicle') {
    if (entity.ego) return colors.paints.white
    const cat = entity.category.toLowerCase()
    if (cat === 'truck' || cat === 'semitrailer' || cat === 'trailer') return colors.paints.silver
    if (cat === 'bus') return colors.paints.green
    if (cat === 'tram' || cat === 'train') return colors.paints.white
    if (cat === 'van') return colors.paints.silver
    if (cat === 'motorbike') return colors.paints.red
    if (cat === 'bicycle') return colors.paints.blue
    return colors.vehicle
  }
  return colors[entity.kind]
}
