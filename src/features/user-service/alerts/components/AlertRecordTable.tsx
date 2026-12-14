import type { TablePaginationConfig, TableProps } from 'antd'
import { Button, Empty, Table } from 'antd'
import type { AlertRecordListItem } from '@/api/alerts'
import { isAlertRecordHandleable } from '@/api/alerts'
import { EnumTag } from '@/components/EnumTag'
import { AlertHandling, AlertLevel, AlertRecordStatus } from '@/constants/enums'
import { EMPTY_TEXT, formatDateTime } from '@/lib/format'

interface AlertRecordTableProps {
  /** 告警触发记录列表 */
  data: AlertRecordListItem[]
  /** 加载中状态 */
  loading: boolean
  /** 分页配置 */
  pagination: TablePaginationConfig
  /** 告警类型编码 → 中文名称映射 */
  typeNameMap: ReadonlyMap<string, string>
  /** 查看详情（含投递明细） */
  onDetail: (record: AlertRecordListItem) => void
  /** 处置告警记录 */
  onHandle: (record: AlertRecordListItem) => void
}

/**
 * 组装关联对象辅助标识（如 `task · 42`）
 * @param objectType - 对象类型
 * @param objectId - 对象 ID
 */
const formatObjectMeta = (objectType: string | null, objectId: number | null): string | null => {
  const parts: string[] = []
  if (objectType) parts.push(objectType)
  if (objectId !== null) parts.push(String(objectId))
  return parts.length > 0 ? parts.join(' · ') : null
}

/**
 * 告警触发记录列表表格（接口：GET /api/v1/alerts/records）
 * @param props - 列表数据、加载态、分页与行操作回调
 */
export const AlertRecordTable = ({
  data,
  loading,
  pagination,
  typeNameMap,
  onDetail,
  onHandle,
}: AlertRecordTableProps) => {
  const columns: TableProps<AlertRecordListItem>['columns'] = [
    {
      title: '告警标题',
      dataIndex: 'title',
      width: 280,
      render: (_, record) => (
        <div className="flex min-w-0 flex-col">
          <button
            type="button"
            className="max-w-72 cursor-pointer truncate text-start font-medium text-fg transition-colors hover:text-primary"
            title={record.title}
            onClick={() => onDetail(record)}
          >
            {record.title}
          </button>
          <span className="mt-0.5 flex items-center gap-1.5 text-xs text-fg-3">
            <span className="font-mono tabular-nums">{record.record_id}</span>
            <span aria-hidden>·</span>
            <span className="truncate">{record.category_label}</span>
          </span>
        </div>
      ),
    },
    {
      title: '级别',
      dataIndex: 'level',
      width: 84,
      render: (level: AlertRecordListItem['level']) => (
        <EnumTag enumDef={AlertLevel} value={level} />
      ),
    },
    {
      title: '策略 / 告警类型',
      dataIndex: 'strategy_name',
      width: 210,
      render: (_, record) => {
        const typeLabel = typeNameMap.get(record.type_code)
        return (
          <div className="flex min-w-0 flex-col">
            <span className="max-w-48 truncate text-fg" title={record.strategy_name}>
              {record.strategy_name || EMPTY_TEXT}
            </span>
            <span
              className="mt-0.5 max-w-48 truncate text-xs text-fg-3"
              title={typeLabel ? `${typeLabel}（${record.type_code}）` : record.type_code}
            >
              {typeLabel ?? <span className="font-mono">{record.type_code}</span>}
            </span>
          </div>
        )
      },
    },
    {
      title: '关联对象',
      key: 'object',
      width: 180,
      render: (_, record) => {
        const meta = formatObjectMeta(record.object_type, record.object_id)
        if (!record.object_name && !meta) {
          return <span className="text-fg-3">{EMPTY_TEXT}</span>
        }
        return (
          <div className="flex min-w-0 flex-col">
            {record.object_name ? (
              <>
                <span className="max-w-40 truncate text-fg-2" title={record.object_name}>
                  {record.object_name}
                </span>
                {meta && (
                  <span className="mt-0.5 truncate font-mono text-xs text-fg-3" title={meta}>
                    {meta}
                  </span>
                )}
              </>
            ) : (
              <span className="truncate font-mono text-xs text-fg-2" title={meta ?? undefined}>
                {meta}
              </span>
            )}
          </div>
        )
      },
    },
    {
      title: '触发状态',
      dataIndex: 'status',
      width: 96,
      render: (status: AlertRecordListItem['status']) => (
        <EnumTag enumDef={AlertRecordStatus} value={status} />
      ),
    },
    {
      title: '处置状态',
      dataIndex: 'handling',
      width: 100,
      render: (handling: AlertRecordListItem['handling']) => (
        <EnumTag enumDef={AlertHandling} value={handling} />
      ),
    },
    {
      title: '处置人',
      dataIndex: 'handler_name',
      width: 108,
      ellipsis: true,
      render: (name: string) =>
        name ? (
          <span className="text-fg-2">{name}</span>
        ) : (
          <span className="text-fg-3">{EMPTY_TEXT}</span>
        ),
    },
    {
      title: '触发时间',
      dataIndex: 'triggered_at',
      width: 168,
      render: (value: string) => (
        <span className="text-fg-2 tabular-nums">
          {formatDateTime(value, 'YYYY-MM-DD HH:mm:ss')}
        </span>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 120,
      fixed: 'end',
      render: (_, record) => (
        <div className="-ms-2 flex">
          <Button type="link" size="small" htmlType="button" onClick={() => onDetail(record)}>
            详情
          </Button>
          {isAlertRecordHandleable(record.handling) && (
            <Button type="link" size="small" htmlType="button" onClick={() => onHandle(record)}>
              处置
            </Button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div
      tabIndex={0}
      role="region"
      aria-label="告警触发记录列表"
      className="overflow-hidden rounded-xl border border-line bg-card shadow-card"
    >
      <Table<AlertRecordListItem>
        rowKey="record_id"
        columns={columns}
        dataSource={data}
        loading={loading}
        pagination={{ ...pagination, className: 'px-4' }}
        scroll={{ x: 1340 }}
        locale={{
          emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无告警触发记录" />,
        }}
      />
    </div>
  )
}
