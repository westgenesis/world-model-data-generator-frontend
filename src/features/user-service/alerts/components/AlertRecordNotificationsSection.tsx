import type { TableProps } from 'antd'
import { Alert, Button, Empty, Table, Tag } from 'antd'
import { useMemo } from 'react'
import type { AlertNotificationItem } from '@/api/alerts'
import { EnumTag } from '@/components/EnumTag'
import { AlertDeliveryStatus } from '@/constants/enums'
import { EMPTY_TEXT, formatDateTime, formatNumber } from '@/lib/format'
import { getErrorMessage } from '@/lib/http'

interface AlertRecordNotificationsSectionProps {
  /** 投递明细列表 */
  notifications: AlertNotificationItem[]
  /** 加载中状态 */
  loading: boolean
  /** 请求是否出错 */
  isError: boolean
  /** 错误对象 */
  error: unknown
  /** 重试加载 */
  onRetry: () => void
}

/**
 * 统计通知投递明细各状态数量
 * @param list - 投递明细列表
 */
const summarizeDeliveries = (list: AlertNotificationItem[]) => {
  let sent = 0
  let failed = 0
  let pending = 0
  let skipped = 0
  for (const item of list) {
    if (item.status === 'sent') sent += 1
    else if (item.status === 'failed') failed += 1
    else if (item.status === 'pending') pending += 1
    else if (item.status === 'skipped') skipped += 1
  }
  return { total: list.length, sent, failed, pending, skipped }
}

/**
 * 告警记录详情中的投递明细区块（接口：GET /api/v1/alerts/records/{record_id}/notifications）
 * @param props - 投递明细列表、加载 / 错误态与重试回调
 */
export const AlertRecordNotificationsSection = ({
  notifications,
  loading,
  isError,
  error,
  onRetry,
}: AlertRecordNotificationsSectionProps) => {
  const deliveryStats = useMemo(() => summarizeDeliveries(notifications), [notifications])

  const columns: TableProps<AlertNotificationItem>['columns'] = [
    {
      title: '接收人',
      key: 'receiver',
      width: 210,
      render: (_, item) => {
        const contact = [item.receiver_email, item.receiver_phone].filter(Boolean).join(' · ')
        return (
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-medium text-fg">
              {item.receiver_name || EMPTY_TEXT}
              {item.receiver_account && (
                <span className="ms-1 font-mono text-xs font-normal text-fg-3">
                  ({item.receiver_account})
                </span>
              )}
            </span>
            {contact && (
              <span className="mt-0.5 truncate text-xs text-fg-3" title={contact}>
                {contact}
              </span>
            )}
          </div>
        )
      },
    },
    {
      title: '通知渠道',
      dataIndex: 'channel_label',
      width: 96,
      render: (_, item) => (
        <Tag variant="filled" className="me-0">
          {item.channel_label || item.channel}
        </Tag>
      ),
    },
    {
      title: '投递状态',
      dataIndex: 'status',
      width: 96,
      render: (status: AlertNotificationItem['status']) => (
        <EnumTag enumDef={AlertDeliveryStatus} value={status} />
      ),
    },
    {
      title: '尝试次数',
      dataIndex: 'attempts',
      width: 84,
      align: 'end',
      render: (attempts: number) => (
        <span className="text-fg-2 tabular-nums">{formatNumber(attempts)} 次</span>
      ),
    },
    {
      title: '计划 / 发送时间',
      key: 'times',
      width: 176,
      render: (_, item) => (
        <div className="flex flex-col text-xs text-fg-2 tabular-nums">
          <span>计划：{formatDateTime(item.scheduled_at, 'YYYY-MM-DD HH:mm:ss')}</span>
          <span className="mt-0.5 text-fg-3">
            发送：{formatDateTime(item.sent_at, 'YYYY-MM-DD HH:mm:ss')}
          </span>
        </div>
      ),
    },
    {
      title: '回执 / 异常原因',
      key: 'result',
      width: 200,
      render: (_, item) => {
        if (item.last_error) {
          return (
            <span className="line-clamp-2 text-xs break-all text-danger" title={item.last_error}>
              {item.last_error}
            </span>
          )
        }
        if (item.message_id !== null) {
          return <span className="font-mono text-xs text-fg-2">站内信 {item.message_id}</span>
        }
        return <span className="text-fg-3">{EMPTY_TEXT}</span>
      },
    },
  ]

  return (
    <section className="overflow-hidden rounded-xl border border-line bg-card">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <h3 className="text-[14px] font-semibold text-fg">投递明细</h3>
        <div className="flex flex-wrap items-center gap-2 text-xs text-fg-3 tabular-nums">
          <span>
            共 <span className="font-medium text-fg-2">{deliveryStats.total}</span> 条
          </span>
          {deliveryStats.sent > 0 && (
            <span className="text-success">已发送 {deliveryStats.sent}</span>
          )}
          {deliveryStats.failed > 0 && (
            <span className="font-medium text-danger">失败 {deliveryStats.failed}</span>
          )}
          {deliveryStats.pending > 0 && (
            <span className="text-warning">待发送 {deliveryStats.pending}</span>
          )}
          {deliveryStats.skipped > 0 && <span>已跳过 {deliveryStats.skipped}</span>}
        </div>
      </div>

      {isError ? (
        <div className="p-4">
          <Alert
            type="error"
            showIcon
            title={getErrorMessage(error, '投递明细加载失败')}
            action={
              <Button size="small" htmlType="button" loading={loading} onClick={onRetry}>
                重试
              </Button>
            }
          />
        </div>
      ) : (
        <div tabIndex={0} role="region" aria-label="通知投递明细">
          <Table<AlertNotificationItem>
            rowKey="notification_id"
            dataSource={notifications}
            columns={columns}
            loading={loading}
            size="small"
            scroll={{ x: 860 }}
            pagination={{
              hideOnSinglePage: true,
              pageSize: 20,
              showTotal: (count) => `共 ${count} 条`,
              className: 'px-4',
            }}
            locale={{
              emptyText: (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无通知投递明细" />
              ),
            }}
          />
        </div>
      )}
    </section>
  )
}
