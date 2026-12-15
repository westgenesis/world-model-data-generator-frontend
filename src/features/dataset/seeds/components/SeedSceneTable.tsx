import { Link } from '@tanstack/react-router'
import type { TablePaginationConfig, TableProps } from 'antd'
import { Button, Table, Tag, Tooltip } from 'antd'
import { Images, Tag as TagIcon, X } from 'lucide-react'
import type { ReactNode } from 'react'
import type { SeedScene } from '@/api/seeds'
import { EnumTag } from '@/components/EnumTag'
import { SectionCard } from '@/components/SectionCard'
import { SeedStatus } from '@/constants/enums'
import { EMPTY_TEXT, formatDateTime, formatNumber } from '@/lib/format'
import {
  extractSeedTagLabels,
  formatModalityBadges,
  formatSeedDurationAndFrames,
  getSeedDisplayName,
} from '../seed-helpers'

/** 单元格内最多直接展示的标签数 */
const MAX_VISIBLE_TAGS = 3
/** 单元格内最多直接展示的模态数 */
const MAX_VISIBLE_MODALITIES = 3

interface SeedSceneTableProps {
  /** scene 种子列表 */
  data: SeedScene[]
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
  onTagSingle: (seed: SeedScene) => void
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
 * 渲染模态构成徽标：最多展示 3 项，其余折叠提示
 * @param modality - 后端传感器构成对象
 */
const renderModality = (modality: Record<string, unknown> | null): ReactNode => {
  const badges = formatModalityBadges(modality)
  if (badges.length === 0) return <span className="text-fg-3">{EMPTY_TEXT}</span>

  const visible = badges.slice(0, MAX_VISIBLE_MODALITIES)
  const rest = badges.length - visible.length
  return (
    <div className="flex flex-wrap gap-1">
      {visible.map((item) => (
        <Tag key={item} className="me-0 text-xs">
          {item}
        </Tag>
      ))}
      {rest > 0 && (
        <Tooltip title={badges.join(' · ')}>
          <Tag className="me-0 cursor-default text-xs">+{rest}</Tag>
        </Tooltip>
      )}
    </div>
  )
}

/**
 * scene 种子数据表格（列对应后端 SeedSceneRead 与 M4 scene tab）
 * @param props - 数据、分页、勾选状态与交互回调
 */
export const SeedSceneTable = ({
  data,
  loading,
  pagination,
  datasetName,
  onClearDataset,
  selectedRowKeys,
  onSelectChange,
  onTagSingle,
}: SeedSceneTableProps) => {
  const columns: TableProps<SeedScene>['columns'] = [
    {
      title: '片段名称 / ID',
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
      title: '所属项目',
      dataIndex: 'project_name',
      width: 150,
      ellipsis: true,
      render: (projectName: string | null) =>
        projectName ? (
          <Tooltip title={projectName}>
            <span className="text-fg-2">{projectName}</span>
          </Tooltip>
        ) : (
          <span className="text-fg-3">{EMPTY_TEXT}</span>
        ),
    },
    {
      title: '模态',
      dataIndex: 'modality',
      width: 190,
      render: (modality: Record<string, unknown> | null) => renderModality(modality),
    },
    {
      title: '时长 / 帧数',
      key: 'duration_frames',
      width: 156,
      render: (_, seed) => (
        <span className="whitespace-nowrap text-fg-2 tabular-nums">
          {formatSeedDurationAndFrames(seed.duration_sec, seed.frames)}
        </span>
      ),
    },
    {
      title: '处理状态',
      dataIndex: 'status',
      width: 104,
      render: (status: SeedScene['status']) => <EnumTag enumDef={SeedStatus} value={status} />,
    },
    {
      title: '标签',
      dataIndex: 'tags',
      width: 210,
      render: (tags: unknown[] | null) => renderTags(tags),
    },
    {
      title: '切片',
      dataIndex: 'slice_count',
      width: 96,
      align: 'end',
      render: (count: number) =>
        count > 0 ? (
          <Tag color="processing" className="me-0 tabular-nums">
            {formatNumber(count)} 段
          </Tag>
        ) : (
          <span className="text-fg-3">未切片</span>
        ),
    },
    {
      title: '被引用',
      dataIndex: 'reference_count',
      width: 88,
      align: 'end',
      render: (count: number) => (
        <span className="whitespace-nowrap text-fg-2 tabular-nums">{formatNumber(count)} 次</span>
      ),
    },
    {
      title: '更新时间',
      dataIndex: 'updated_at',
      width: 148,
      render: (value: string) => (
        <span className="whitespace-nowrap text-fg-2 tabular-nums">{formatDateTime(value)}</span>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      fixed: 'right',
      width: 184,
      render: (_, seed) => (
        <div className="flex items-center gap-1">
          <Link to="/dataset/seed/$seedId" params={{ seedId: String(seed.id) }}>
            <Button type="link" size="small" className="px-1.5">
              详情
            </Button>
          </Link>
          <Link to="/dataset/seed/$seedId/frames" params={{ seedId: String(seed.id) }}>
            <Button
              type="link"
              size="small"
              className="px-1.5"
              icon={<Images size={13} strokeWidth={1.75} aria-hidden />}
            >
              相机帧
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
    <SectionCard
      title={datasetName ? `${datasetName} · scene 数据` : 'scene 数据'}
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
        aria-label="scene 种子数据列表"
        tabIndex={0}
        className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        <Table<SeedScene>
          rowKey="id"
          sticky={{ offsetHeader: 56 }}
          columns={columns}
          dataSource={data}
          loading={loading}
          pagination={pagination}
          scroll={{ x: 1520 }}
          rowSelection={{
            selectedRowKeys,
            preserveSelectedRowKeys: true,
            onChange: (keys) => onSelectChange(keys.map((key) => Number(key))),
          }}
        />
      </div>
    </SectionCard>
  )
}
