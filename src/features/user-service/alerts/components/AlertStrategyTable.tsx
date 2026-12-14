import type { TableProps } from 'antd'
import { Button, Table, Tag } from 'antd'
import type { AlertStrategySummary } from '@/api/alerts'
import { EnumTag } from '@/components/EnumTag'
import { AlertScope, AlertStrategyStatus } from '@/constants/enums'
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
      title: '所属项目',
      dataIndex: 'project_name',
      width: 170,
      render: (_, strategy) => {
        if (strategy.scope !== 'project' && strategy.project_id === null) {
          return <span className="text-fg-3">{EMPTY_TEXT}</span>
        }
        const projectLabel =
          strategy.project_name ??
          (strategy.project_id !== null
            ? (projectNameMap.get(strategy.project_id) ?? String(strategy.project_id))
            : null)
        if (!projectLabel) {
          return <span className="text-fg-3">{EMPTY_TEXT}</span>
        }
        return (
          <span className="block max-w-44 truncate text-fg-2" title={projectLabel}>
            {projectLabel}
          </span>
        )
      },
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
        scroll={{ x: 1180 }}
      />
    </div>
  )
}
