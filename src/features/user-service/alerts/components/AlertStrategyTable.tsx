import type { TableProps } from 'antd'
import { Button, Table, Tag } from 'antd'
import type { AlertStrategySummary } from '@/api/alerts'
import { EnumTag } from '@/components/EnumTag'
import { AlertScope, AlertStrategyStatus } from '@/constants/enums'
import { TONE_TAG_COLOR } from '@/constants/tone'
import { EMPTY_TEXT, formatDateTime, formatNumber } from '@/lib/format'

interface AlertStrategyTableProps {
  data: AlertStrategySummary[]
  loading: boolean
  /** 项目 ID → 项目名称映射，用于展示项目级运行时策略的归属项目 */
  projectNameMap: ReadonlyMap<number, string>
  /** 编辑告警策略 */
  onEdit: (strategy: AlertStrategySummary) => void
  /** 切换启用 / 停用 */
  onToggleEnabled: (strategy: AlertStrategySummary) => void
  /** 删除告警策略 */
  onDelete: (strategy: AlertStrategySummary) => void
}

/**
 * 渲染策略的通知渠道摘要
 * @param strategy - 策略列表项
 */
const renderChannels = (strategy: AlertStrategySummary) => {
  const { inapp, email } = strategy.channel_settings
  const tags: string[] = []
  if (inapp?.enabled) {
    tags.push('站内信')
  }
  if (email?.enabled) {
    const windowCount = email.windows.length
    tags.push(windowCount > 0 ? `邮件（${windowCount} 个时段）` : '邮件')
  }
  if (tags.length === 0) {
    return <span className="text-fg-3">{EMPTY_TEXT}</span>
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {tags.map((text) => (
        <Tag key={text} variant="filled" className="me-0">
          {text}
        </Tag>
      ))}
    </div>
  )
}

/**
 * 渲染策略形态与所属项目说明
 * @param strategy - 策略列表项
 * @param projectNameMap - 项目名称字典
 */
const renderStrategyKind = (
  strategy: AlertStrategySummary,
  projectNameMap: ReadonlyMap<number, string>,
) => {
  if (strategy.is_template) {
    return (
      <Tag variant="filled" color={TONE_TAG_COLOR.warning} className="me-0">
        项目模板
      </Tag>
    )
  }
  if (strategy.project_id !== null) {
    const projectName = projectNameMap.get(strategy.project_id) ?? `项目 #${strategy.project_id}`
    return <span className="truncate text-fg-2">{projectName}</span>
  }
  return <span className="text-fg-3">平台运行策略</span>
}

/**
 * 告警策略列表表格（数据对应 GET /api/v1/alerts/strategies）
 * @param props - 策略数组、加载态与行操作回调
 */
export const AlertStrategyTable = ({
  data,
  loading,
  projectNameMap,
  onEdit,
  onToggleEnabled,
  onDelete,
}: AlertStrategyTableProps) => {
  const columns: TableProps<AlertStrategySummary>['columns'] = [
    {
      title: '策略名称',
      dataIndex: 'name',
      render: (_, strategy) => (
        <div className="flex flex-col">
          <div className="flex items-center gap-2">
            <span className="font-medium text-fg">{strategy.name}</span>
            <span className="rounded bg-sunken px-1.5 py-0.5 font-mono text-[11px] text-fg-3">
              v{strategy.version}
            </span>
          </div>
          {strategy.description && (
            <span
              className="mt-0.5 max-w-72 truncate text-xs text-fg-3"
              title={strategy.description}
            >
              {strategy.description}
            </span>
          )}
        </div>
      ),
    },
    {
      title: '生效范围',
      dataIndex: 'scope',
      width: 110,
      render: (scope: AlertStrategySummary['scope']) => (
        <EnumTag enumDef={AlertScope} value={scope} />
      ),
    },
    {
      title: '策略形态 / 归属',
      key: 'kind',
      width: 160,
      render: (_, strategy) => renderStrategyKind(strategy, projectNameMap),
    },
    {
      title: '通知渠道',
      key: 'channels',
      width: 190,
      render: (_, strategy) => renderChannels(strategy),
    },
    {
      title: '接收人',
      dataIndex: 'receiver_ids',
      width: 100,
      align: 'end',
      render: (receiverIds: number[]) => (
        <span className="tabular-nums">
          {receiverIds.length > 0 ? `${formatNumber(receiverIds.length)} 人` : EMPTY_TEXT}
        </span>
      ),
    },
    {
      title: '状态',
      dataIndex: 'enabled',
      width: 96,
      render: (enabled: boolean) => (
        <EnumTag enumDef={AlertStrategyStatus} value={enabled ? 'enabled' : 'disabled'} />
      ),
    },
    {
      title: '更新时间',
      dataIndex: 'updated_at',
      width: 156,
      render: (value: string) => (
        <span className="text-fg-2 tabular-nums">{formatDateTime(value)}</span>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 176,
      fixed: 'end',
      render: (_, strategy) => (
        <div className="-ms-2 flex">
          <Button type="link" size="small" htmlType="button" onClick={() => onEdit(strategy)}>
            编辑
          </Button>
          <Button
            type="link"
            size="small"
            htmlType="button"
            danger={strategy.enabled}
            onClick={() => onToggleEnabled(strategy)}
          >
            {strategy.enabled ? '停用' : '启用'}
          </Button>
          <Button
            type="link"
            size="small"
            htmlType="button"
            danger
            onClick={() => onDelete(strategy)}
          >
            删除
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div
      role="region"
      aria-label="告警策略列表"
      className="overflow-hidden rounded-xl border border-line bg-card shadow-card"
    >
      <Table<AlertStrategySummary>
        rowKey="strategy_id"
        columns={columns}
        dataSource={data}
        loading={loading}
        pagination={{
          defaultPageSize: 10,
          showSizeChanger: true,
          showTotal: (count) => `共 ${count} 条策略`,
          className: 'px-4',
        }}
        scroll={{ x: 1080 }}
      />
    </div>
  )
}
