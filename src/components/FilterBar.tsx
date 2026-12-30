import { Button } from 'antd'
import { Search } from 'lucide-react'
import type { FormEvent, ReactNode } from 'react'

export interface FilterBarProps {
  /** 筛选字段，推荐使用 FilterField */
  children: ReactNode
  /** 点击查询或表单回车提交 */
  onSearch?: () => void
  /** 点击重置 */
  onReset?: () => void
  /** 右侧操作区附加控件（如刷新按钮） */
  extra?: ReactNode
  /** 容器补充样式类 */
  className?: string
  /** 搜索区域无障碍名称，默认「列表筛选」 */
  ariaLabel?: string
}

/**
 * 列表筛选栏容器：基于容器查询自适应不同宽度（1~5 列网格 + 右侧/底部操作栏），子元素建议使用 FilterField
 * @param props - 筛选字段、查询/重置回调与操作区扩展控件
 */
export const FilterBar = ({
  children,
  onSearch,
  onReset,
  extra,
  className,
  ariaLabel = '列表筛选',
}: FilterBarProps) => {
  const hasActions = Boolean(onSearch || onReset || extra)

  /** 阻止原生表单刷新，统一交由 onSearch 处理 */
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSearch?.()
  }

  return (
    <search
      aria-label={ariaLabel}
      className={[
        '@container/filter mb-4 rounded-xl border border-line bg-card px-4 py-3 shadow-card',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-3 @[768px]/filter:flex-row @[768px]/filter:items-stretch @[768px]/filter:gap-4"
      >
        <div className="@container/fields min-w-0 flex-1">
          <div className="grid grid-cols-1 items-center gap-x-4 gap-y-3 @[460px]/fields:grid-cols-2 @[690px]/fields:grid-cols-3 @[940px]/fields:grid-cols-4 @[1260px]/fields:grid-cols-5">
            {children}
          </div>
        </div>

        {hasActions && (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line pt-3 @[768px]/filter:flex-nowrap @[768px]/filter:border-s @[768px]/filter:border-t-0 @[768px]/filter:ps-4 @[768px]/filter:pt-0">
            {onSearch && (
              <Button
                type="primary"
                htmlType="submit"
                icon={<Search size={15} strokeWidth={1.75} aria-hidden />}
              >
                查询
              </Button>
            )}
            {onReset && (
              <Button htmlType="button" onClick={onReset}>
                重置
              </Button>
            )}
            {extra}
          </div>
        )}
      </form>
    </search>
  )
}

export interface FilterFieldProps {
  /** 字段名称 */
  label: string
  /** 在多列布局下占据的网格列数（如日期时间范围选择器可传 2，默认 1） */
  span?: 1 | 2
  /** 输入控件 */
  children: ReactNode
}

/**
 * 筛选字段：极窄宽度下标签置顶，常规宽度下左侧名称 + 右侧自适应控件
 * @param props - 字段名称、列跨度与控件
 */
export const FilterField = ({ label, span = 1, children }: FilterFieldProps) => (
  <label
    className={[
      'flex min-w-0 flex-col gap-1 text-[13px] text-fg-2 select-none @[400px]/fields:flex-row @[400px]/fields:items-center @[400px]/fields:gap-2',
      span === 2 ? '@[460px]/fields:col-span-2' : undefined,
    ]
      .filter(Boolean)
      .join(' ')}
  >
    <span className="shrink-0 whitespace-nowrap">{label}</span>
    <span className="filter-field-control block min-w-0 flex-1">{children}</span>
  </label>
)
