import { Link } from '@tanstack/react-router'
import type { TablePaginationConfig, TableProps } from 'antd'
import { Alert, Button, Table, Tag, Tooltip } from 'antd'
import { ArrowUpRight, Tag as TagIcon, X } from 'lucide-react'
import type { ReactNode } from 'react'
import type { SeedControl } from '@/api/seeds'
import { EnumTag } from '@/components/EnumTag'
import { SectionCard } from '@/components/SectionCard'
import { SeedStatus } from '@/constants/enums'
import { EMPTY_TEXT, formatDateTime, formatNumber } from '@/lib/format'
import { extractSeedTagLabels, getSeedDisplayName } from '../seed-helpers'

/** 单元格内最多直接展示的标签数 */
const MAX_VISIBLE_TAGS = 3

interface SeedControlTableProps {
  /** control 种子列表 */
  data: SeedControl[]
  /** 是否正在加载 */
  loading: boolean
  /** 分页配置 */
  pagination: TablePaginationConfig
  /** 当前选中的数据集名称；为空时展示「全部片段」 */
  datasetName?: string
  /** 清除数据集筛选 */
  onClearDataset?: () => void
  /** 当前勾选的种子 ID 列表 */
  selectedRowKeys: number[]
  /** 勾选变更回调 */
  onSelectChange: (keys: number[]) => void
  /** 为单条种子打标签 */
  onTagSingle: (seed: SeedControl) => void
}

/**
 * 渲染标签列表：最多直接展示 3 个，超出部分折叠为 +N 并悬浮提示完整列表
 * @param tags - 种子标签数组
 */
const renderTags = (tags: unknown[] | null): ReactNode => {
  const labels = extractSeedTagLabels(tags)
  if (labels.length === 0) return <span className="text-fg-3">{EMPTY_TEXT}</span>

  const visible = labels.slice(0, MAX_VISIBLE_TAGS)
  const rest = labels.length - visible.length
  return (
    <div className="flex flex-wrap gap-1">
      {visible.map((label, index) => (
        <Tag
          key={`${label}-${index}`}
          color={label.startsWith('长尾-') ? 'warning' : undefined}
          className="me-0 max-w-32 truncate text-xs"
        >
          {label}
        </Tag>
      ))}
      {rest > 0 && (
        <Tooltip title={labels.join('、')}>
          <Tag className="me-0 cursor-default text-xs">+{rest}</Tag>
        </Tooltip>
      )}
    </div>
  )
}

/**
 * control 种子数据表格（列对应后端 SeedControlRead 与 M4 control tab）
 * @param props - 数据、分页、勾选状态与交互回调
 */
export const SeedControlTable = ({
  data,
  loading,
  pagination,
  datasetName,
  onClearDataset,
  selectedRowKeys,
  onSelectChange,
  onTagSingle,
}: SeedControlTableProps) => {
  const columns: TableProps<SeedControl>['columns'] = [
    {
      title: 'control 片段 / ID',
      dataIndex: 'name',
      fixed: 'left',
      width: 240,
      render: (_, seed) => {
        const displayName = getSeedDisplayName(seed.name)
        return (
          <div className="flex min-w-0 flex-col">
            <Tooltip title={displayName}>
              <Link
                to="/dataset/seed/$seedId"
                params={{ seedId: String(seed.id) }}
                className="truncate font-medium text-fg transition-colors hover:text-primary"
              >
                {displayName}
              </Link>
            </Tooltip>
            <span className="font-mono text-xs text-fg-3 tabular-nums">{seed.id}</span>
          </div>
        )
      },
    },
    {
      title: '来源（原始 scene 片段）',
      dataIndex: 'source_seed_name',
      width: 240,
      render: (_, seed) => {
        if (seed.source_seed_id !== null) {
          const sourceLabel = seed.source_seed_name?.trim() || `种子 ${seed.source_seed_id}`
          return (
            <div className="flex min-w-0 flex-col">
              <Tooltip title={`查看来源 scene 片段：${sourceLabel}`}>
                <Link
                  to="/dataset/seed/$seedId"
                  params={{ seedId: String(seed.source_seed_id) }}
                  className="inline-flex max-w-full items-center gap-1 truncate font-medium text-primary hover:underline"
                >
                  <span className="truncate">{sourceLabel}</span>
                  <ArrowUpRight size={13} strokeWidth={1.75} className="shrink-0" aria-hidden />
                </Link>
              </Tooltip>
              <span className="font-mono text-xs text-fg-3 tabular-nums">
                {seed.source_seed_id}
              </span>
            </div>
          )
        }
        return seed.source_seed_name ? (
          <span className="truncate text-fg-2">{seed.source_seed_name}</span>
        ) : (
          <span className="text-fg-3">{EMPTY_TEXT}</span>
        )
      },
    },
    {
      title: '处理状态',
      dataIndex: 'status',
      width: 104,
      render: (status: SeedControl['status']) => <EnumTag enumDef={SeedStatus} value={status} />,
    },
    {
      title: '标签',
      dataIndex: 'tags',
      width: 220,
      render: (tags: unknown[] | null) => renderTags(tags),
    },
    {
      title: '被引用',
      dataIndex: 'reference_count',
      width: 92,
      align: 'end',
      render: (count: number) => (
        <span className="whitespace-nowrap text-fg-2 tabular-nums">{formatNumber(count)} 次</span>
      ),
    },
    {
      title: '更新时间',
      dataIndex: 'updated_at',
      width: 152,
      render: (value: string) => (
        <span className="whitespace-nowrap text-fg-2 tabular-nums">{formatDateTime(value)}</span>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      fixed: 'right',
      width: 128,
      render: (_, seed) => (
        <div className="flex items-center gap-1">
          <Link to="/dataset/seed/$seedId" params={{ seedId: String(seed.id) }}>
            <Button type="link" size="small" className="px-1.5">
              详情
            </Button>
          </Link>
          <Button
            type="link"
            size="small"
            className="px-1.5"
            icon={<TagIcon size={13} strokeWidth={1.75} aria-hidden />}
            onClick={() => onTagSingle(seed)}
          >
            打标
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-3">
      <Alert
        type="info"
        showIcon
        title="control 数据由 scene 种子解析得到，用于场景增强泛化；「来源」记录对应的原始 scene 片段，标签、被引用与血缘独立维护。"
      />

      <SectionCard
        title={datasetName ? `${datasetName} · control 数据` : 'control 数据'}
        sub={`共 ${formatNumber(pagination.total ?? 0)} 条`}
        extra={
          datasetName &&
          onClearDataset && (
            <Button size="small" icon={<X size={14} strokeWidth={1.75} />} onClick={onClearDataset}>
              查看全部片段
            </Button>
          )
        }
      >
        <div
          role="region"
          aria-label="control 种子数据列表"
          tabIndex={0}
          className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <Table<SeedControl>
            rowKey="id"
            sticky={{ offsetHeader: 56 }}
            columns={columns}
            dataSource={data}
            loading={loading}
            pagination={pagination}
            scroll={{ x: 1180 }}
            rowSelection={{
              selectedRowKeys,
              preserveSelectedRowKeys: true,
              onChange: (keys) => onSelectChange(keys.map((key) => Number(key))),
            }}
          />
        </div>
      </SectionCard>
    </div>
  )
}
