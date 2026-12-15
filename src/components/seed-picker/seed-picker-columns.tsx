import type { TableProps } from 'antd'
import { Tag, Tooltip } from 'antd'
import type { SeedControl, SeedListItem, SeedScene } from '@/api/seeds'
import { EnumTag } from '@/components/EnumTag'
import { SeedStatus as SeedStatusEnum } from '@/constants/enums'
import { EMPTY_TEXT, formatNumber } from '@/lib/format'
import {
  extractSeedTagLabels,
  formatModalityBadges,
  formatSeedDurationAndFrames,
  getSeedDisplayName,
} from './seed-display'

/** 单元格内最多直接展示的标签数 */
const MAX_VISIBLE_TAGS = 2
/** 单元格内最多直接展示的模态数 */
const MAX_VISIBLE_MODALITIES = 2

/**
 * 渲染种子选择器表格中的标签列
 * @param tags - 种子标签数组
 */
const renderTagCell = (tags: unknown[] | null) => {
  const labels = extractSeedTagLabels(tags)
  if (labels.length === 0) return <span className="text-fg-3">{EMPTY_TEXT}</span>
  const visible = labels.slice(0, MAX_VISIBLE_TAGS)
  const rest = labels.length - visible.length
  return (
    <div className="flex flex-wrap gap-1">
      {visible.map((label, index) => (
        <Tag key={`${label}-${index}`} className="me-0 max-w-28 truncate text-xs">
          {label}
        </Tag>
      ))}
      {rest > 0 && (
        <Tooltip title={labels.join('、')}>
          <Tag className="me-0 text-xs">+{rest}</Tag>
        </Tooltip>
      )}
    </div>
  )
}

/** 种子选择弹窗 scene Tab 列定义 */
export const SEED_PICKER_SCENE_COLUMNS: TableProps<SeedListItem>['columns'] = [
  {
    title: '片段名称 / ID',
    dataIndex: 'name',
    width: 210,
    render: (_, seed) => {
      const displayName = getSeedDisplayName(seed)
      return (
        <div className="flex min-w-0 flex-col">
          <Tooltip title={displayName}>
            <span className={`truncate font-medium ${seed.name?.trim() ? 'text-fg' : 'text-fg-3'}`}>
              {displayName}
            </span>
          </Tooltip>
          <span className="font-mono text-xs text-fg-3 tabular-nums">{seed.id}</span>
        </div>
      )
    },
  },
  {
    title: '所属项目',
    key: 'project_name',
    width: 132,
    ellipsis: true,
    render: (_, seed) => {
      const row = seed as SeedScene
      return row.project_name ? (
        <span className="text-fg-2">{row.project_name}</span>
      ) : (
        <span className="text-fg-3">{EMPTY_TEXT}</span>
      )
    },
  },
  {
    title: '模态',
    key: 'modality',
    width: 156,
    render: (_, seed) => {
      const badges = formatModalityBadges((seed as SeedScene).modality)
      if (badges.length === 0) return <span className="text-fg-3">{EMPTY_TEXT}</span>
      const visible = badges.slice(0, MAX_VISIBLE_MODALITIES)
      const rest = badges.length - visible.length
      return (
        <div className="flex flex-wrap gap-1">
          {visible.map((badge) => (
            <Tag key={badge} className="me-0 text-xs">
              {badge}
            </Tag>
          ))}
          {rest > 0 && (
            <Tooltip title={badges.join(' · ')}>
              <Tag className="me-0 text-xs">+{rest}</Tag>
            </Tooltip>
          )}
        </div>
      )
    },
  },
  {
    title: '时长 / 帧数',
    key: 'duration_frames',
    width: 146,
    render: (_, seed) => {
      const row = seed as SeedScene
      return (
        <span className="whitespace-nowrap text-fg-2 tabular-nums">
          {formatSeedDurationAndFrames(row.duration_sec, row.frames)}
        </span>
      )
    },
  },
  {
    title: '状态',
    dataIndex: 'status',
    width: 92,
    render: (status: SeedListItem['status']) => <EnumTag enumDef={SeedStatusEnum} value={status} />,
  },
  {
    title: '标签',
    dataIndex: 'tags',
    width: 156,
    render: (tags: unknown[] | null) => renderTagCell(tags),
  },
]

/** 种子选择弹窗 control Tab 列定义 */
export const SEED_PICKER_CONTROL_COLUMNS: TableProps<SeedListItem>['columns'] = [
  {
    title: 'control 片段 / ID',
    dataIndex: 'name',
    width: 220,
    render: (_, seed) => {
      const displayName = getSeedDisplayName(seed)
      return (
        <div className="flex min-w-0 flex-col">
          <Tooltip title={displayName}>
            <span className={`truncate font-medium ${seed.name?.trim() ? 'text-fg' : 'text-fg-3'}`}>
              {displayName}
            </span>
          </Tooltip>
          <span className="font-mono text-xs text-fg-3 tabular-nums">{seed.id}</span>
        </div>
      )
    },
  },
  {
    title: '来源（原始 scene 片段）',
    key: 'source_seed_name',
    width: 210,
    ellipsis: true,
    render: (_, seed) => {
      const row = seed as SeedControl
      const label =
        row.source_seed_name?.trim() ||
        (row.source_seed_id !== null ? `种子 ${row.source_seed_id}` : null)
      return label ? (
        <Tooltip title={label}>
          <span className="text-fg-2">{label}</span>
        </Tooltip>
      ) : (
        <span className="text-fg-3">{EMPTY_TEXT}</span>
      )
    },
  },
  {
    title: '状态',
    dataIndex: 'status',
    width: 92,
    render: (status: SeedListItem['status']) => <EnumTag enumDef={SeedStatusEnum} value={status} />,
  },
  {
    title: '标签',
    dataIndex: 'tags',
    width: 180,
    render: (tags: unknown[] | null) => renderTagCell(tags),
  },
  {
    title: '被引用',
    key: 'reference_count',
    width: 84,
    align: 'end',
    render: (_, seed) => (
      <span className="whitespace-nowrap text-fg-2 tabular-nums">
        {formatNumber((seed as SeedControl).reference_count)} 次
      </span>
    ),
  },
]
