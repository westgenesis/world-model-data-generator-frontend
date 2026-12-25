/**
 * OpenDRIVE（1.4–1.8）只读模型，覆盖平面几何、车道与路口拓扑。
 * 坐标系与规范一致：x 向东、y 向北、hdg 逆时针为正（弧度）、t 沿前进方向左侧为正。
 */

/** 三次多项式 a + b·ds + c·ds² + d·ds³，sOffset 为起点（相对道路或车道段） */
export interface Poly3 {
  sOffset: number
  a: number
  b: number
  c: number
  d: number
}

/** 参考线几何段公共字段 */
interface GeometryBase {
  /** 起点在参考线上的 s 坐标 */
  s: number
  x: number
  y: number
  hdg: number
  length: number
}

/** 平面几何段（planView/geometry 的五种类型） */
export type Geometry =
  | (GeometryBase & { kind: 'line' })
  | (GeometryBase & { kind: 'arc'; curvature: number })
  | (GeometryBase & { kind: 'spiral'; curvStart: number; curvEnd: number })
  | (GeometryBase & { kind: 'poly3'; a: number; b: number; c: number; d: number })
  | (GeometryBase & {
      kind: 'paramPoly3'
      aU: number
      bU: number
      cU: number
      dU: number
      aV: number
      bV: number
      cV: number
      dV: number
      /** arcLength：参数 p ∈ [0, length]；normalized：p ∈ [0, 1] */
      pRange: 'arcLength' | 'normalized'
    })

/** 车道标线中的显式子线定义（OpenDRIVE <roadMark><type><line .../></type></roadMark>） */
export interface RoadMarkLine {
  sOffset: number
  tOffset: number
  /** 实线段长度（m）；0 表示仅间隔 */
  length: number
  /** 间隔长度（m）；0 表示连续实线 */
  space: number
  width?: number
  color?: string
}

/** 车道标线 */
export interface RoadMark {
  sOffset: number
  /** solid / broken / solid solid / broken broken / solid broken / broken solid / curb / botts dots / none 等 */
  type: string
  color: string
  width: number
  /** 显式 <type><line .../> 定义（存在时优先于 type 默认线型） */
  lines?: RoadMarkLine[]
}

/** 道路 / 车道的前驱或后继 */
export interface LinkRef {
  elementType: 'road' | 'junction'
  elementId: string
  contactPoint?: 'start' | 'end'
}

/** 单条车道 */
export interface Lane {
  id: number
  /** driving / sidewalk / shoulder / border / none 等 */
  type: string
  /** 宽度多项式（sOffset 相对车道段起点）；与 borders 二选一 */
  widths: Poly3[]
  /** 外边界多项式（t 绝对值，sOffset 相对车道段起点） */
  borders: Poly3[]
  roadMarks: RoadMark[]
  predecessor?: number
  successor?: number
}

/** 车道段：在 [s, sEnd) 区间内车道配置不变 */
export interface LaneSection {
  s: number
  sEnd: number
  /** 左侧车道，按 id 升序（1, 2, 3 …，由内向外） */
  left: Lane[]
  center: Lane
  /** 右侧车道，按 id 降序（-1, -2, -3 …，由内向外） */
  right: Lane[]
}

/** 地面导向箭头类型 */
export type TurnArrowType =
  | 'straight'
  | 'left'
  | 'right'
  | 'straight-left'
  | 'straight-right'
  | 'left-right'
  | 'straight-left-right'
  | 'u-turn'

/** 斑马线条纹样式 */
export interface CrosswalkStyle {
  /** 条纹宽度（m），默认 0.45 */
  stripeWidth: number
  /** 条纹间距（m），默认 0.45 */
  stripeGap: number
}

/** 物体多边形顶点（相对物体局部坐标系 u/v 或道路坐标系 s/t） */
export type ObjectOutlineCorner =
  | { kind: 'local'; id?: string; u: number; v: number }
  | { kind: 'road'; id?: string; s: number; t: number }

/** 物体多边形轮廓（对应 OpenDRIVE 1.4 <outline> 或 1.6+ <outlines><outline>） */
export interface ObjectOutline {
  id?: string
  fillType?: string
  /** 是否闭合多边形（OpenDRIVE 默认 true，少于 3 个顶点时自动视为非闭合） */
  closed: boolean
  /** 是否外轮廓（false 表示内孔，OpenDRIVE 默认 true） */
  outer: boolean
  corners: ObjectOutlineCorner[]
}

/** 物体标线定义（对应 OpenDRIVE <markings><marking>） */
export interface ObjectMarking {
  color?: string
  /** 标线宽度（垂直于参考边，m） */
  width?: number
  /** 虚线单段实线长（沿参考边，m） */
  lineLength?: number
  /** 虚线单段间隔长（沿参考边，m） */
  spaceLength?: number
  /** 起点缩进（m） */
  startOffset?: number
  /** 终点缩进（m） */
  stopOffset?: number
  /** 引用的轮廓顶点 id 列表（<cornerReference id="..."/>） */
  cornerRefs?: string[]
}

/** 道路物体重复定义（OpenDRIVE <object><repeat .../>） */
export interface ObjectRepeat {
  s: number
  length: number
  /** 间距（m）；0 表示连续拉伸（如护栏、隔音墙），>0 表示离散重复（如路灯、行道树） */
  distance: number
  tStart: number
  tEnd: number
  widthStart?: number
  widthEnd?: number
  lengthStart?: number
  lengthEnd?: number
  heightStart?: number
  heightEnd?: number
  radiusStart?: number
  radiusEnd?: number
}

