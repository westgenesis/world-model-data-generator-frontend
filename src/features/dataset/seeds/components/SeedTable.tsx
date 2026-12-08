import type { TablePaginationConfig, TableProps } from 'antd'
import { Button, Table, Tag, Tooltip } from 'antd'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Seed } from '@/api/seeds'
import { EnumTag } from '@/components/EnumTag'
import { SectionCard } from '@/components/SectionCard'
import { SeedDataType, SeedStatus } from '@/constants/enums'
import { EMPTY_TEXT, formatBytes, formatDateTime, formatDuration, formatNumber } from '@/lib/format'

interface SeedTableProps {
  /** 种子数据列表 */
  data: Seed[]
  /** 是否正在加载 */
  loading: boolean
  /** 分页配置 */
  pagination: TablePaginationConfig
  /** 当前选中的数据集名称；为空时展示「全部片段」 */
  datasetName?: string
  /** 清除数据集筛选 */
  onClearDataset?: () => void
}

/** 单元格内最多直接展示的标签数 */
const MAX_VISIBLE_TAGS = 3

/**
 * 判断数据类型是否为已定义枚举值
 * @param value - 后端返回的 data_type
 */
const isKnownDataType = (value: string): value is SeedDataType =>
  (SeedDataType.values as readonly string[]).includes(value)

/**
 * 从标签项中提取可展示文案（兼容字符串及对象格式）
 * @param tag - 后端 tags 数组元素
 * @returns 可展示文案；无法解析时返回 null
 */
const extractTagLabel = (tag: unknown): string | null => {
  if (typeof tag === 'string') return tag.trim() || null
  if (typeof tag === 'number') return String(tag)
  if (tag && typeof tag === 'object') {
    const record = tag as Record<string, unknown>
    const value = record.value ?? record.label ?? record.name
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return null
}

/**
 * 格式化时长与帧数复合列（如 `02:47 · 1,670 帧`）
 * @param durationSec - 时长（秒）
 * @param frames - 帧数
 */
const formatDurationAndFrames = (durationSec: number | null, frames: number | null): string => {
  const parts: string[] = []
  if (durationSec !== null) parts.push(formatDuration(durationSec))
  if (frames !== null) parts.push(`${formatNumber(frames)} 帧`)
  return parts.length > 0 ? parts.join(' · ') : EMPTY_TEXT
}

/**
 * 渲染标签列表：最多直接展示 3 个，超出部分折叠为 +N 并悬浮提示完整列表
 * @param tags - 种子标签数组
 */
const renderTags = (tags: unknown[] | null): ReactNode => {
  const labels = (tags ?? []).map(extractTagLabel).filter((item): item is string => item !== null)
  if (labels.length === 0) return <span className="text-fg-3">{EMPTY_TEXT}</span>

  const visible = labels.slice(0, MAX_VISIBLE_TAGS)
  const rest = labels.length - visible.length
  return (
    <div className="flex flex-wrap gap-1">
      {visible.map((label, index) => (
        <Tag key={`${label}-${index}`} className="me-0 max-w-36 truncate text-xs">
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
 * 种子数据列表表格（列对应后端 SeedRead）
 * @param props - 数据、分页与当前数据集信息
 */
export const SeedTable = ({
  data,
  loading,
  pagination,
  datasetName,
  onClearDataset,
}: SeedTableProps) => {
  const columns: TableProps<Seed>['columns'] = [
    {
      title: '片段名称 / ID',
      dataIndex: 'name',
      fixed: 'left',
      width: 240,
      render: (_, seed) => {
        const displayName = seed.name?.trim() || '未命名片段'
        return (
          <div className="flex min-w-0 flex-col">
            <Tooltip title={displayName}>
              <span
                className={`truncate font-medium ${seed.name?.trim() ? 'text-fg' : 'text-fg-3'}`}
              >
                {displayName}
              </span>
            </Tooltip>
            <span className="font-mono text-xs text-fg-3 tabular-nums">#{seed.id}</span>
          </div>
        )
      },
    },
    {
      title: '数据类型',
      dataIndex: 'data_type',
      width: 130,
      render: (dataType: string) =>
        isKnownDataType(dataType) ? (
          <EnumTag enumDef={SeedDataType} value={dataType} />
        ) : (
          <Tag className="me-0">{dataType || EMPTY_TEXT}</Tag>
        ),
    },
    {
      title: '时长 / 帧数',
      key: 'duration_frames',
      width: 160,
      render: (_, seed) => (
        <span className="whitespace-nowrap text-fg-2 tabular-nums">
          {formatDurationAndFrames(seed.duration_sec, seed.frames)}
        </span>
      ),
    },
    {
      title: '数据体积',
      dataIndex: 'size_bytes',
      width: 110,
      align: 'end',
      render: (sizeBytes: number | null) => (
        <span className="whitespace-nowrap text-fg-2 tabular-nums">{formatBytes(sizeBytes)}</span>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 100,
      render: (status: Seed['status']) => <EnumTag enumDef={SeedStatus} value={status} />,
    },
    {
      title: '标签',
      dataIndex: 'tags',
      width: 220,
      render: (tags: unknown[] | null) => renderTags(tags),
    },
    {
      title: '更新时间',
      dataIndex: 'updated_at',
      width: 150,
      render: (value: string) => (
        <span className="whitespace-nowrap text-fg-2 tabular-nums">{formatDateTime(value)}</span>
      ),
    },
  ]

  return (
    <SectionCard
      title={datasetName ?? '全部片段'}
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
        aria-label="种子数据列表"
        tabIndex={0}
        className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        <Table<Seed>
          rowKey="id"
          sticky={{ offsetHeader: 56 }}
          columns={columns}
          dataSource={data}
          loading={loading}
          pagination={pagination}
          scroll={{ x: 1110 }}
        />
      </div>
    </SectionCard>
  )
}
