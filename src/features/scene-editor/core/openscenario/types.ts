/**
 * OpenSCENARIO 1.x 只读模型（技术验证范围）：实体、初始位置、初始速度与折线轨迹。
 * 其余故事板内容保留在 DOM 中，导出时原样写回。
 */

/**
 * 朝向：absolute 为世界坐标系绝对朝向；
 * relative 叠加在默认朝向上（车道位置为车道行驶方向，道路位置为参考线方向，相对实体位置为参考实体朝向）
 */
export interface OscOrientation {
  type: 'absolute' | 'relative'
  h: number
}

/** 位置（已解析参数与表达式） */
export type OscPosition =
  | { kind: 'world'; x: number; y: number; h?: number }
  | {
      kind: 'lane'
      roadId: string
      laneId: number
      s: number
      offset: number
      orientation?: OscOrientation
    }
  | { kind: 'road'; roadId: string; s: number; t: number; orientation?: OscOrientation }
  | {
      kind: 'relativeObject'
      entityRef: string
      dx: number
      dy: number
      orientation?: OscOrientation
    }
  | {
      kind: 'relativeWorld'
      entityRef: string
      dx: number
      dy: number
      orientation?: OscOrientation
    }
  | {
      kind: 'relativeLane'
      entityRef: string
      dLane: number
      ds: number
      offset: number
      orientation?: OscOrientation
    }
  | {
      kind: 'relativeRoad'
      entityRef: string
      ds: number
      dt: number
      orientation?: OscOrientation
    }
  /** 未支持的位置类型，保留标签名用于提示 */
  | { kind: 'unsupported'; tag: string }

/** 实体类别 */
export type EntityKind = 'vehicle' | 'pedestrian' | 'misc'

/** 场景实体 */
export interface OscEntity {
  name: string
  kind: EntityKind
  /** 车辆类别（car / truck / bicycle …）或行人类别 */
  category: string
  /** 包围盒尺寸（米）；目录引用未加载目录文件时使用默认值 */
  length: number
  width: number
  height: number
  /** 包围盒中心相对参考点（后轴中心）的纵向偏移 */
  centerX: number
  /** 角色（OpenSCENARIO 1.2+，仅 Vehicle；如 police / ambulance）；未设置时为 undefined */
  role?: string
  /** 是否标记为自车（Vehicle/Properties 中 type=ego_vehicle，CARLA 约定） */
  ego?: boolean
  /** 从 Vehicle/@name 或 Properties/color 提取的外观颜色提示（如 red / white / #336699） */
  colorHint?: string
  /** 来自目录引用时的目录名与条目名 */
  catalog?: { catalogName: string; entryName: string }
}

/** 编辑器管理的 Story 名称：其下的轨迹由编辑器生成，可放心整体改写 */
export const EDITOR_STORY = 'WMDG_EditorStory'

/** Clothoid 轨迹形状原始定义 */
export interface OscClothoidShape {
  curvature: number
  curvatureDot: number
  length: number
  startTime?: number
  stopTime?: number
  position: OscPosition
}

/** NURBS 轨迹形状原始定义 */
export interface OscNurbsShape {
  order: number
  controlPoints: { position: OscPosition; weight: number; time?: number }[]
  knots: number[]
}

/** 折线 / Clothoid / NURBS 轨迹 */
export interface OscTrajectory {
  name: string
  /** 在文档全部 <Trajectory> 中的序号，用于定位回 DOM */
  index: number
  /** 是否位于编辑器管理的 Story 中 */
  managed: boolean
  /** 轨迹是否首尾闭合（Trajectory/@closed="true"） */
  closed?: boolean
  /** 使用该轨迹的实体（来自所在 ManeuverGroup 的 Actors） */
  actors: string[]
  /** 顶点时刻是否为仿真绝对时间（Timing domainAbsoluteRelative="absolute"） */
  absoluteTiming: boolean
  /** Timing/@scale（默认 1） */
  timingScale: number
  /** Timing/@offset（默认 0，秒） */
  timingOffset: number
  /** 所在事件是否在仿真开始时触发（无触发条件或 SimulationTimeCondition ≤ 0） */
  startsAtZero: boolean
  /** 形状类型 */
  shapeKind: 'polyline' | 'clothoid' | 'nurbs'
  vertices: { time?: number; position: OscPosition }[]
  clothoid?: OscClothoidShape
  nurbs?: OscNurbsShape
}

/** 解析中遇到但当前未支持的内容 */
export interface OscWarning {
  entity?: string
  message: string
}

/** 红绿灯亮灯状态 */
export type SignalLampState = 'red' | 'yellow' | 'green' | 'red-yellow' | 'flashing-yellow' | 'off'

/** 单个相位内某信号灯的状态条目 */
export interface TrafficSignalStateEntry {
  trafficSignalId: string
  /** 原始 OpenSCENARIO state 字符串（如 "off;off;on"） */
  rawState: string
  /** 解析后的灯色状态 */
  lamp: SignalLampState
}

/** 信号控制器中的单个相位 */
export interface TrafficSignalPhase {
  name: string
  /** 持续时间（秒） */
  duration: number
  states: TrafficSignalStateEntry[]
}

