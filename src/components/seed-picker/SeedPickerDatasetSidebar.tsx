import { Empty, Input, Skeleton } from 'antd'
import { Database, Layers, Search, Sprout } from 'lucide-react'
import type { Dataset } from '@/api/datasets'
import { formatBytes, formatNumber } from '@/lib/format'

interface SeedPickerDatasetSidebarProps {
  /** 过滤后的种子数据集列表 */
  datasets: Dataset[]
  /** 是否正在加载数据集 */
  loading: boolean
  /** 当前选中的数据集 ID；null 表示全部片段 */
  selectedDatasetId: number | null
  /** 数据集搜索关键词 */
  keyword: string
  /** 搜索关键词变更回调 */
  onKeywordChange: (keyword: string) => void
  /** 选择数据集回调 */
  onSelect: (datasetId: number | null) => void
}

/**
 * 种子选择弹窗左侧：按种子数据集筛选面板
 * @param props - 数据集列表、选中状态、搜索词与回调
 */
export const SeedPickerDatasetSidebar = ({
  datasets,
  loading,
  selectedDatasetId,
  keyword,
  onKeywordChange,
  onSelect,
}: SeedPickerDatasetSidebarProps) => (
  <aside
    aria-label="种子数据集筛选"
    className="flex max-h-[520px] flex-col overflow-hidden rounded-lg border border-line bg-sunken/40"
  >
    <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
      <Database size={15} strokeWidth={1.75} className="text-fg-2" aria-hidden />
      <span className="text-[13px] font-medium text-fg">种子数据集</span>
      <span className="ms-auto rounded bg-card px-1.5 py-0.5 text-xs text-fg-3 tabular-nums">
        {loading ? '…' : datasets.length}
      </span>
    </div>

    <div className="border-b border-line p-2.5">
      <Input
        allowClear
        size="small"
        placeholder="搜索数据集"
        prefix={<Search size={13} strokeWidth={2} className="text-fg-3" />}
        value={keyword}
        onChange={(event) => onKeywordChange(event.target.value)}
      />
    </div>

    <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
      <button
        type="button"
        aria-pressed={selectedDatasetId === null}
        onClick={() => onSelect(null)}
        className={`flex w-full items-center gap-2 rounded-md border px-2.5 py-2 text-left text-xs transition-colors ${
          selectedDatasetId === null
            ? 'border-primary/40 bg-primary-soft font-medium text-primary'
            : 'border-transparent text-fg hover:bg-card'
        }`}
      >
        <Layers size={14} strokeWidth={1.75} className="shrink-0" aria-hidden />
        <span className="truncate">全部种子片段</span>
      </button>

      {loading ? (
        <div className="space-y-2 px-1 py-2">
          <Skeleton active paragraph={{ rows: 2 }} title={false} />
        </div>
      ) : datasets.length === 0 ? (
        <div className="py-6">
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={keyword ? '无匹配数据集' : '暂无种子数据集'}
          />
        </div>
      ) : (
        datasets.map((dataset) => {
          const active = dataset.id === selectedDatasetId
          return (
            <button
              key={dataset.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(dataset.id)}
              className={`flex w-full flex-col gap-0.5 rounded-md border px-2.5 py-2 text-left transition-colors ${
                active
                  ? 'border-primary/40 bg-primary-soft text-primary'
                  : 'border-transparent text-fg hover:bg-card'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <Sprout size={13} strokeWidth={1.75} className="shrink-0" aria-hidden />
                <span className="truncate text-xs font-medium">{dataset.name}</span>
              </div>
              <div className="flex items-center gap-1.5 ps-5 text-[11px] text-fg-3 tabular-nums">
                <span>片段 {formatNumber(dataset.member_count)}</span>
                <span>·</span>
                <span>{formatBytes(dataset.size_bytes)}</span>
              </div>
            </button>
          )
        })
      )}
    </div>
  </aside>
)
