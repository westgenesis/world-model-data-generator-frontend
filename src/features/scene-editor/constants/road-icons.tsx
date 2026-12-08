import type { SVGProps } from 'react'

/** 与 LucideIcon 兼容的图标属性 */
export interface RoadIconProps extends SVGProps<SVGSVGElement> {
  size?: number | string
  strokeWidth?: number | string
}

const baseProps = ({ size = 20, strokeWidth = 1.75, ...rest }: RoadIconProps) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  ...rest,
})

/** 斑马线图标 */
export const CrosswalkIcon = (props: RoadIconProps) => (
  <svg {...baseProps(props)}>
    <line x1="4" y1="6" x2="20" y2="6" strokeWidth={2.4} />
    <line x1="4" y1="12" x2="20" y2="12" strokeWidth={2.4} />
    <line x1="4" y1="18" x2="20" y2="18" strokeWidth={2.4} />
  </svg>
)

/** 红绿灯图标（竖向三灯） */
export const TrafficLightIcon = (props: RoadIconProps) => (
  <svg {...baseProps(props)}>
    <rect x="7" y="2.5" width="10" height="19" rx="3" />
    <circle cx="12" cy="7" r="1.6" fill="#ef4444" stroke="none" />
    <circle cx="12" cy="12" r="1.6" fill="#f59e0b" stroke="none" />
    <circle cx="12" cy="17" r="1.6" fill="#22c55e" stroke="none" />
  </svg>
)

/** 直行 + 左转组合箭头图标 */
export const StraightLeftIcon = (props: RoadIconProps) => (
  <svg {...baseProps(props)}>
    <path d="M15 20V5" />
    <path d="M11.5 8.5L15 5l3.5 3.5" />
    <path d="M15 14H7" />
    <path d="M10 11L7 14l3 3" />
  </svg>
)

/** 直行 + 右转组合箭头图标 */
export const StraightRightIcon = (props: RoadIconProps) => (
  <svg {...baseProps(props)}>
    <path d="M9 20V5" />
    <path d="M5.5 8.5L9 5l3.5 3.5" />
    <path d="M9 14h8" />
    <path d="M14 11l3 3-3 3" />
  </svg>
)

/** 左转 + 右转组合箭头图标 */
export const LeftRightIcon = (props: RoadIconProps) => (
  <svg {...baseProps(props)}>
    <path d="M12 20V11" />
    <path d="M12 11H5" />
    <path d="M8 8l-3 3 3 3" />
    <path d="M12 11h7" />
    <path d="M16 8l3 3-3 3" />
  </svg>
)

/** 掉头箭头图标 */
export const UTurnIcon = (props: RoadIconProps) => (
  <svg {...baseProps(props)}>
    <path d="M16 20V9a4 4 0 0 0-8 0v8" />
    <path d="M4.5 13.5L8 17l3.5-3.5" />
  </svg>
)