/** OpenSCENARIO RoadNetwork/TrafficSignals/TrafficSignalController */
export interface TrafficSignalController {
  name: string
  /** 周期起始延迟（秒），默认 0 */
  delay: number
  /** 参考控制器名（可选） */
  reference?: string
  phases: TrafficSignalPhase[]
}

/** OpenSCENARIO 过渡动力学曲线 */
export interface OscDynamics {
  shape: 'step' | 'linear' | 'sinusoidal' | 'cubic'
  value: number
  dimension: 'time' | 'rate' | 'distance'
}

/** 比较规则 */
export type OscRule =
  'greaterThan' | 'greaterOrEqual' | 'lessThan' | 'lessOrEqual' | 'equalTo' | 'notEqualTo'

/** Storyboard 动作（供轻量仿真引擎执行） */
export type OscStoryAction =
  | {
      kind: 'speed'
      target:
        | { kind: 'absolute'; value: number }
        | { kind: 'relative'; entityRef: string; value: number; valueType: 'delta' | 'factor' }
      dynamics: OscDynamics
    }
  | {
      kind: 'laneChange'
      target:
        | { kind: 'absolute'; laneId: number }
        | { kind: 'relative'; entityRef: string; dLane: number }
      targetOffset: number
      dynamics: OscDynamics
    }
  | {
      kind: 'laneOffset'
      target:
        { kind: 'absolute'; value: number } | { kind: 'relative'; entityRef: string; value: number }
      shape: OscDynamics['shape']
      maxLateralAcc?: number
    }
  | {
      kind: 'assignRoute'
      name: string
      waypoints: OscPosition[]
    }
  | {
      kind: 'teleport'
      position: OscPosition
    }

/** 单个触发条件细节 */
export type OscConditionDetail =
  | { kind: 'simTime'; value: number; rule: OscRule }
  | { kind: 'trafficSignal'; signalId: string; rawState: string; lamp: SignalLampState }
  | {
      kind: 'storyboardState'
      elementType: string
      elementRef: string
      state: string
    }
  | {
      kind: 'reachPosition'
      entities: string[]
      rule: 'any' | 'all'
      position: OscPosition
      tolerance: number
    }
  | { kind: 'traveledDistance'; entities: string[]; rule: 'any' | 'all'; value: number }
  | { kind: 'standStill'; entities: string[]; rule: 'any' | 'all'; duration: number }
  | { kind: 'speed'; entities: string[]; rule: 'any' | 'all'; value: number; cmp: OscRule }
  | {
      kind: 'distance'
      entities: string[]
      rule: 'any' | 'all'
      position: OscPosition
      value: number
      cmp: OscRule
    }
  | {
      kind: 'relativeDistance'
      entities: string[]
      rule: 'any' | 'all'
      entityRef: string
      distanceType: 'euclidianDistance' | 'longitudinal' | 'lateral'
      value: number
      cmp: OscRule
    }
  | { kind: 'unsupported'; tag: string }

/** 单个触发条件（含延迟与边沿语义） */
export interface OscCondition {
  name: string
  delay: number
  edge: 'rising' | 'falling' | 'risingOrFalling' | 'none'
  detail: OscConditionDetail
}

/** 触发器：外层 ConditionGroup 为 OR，内层 Condition 为 AND */
export type OscTrigger = OscCondition[][]

/** Storyboard 事件 */
export interface OscEvent {
  name: string
  priority: string
  actions: OscStoryAction[]
  startTrigger?: OscTrigger
}

/** Storyboard 动作组（不含纯 FollowTrajectoryAction 编辑器轨迹） */
export interface OscManeuverGroup {
  name: string
  maxExecutions: number
  actors: string[]
  events: OscEvent[]
  actStartTrigger?: OscTrigger
}

/** 场景环境信息（Init/GlobalAction/EnvironmentAction） */
export interface OscEnvironment {
  name: string
  dateTime?: string
  cloudState?: string
  precipitationType?: string
  precipitationIntensity?: number
  visualRange?: number
  frictionScaleFactor?: number
}

/** 场景 */
export interface Scenario {
  version: string
  description: string
  /** RoadNetwork/LogicFile 的路径（相对 xosc 文件） */
  logicFile?: string
  /** 自车 Properties 中引用的传感器配置文件路径 */
  sensorFile?: string
  entities: OscEntity[]
  /** 实体名 → 初始位置 */
  initPositions: Map<string, OscPosition>
  /** 实体名 → 初始速度（m/s） */
  initSpeeds: Map<string, number>
  trajectories: OscTrajectory[]
  /** Storyboard 行为动作组（SpeedAction / LaneChangeAction / AssignRouteAction 等） */
  maneuverGroups: OscManeuverGroup[]
  /** StopTrigger 中解析出的有效仿真时长（秒） */
  stopTime?: number
  /** 场景环境（天气/光照/路面摩擦系数） */
  environment?: OscEnvironment
  /** 红绿灯配时控制器列表（RoadNetwork/TrafficSignals） */
  trafficSignalControllers: TrafficSignalController[]
  /** Init 中静态设置的初始信号灯状态（signalId → 灯色） */
  initSignalStates: Map<string, SignalLampState>
  warnings: OscWarning[]
}
