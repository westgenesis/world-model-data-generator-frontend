import type { TablePaginationConfig, TableProps } from 'antd'
import { Button, Table } from 'antd'
import { Check } from 'lucide-react'
import type { MessageListItem } from '@/api/messages'
import { EnumTag } from '@/components/EnumTag'
import { AlertLevel, MessageCategory, MessageSource, MessageStatus } from '@/constants/enums'
import { formatDateTime } from '@/lib/format'
import { formatMessageObject } from '../message-utils'

interface MessageTableProps {
  /** 当前页消息数据 */
  data: MessageListItem[]
  /** 表格加载状态 */
  loading: boolean
  /** 分页配置 */
  pagination: TablePaginationConfig
  /** 当前勾选的未读消息 ID 列表 */
  selectedIds: number[]
  /** 更新勾选列表 */
  onSelectedIdsChange: (ids: number[]) => void
  /** 查看消息详情 */
  onView: (item: MessageListItem) => void
  /** 单条标记已读 */
  onMarkRead: (item: MessageListItem) => void
  /** 批量标记已读 */
  onBatchMarkRead: (ids: number[]) => void
  /** 正在单条标已读的消息 ID */
  markingId: number | null
  /** 是否正在批量标记已读 */
  batchMarking: boolean
}

/**
 * 消息中心列表表格：支持按行查看详情、单条与批量标记已读
 * @param props - 列表数据、勾选状态与操作回调
 */
export const MessageTable = ({
  data,
  loading,
  pagination,
  selectedIds,
  onSelectedIdsChange,
  onView,
  onMarkRead,
  onBatchMarkRead,
  markingId,
  batchMarking,
}: MessageTableProps) => {
  const columns: TableProps<MessageListItem>['columns'] = [
    {
      title: '级别',
      dataIndex: 'level',
      width: 90,
      render: (value: MessageListItem['level']) => <EnumTag enumDef={AlertLevel} value={value} />,
    },
    {
      title: '分类',
      dataIndex: 'category',
      width: 112,
      render: (value: MessageListItem['category']) => (
        <EnumTag enumDef={MessageCategory} value={value} />
      ),
    },
    {
      title: '消息标题',
      dataIndex: 'title',
      width: 300,
      render: (_, record) => (
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden
            className={`size-1.5 shrink-0 rounded-full ${
              record.is_read ? 'bg-transparent' : 'bg-primary'
            }`}
          />
          <button
            type="button"
            onClick={() => onView(record)}
            className={`min-w-0 cursor-pointer truncate rounded-sm text-left text-[13px] transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              record.is_read ? 'font-normal text-fg-2' : 'font-medium text-fg'
            }`}
          >
            {record.title}
          </button>
        </div>
      ),
    },
    {
      title: '来源',
      dataIndex: 'source',
      width: 108,
      render: (value: MessageListItem['source']) => (
        <EnumTag enumDef={MessageSource} value={value} />
      ),
    },
    {
      title: '关联对象',
      key: 'object',
      width: 210,
      ellipsis: { showTitle: true },
      render: (_, record) => {
        const text = formatMessageObject(record)
        return <span className="text-[13px] text-fg-2">{text}</span>
      },
    },
    {
      title: '发送时间',
      dataIndex: 'created_at',
      width: 156,
      render: (value: string) => (
        <span className="text-fg-2 tabular-nums">{formatDateTime(value, 'YYYY-MM-DD HH:mm')}</span>
      ),
    },
    {
      title: '状态',
      dataIndex: 'is_read',
      width: 88,
      render: (isRead: boolean) => (
        <EnumTag enumDef={MessageStatus} value={isRead ? 'read' : 'unread'} />
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 136,
      fixed: 'end',
      render: (_, record) => (
        <div className="-ms-2 flex items-center gap-1">
          <Button
            type="link"
            size="small"
            aria-label={`查看 ${record.title}`}
            onClick={() => onView(record)}
          >
            查看
          </Button>
          {!record.is_read && (
            <Button
              type="link"
              size="small"
              aria-label={`标记已读 ${record.title}`}
              loading={markingId === record.message_id}
              onClick={() => onMarkRead(record)}
            >
              标记已读
            </Button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-card shadow-card">
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-primary-soft/50 px-4 py-2.5 text-[13px]">
          <span className="text-fg-2">
            已选择 <strong className="font-semibold text-fg">{selectedIds.length}</strong>{' '}
            条未读消息
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="primary"
              size="small"
              icon={<Check size={14} strokeWidth={1.75} aria-hidden />}
              loading={batchMarking}
              onClick={() => onBatchMarkRead(selectedIds)}
            >
              批量标记已读
            </Button>
            <Button size="small" onClick={() => onSelectedIdsChange([])}>
              取消选择
            </Button>
          </div>
        </div>
      )}

      <Table<MessageListItem>
        rowKey="message_id"
        columns={columns}
        dataSource={data}
        loading={loading}
        rowSelection={{
          selectedRowKeys: selectedIds,
          onChange: (keys) => onSelectedIdsChange(keys.map(Number)),
          getCheckboxProps: (record) => ({
            disabled: record.is_read,
            'aria-label': `选择消息 ${record.title}`,
          }),
        }}
        pagination={{ ...pagination, className: 'px-4' }}
        scroll={{ x: 1180 }}
      />
    </div>
  )
}
