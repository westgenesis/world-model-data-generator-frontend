import { Empty, Input, Skeleton, Tooltip } from 'antd'
import { ChevronDown, CircleHelp, Database, Layers, Search, Sprout } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Dataset } from '@/api/datasets'
import { EnumTag } from '@/components/EnumTag'
import { EnabledState } from '@/constants/enums'
import { formatBytes, formatNumber } from '@/lib/format'

interface SeedDatasetFilterPanelProps {
  /** 种子数据集列表 */
  datasets: Dataset[]
  /** 当前选中的数据集 ID；null 表示「全部片段」 */
  selectedId: number | null
  /** 是否正在加载数据集列表 */
  loading: boolean
  /** 选中数据集或切换回「全部片段」 */
  onSelect: (id: number | null) => void
}

/**
 * 种子数据页左侧数据集筛选面板：展示「全部片段」与种子数据集清单，仅用于筛选，不提供维护入口
 * @param props - 数据集列表、选中状态与选择回调
 */
export const SeedDatasetFilterPanel = ({
  datasets,
  selectedId,
  loading,
  onSelect,
}: SeedDatasetFilterPanelProps) => {
  const [keyword, setKeyword] = useState('')
  const [collapsed, setCollapsed] = useState(false)

  /** 按本地关键词过滤后的种子数据集 */
  const filteredDatasets = useMemo(() => {
    const trimmed = keyword.trim().toLowerCase()
    if (!trimmed) return datasets
    return datasets.filter(
      (dataset) =>
        dataset.name.toLowerCase().includes(trimmed) ||
        (dataset.description ?? '').toLowerCase().includes(trimmed),
    )
  }, [datasets, keyword])

  const allSelected = selectedId === null

  return (
    <aside
      aria-label="数据集筛选"
      className="flex max-h-[60vh] min-h-0 flex-col overflow-hidden rounded-xl border border-line bg-card shadow-card lg:sticky lg:top-[calc(var(--spacing-header)+1rem)] lg:max-h-[calc(100vh-var(--spacing-header)-2rem)]"
    >
      <div className="flex items-center gap-2.5 border-b border-line px-4 py-3.5">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-sunken text-fg-2">
          <Database size={15} strokeWidth={1.75} />
        </span>
        <h2 className="text-[13px] font-semibold text-fg">数据集</h2>
        <span className="rounded bg-sunken px-1.5 py-0.5 text-xs text-fg-3 tabular-nums">
          {loading ? '…' : datasets.length}
        </span>
        <Tooltip title="数据集分类体系在「数据分类管理」中统一维护，此处仅用于按数据集筛选种子列表。">
          <span
            aria-label="数据集筛选说明"
            tabIndex={0}
            className="ms-auto inline-flex cursor-help items-center text-fg-3 transition-colors hover:text-fg-2"
          >
            <CircleHelp size={14} strokeWidth={1.75} />
          </span>
        </Tooltip>
      </div>

      <div className="border-b border-line p-3 pb-2.5">
        <Input
          allowClear
          size="small"
          placeholder="搜索数据集"
          prefix={<Search size={14} strokeWidth={2} className="text-fg-3" />}
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
        />
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
        <button
          type="button"
          aria-pressed={allSelected}
          onClick={() => onSelect(null)}
          className={`relative flex w-full items-center gap-2.5 overflow-hidden rounded-lg border px-3 py-2.5 text-left transition-colors duration-200 ${
            allSelected ? 'border-primary/40 bg-primary-soft' : 'border-transparent hover:bg-sunken'
          }`}
        >
          <span
            aria-hidden
            className={`absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-primary transition-opacity ${
              allSelected ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <span
            className={`flex size-6 shrink-0 items-center justify-center rounded-md ${
              allSelected ? 'bg-primary/15 text-primary' : 'bg-sunken text-fg-2'
            }`}
          >
            <Layers size={14} strokeWidth={1.75} />
          </span>
          <div className="min-w-0 flex-1">
            <div
              className={`truncate text-[13px] font-medium ${
                allSelected ? 'text-primary' : 'text-fg'
              }`}
            >
              全部片段
            </div>
            <div className="text-xs text-fg-3">不限数据集</div>
          </div>
        </button>

        <section>
          <button
            type="button"
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((prev) => !prev)}
            className="mb-2 flex w-full items-center gap-1.5 rounded-md px-1 py-1 text-left transition-colors hover:bg-sunken"
          >
            <ChevronDown
              size={14}
              strokeWidth={2}
              className={`shrink-0 text-fg-3 transition-transform duration-300 ${
                collapsed ? '-rotate-90' : ''
              }`}
            />
            <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
              <Sprout size={14} strokeWidth={2} />
            </span>
            <span className="text-[13px] font-semibold text-fg">种子数据集</span>
            <span className="rounded bg-sunken px-1.5 py-0.5 text-xs text-fg-3 tabular-nums">
              {loading ? '…' : filteredDatasets.length}
            </span>
          </button>

          <div
            className={`grid transition-[grid-template-rows] duration-300 ease-out ${
              collapsed ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]'
            }`}
          >
            <div className="min-h-0 overflow-hidden">
              {loading ? (
                <div className="space-y-3 px-1 py-2">
                  <Skeleton active paragraph={{ rows: 2 }} title={false} />
                  <Skeleton active paragraph={{ rows: 2 }} title={false} />
                </div>
              ) : filteredDatasets.length === 0 ? (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={keyword ? '没有匹配的数据集' : '暂无种子数据集'}
                />
              ) : (
                <div className="space-y-1">
                  {filteredDatasets.map((dataset) => {
                    const selected = dataset.id === selectedId
                    return (
                      <button
                        key={dataset.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => onSelect(dataset.id)}
                        className={`relative w-full overflow-hidden rounded-lg border px-3 py-2.5 text-left transition-colors duration-200 ${
                          selected
                            ? 'border-primary/40 bg-primary-soft'
                            : 'border-transparent hover:bg-sunken'
                        }`}
                      >
                        <span
                          aria-hidden
                          className={`absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-primary transition-opacity ${
                            selected ? 'opacity-100' : 'opacity-0'
                          }`}
                        />
                        <div className="flex items-center gap-2">
                          <span
                            className={`min-w-0 flex-1 truncate text-[13px] font-medium ${
                              selected ? 'text-primary' : 'text-fg'
                            }`}
                          >
                            {dataset.name}
                          </span>
                          {dataset.state === 'disabled' && (
                            <EnumTag enumDef={EnabledState} value={dataset.state} />
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-xs text-fg-3 tabular-nums">
                          <span>片段 {formatNumber(dataset.member_count)}</span>
                          <span className="text-line-strong">·</span>
                          <span>{formatBytes(dataset.size_bytes)}</span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </aside>
  )
}
