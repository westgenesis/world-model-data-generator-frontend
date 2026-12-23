import type { TurnArrowType } from '../../core/opendrive/types'

/** 归一化坐标 [u, v]：u ∈ [-0.5, 0.5] 沿行驶方向（+u 向前），v ∈ [-0.5, 0.5] 横向（+v 向左，-v 向右） */
export type ArrowUV = [number, number]

/** 镜像翻转 v 坐标，用于由左转箭头对称生成右转箭头 */
const mirrorV = (polys: ArrowUV[][]): ArrowUV[][] =>
  polys.map((poly) => poly.map(([u, v]): ArrowUV => [u, -v]))

/** 直行箭头 */
const STRAIGHT: ArrowUV[][] = [
  [
    [-0.5, -0.09],
    [0.14, -0.09],
    [0.14, -0.34],
    [0.5, 0],
    [0.14, 0.34],
    [0.14, 0.09],
    [-0.5, 0.09],
  ],
]

/** 左转箭头（向 +v 弯折） */
const LEFT: ArrowUV[][] = [
  [
    [-0.5, -0.2],
    [0.06, -0.2],
    [0.18, -0.14],
    [0.24, -0.02],
    [0.24, 0.1],
    [0.44, 0.1],
    [0.16, 0.5],
    [-0.12, 0.1],
    [0.06, 0.1],
    [0.06, -0.02],
    [-0.5, -0.02],
  ],
]

/** 直行 + 左转组合箭头 */
const STRAIGHT_LEFT: ArrowUV[][] = [
  // 直行主干（略偏右以保持整体居中平衡）
  [
    [-0.5, -0.22],
    [0.16, -0.22],
    [0.16, -0.44],
    [0.5, -0.14],
    [0.16, 0.16],
    [0.16, -0.06],
    [-0.5, -0.06],
  ],
  // 左转分支（向 +v 伸出）
  [
    [-0.22, -0.06],
    [-0.04, -0.06],
    [0.04, 0.12],
    [0.22, 0.12],
    [-0.04, 0.5],
    [-0.3, 0.12],
    [-0.12, 0.12],
  ],
]

/** 左转 + 右转组合箭头 */
const LEFT_RIGHT: ArrowUV[][] = [
  // 底部共用竖干
  [
    [-0.5, -0.09],
    [0.16, -0.09],
    [0.16, 0.09],
    [-0.5, 0.09],
  ],
  // 左转分支
  [
    [0.0, 0.06],
    [0.16, 0.06],
    [0.16, 0.14],
    [0.36, 0.14],
    [0.08, 0.5],
    [-0.2, 0.14],
    [0.0, 0.14],
  ],
  // 右转分支
  [
    [0.0, -0.06],
    [0.16, -0.06],
    [0.16, -0.14],
    [0.36, -0.14],
    [0.08, -0.5],
    [-0.2, -0.14],
    [0.0, -0.14],
  ],
]

/** 直行 + 左转 + 右转三向组合箭头 */
const STRAIGHT_LEFT_RIGHT: ArrowUV[][] = [
  // 直行主干
  [
    [-0.5, -0.09],
    [0.16, -0.09],
    [0.16, -0.32],
    [0.5, 0],
    [0.16, 0.32],
    [0.16, 0.09],
    [-0.5, 0.09],
  ],
  // 左转分支
  [
    [-0.22, 0.06],
    [-0.04, 0.06],
    [0.02, 0.16],
    [0.2, 0.16],
    [-0.06, 0.5],
    [-0.32, 0.16],
    [-0.14, 0.16],
  ],
  // 右转分支
  [
    [-0.22, -0.06],
    [-0.04, -0.06],
    [0.02, -0.16],
    [0.2, -0.16],
    [-0.06, -0.5],
    [-0.32, -0.16],
    [-0.14, -0.16],
  ],
]

/** 掉头箭头（沿右侧前行后向左掉头指向 -u） */
const U_TURN: ArrowUV[][] = [
  [
    [-0.5, -0.34],
    [0.2, -0.34],
    [0.38, -0.24],
    [0.48, -0.04],
    [0.48, 0.14],
    [0.38, 0.34],
    [0.2, 0.42],
    [-0.08, 0.42],
    [-0.08, 0.5],
    [-0.4, 0.28],
    [-0.08, 0.06],
    [-0.08, 0.2],
    [0.18, 0.2],
    [0.28, 0.12],
    [0.28, -0.04],
    [0.18, -0.14],
    [-0.5, -0.14],
  ],
]

const ARROW_POLYGONS: Record<TurnArrowType, ArrowUV[][]> = {
  straight: STRAIGHT,
  left: LEFT,
  right: mirrorV(LEFT),
  'straight-left': STRAIGHT_LEFT,
  'straight-right': mirrorV(STRAIGHT_LEFT),
  'left-right': LEFT_RIGHT,
  'straight-left-right': STRAIGHT_LEFT_RIGHT,
  'u-turn': U_TURN,
}

/**
 * 获取指定导向箭头类型的归一化多边形顶点列表
 * @param type - 导向箭头类型
 * @returns 多边形列表
 */
export const turnArrowPolygons = (type: TurnArrowType): ArrowUV[][] =>
  ARROW_POLYGONS[type] ?? STRAIGHT

/** 导向箭头中文名 */
export const TURN_ARROW_LABELS: Record<TurnArrowType, string> = {
  straight: '直行',
  left: '左转',
  right: '右转',
  'straight-left': '直行+左转',
  'straight-right': '直行+右转',
  'left-right': '左转+右转',
  'straight-left-right': '直行+左转+右转',
  'u-turn': '掉头',
}

/** 导向箭头下拉选项 */
export const TURN_ARROW_OPTIONS: { value: TurnArrowType; label: string }[] = (
  Object.keys(TURN_ARROW_LABELS) as TurnArrowType[]
).map((value) => ({ value, label: TURN_ARROW_LABELS[value] }))