/** 道路物体语义分类：斑马线、导向箭头、通用路面标线（如 subtype="other"） */
export type RoadObjectSemantic = 'crosswalk' | 'arrow' | 'roadMark'

/** 道路物体（<objects><object>）：斑马线、地面箭头、通用路面标线及路侧建筑/树木/护栏等 */
export interface RoadObject {
  id: string
  name: string
  /** OpenDRIVE object@type，如 crosswalk / roadMark / building / tree / barrier / pole */
  type: string
  /** OpenDRIVE object@subtype，如 left / straight-left / other */
  subtype?: string
  s: number
  t: number
  zOffset: number
  /** 相对参考线切线的偏航角（弧度） */
  hdg: number
  length: number
  width: number
  height: number
  /** 圆形物体半径（OpenDRIVE object@radius，m，常用于杆/树/柱） */
  radius?: number
  orientation: '+' | '-' | 'none'
  /** 首个多边形轮廓顶点（兼容字段，等价于 outlines?.[0]?.corners） */
  outline?: ObjectOutlineCorner[]
  /** 全部多边形轮廓（支持 OpenDRIVE 1.6+ 多 <outline>、closed 与 outer 内孔属性） */
  outlines?: ObjectOutline[]
  /** 重复布置定义（<repeat>） */
  repeats?: ObjectRepeat[]
  /** 物体标线配置（来自 <markings><marking>） */
  markings?: ObjectMarking[]
  /** 标线颜色（来自 <markings><marking color="..."/> 或 <material roadMarkColor="..."/>，缺省按白色处理） */
  markingColor?: string
  /** 语义分类（解析后供渲染与编辑识别） */
  semantic?: RoadObjectSemantic
  /** 当 semantic === 'arrow' 时的导向箭头类型 */
  arrowType?: TurnArrowType
  /** 当 semantic === 'crosswalk' 时的条纹样式 */
  crosswalkStyle?: CrosswalkStyle
}

/** 静态交通标志分类（OpenDRIVE/StVO/MUTCD 常见标志） */
export type TrafficSignKind = 'speedLimit' | 'stop' | 'yield' | 'noEntry' | 'crosswalk' | 'generic'

/** 信号灯灯型 */
export type TrafficLightKind = 'standard' | 'straight' | 'left' | 'right'

/** 信号灯安装方式 */
export type TrafficLightMount = 'cantilever' | 'pole'

/** 信号适用车道范围 */
export interface SignalValidity {
  fromLane: number
  toLane: number
}

/** 道路信号引用（<signals><signalReference>）：跨道路复用已有信号并关联本道路车道 */
export interface SignalReference {
  /** 被引用的物理信号 id（对应某条道路 <signal/@id>） */
  id: string
  s: number
  t: number
  orientation: '+' | '-' | 'none'
  validities: SignalValidity[]
}

/** 道路信号（<signals><signal>）：红绿灯与交通标志 */
export interface RoadSignal {
  id: string
  name: string
  s: number
  t: number
  dynamic: boolean
  orientation: '+' | '-' | 'none'
  zOffset: number
  country: string
  type: string
  subtype: string
  value?: number
  unit?: string
  height: number
  width: number
  /** 相对默认朝向的附加偏航角（弧度） */
  hOffset: number
  validities: SignalValidity[]
  /** 是否识别为红绿灯 */
  isTrafficLight: boolean
  /** 是否识别为停止线（如 OpenDRIVE/StVO type="294"） */
  isStopLine?: boolean
  /** 静态交通标志分类（非红绿灯且非停止线时填充） */
  signKind?: TrafficSignKind
  /** 红绿灯灯型（圆盘三灯或方向箭头灯） */
  lightKind: TrafficLightKind
  /** 安装方式（悬臂式或立柱式） */
  mount: TrafficLightMount
  /** 悬臂长度（m，正值沿行车方向左侧伸出，负值沿右侧伸出） */
  armLength: number
}

/** 道路 */
export interface Road {
  id: string
  name: string
  length: number
  /** 所属路口 id，普通道路为 '-1' */
  junction: string
  /** 通行规则：右侧通行（RHT，默认）或左侧通行（LHT） */
  rule: 'RHT' | 'LHT'
  predecessor?: LinkRef
  successor?: LinkRef
  /** 按 s 升序 */
  geometries: Geometry[]
  /** 按 sOffset 升序 */
  laneOffsets: Poly3[]
  /** 按 s 升序 */
  laneSections: LaneSection[]
  /** 道路物体（斑马线、地面导向箭头等） */
  objects: RoadObject[]
  /** 道路信号（红绿灯、标志等） */
  signals: RoadSignal[]
  /** 道路信号引用（跨道路关联已有红绿灯/信号） */
  signalReferences: SignalReference[]
}

/** 路口内车道连接 */
export interface JunctionConnection {
  id: string
  incomingRoad: string
  connectingRoad: string
  contactPoint: 'start' | 'end'
  laneLinks: { from: number; to: number }[]
}

/** 路口 */
export interface Junction {
  id: string
  name: string
  connections: JunctionConnection[]
}

/** 解析中遇到但当前未支持的特性，用于在界面上提示 */
export interface OdrWarning {
  roadId?: string
  message: string
}

/** 路网 */
export interface RoadNetwork {
  /** header 的 revMajor.revMinor，如 "1.6" */
  version: string
  /** geoReference 原文（未做投影换算） */
  geoReference?: string
  roads: Road[]
  junctions: Junction[]
  warnings: OdrWarning[]
}
