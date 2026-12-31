import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Pagination, Skeleton, Tag, Tooltip } from 'antd'
import { BellRing, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { ingestTaskAlertEventsQueryOptions } from '@/api/ingestion'
import { EnumTag } from '@/components/EnumTag'
import { SectionCard } from '@/components/SectionCard'
import { IngestAlertEventStatus } from '@/constants/enums'
import { EMPTY_TEXT, formatDateTime, formatNumber } from '@/lib/format'
import { formatIngestError } from '../ingest-error'

interface IngestTaskAlertEventsCardProps {
  /** 任务 ID */
  taskId: number
}

/** 单页展示告警事件条数 */
const ALERT_PAGE_SIZE = 5

/**
 * 将事件载荷中的字段值安全转换为可展示文本
 * @param value - 任意载荷值
 * @returns 可读字符串
 */
const formatPayloadValue = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return EMPTY_TEXT
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

/**
 * 接入任务详情 · 风险提示（告警事件）卡片（接口：GET /v1/ingest-tasks/{task_id}/alert-events）
 * 只读展示已有告警事实（按发生时间与事件 ID 倒序分页），不提供规则配置或状态修改入口
 * @param props - 任务 ID
 */
export const IngestTaskAlertEventsCard = ({ taskId }: IngestTaskAlertEventsCardProps) => {
  const [page, setPage] = useState(1)

  const alertsQuery = useQuery(
    ingestTaskAlertEventsQueryOptions(taskId, { page, pageSize: ALERT_PAGE_SIZE }),
  )
  const data = alertsQuery.data
  const items = data?.items ?? []

  return (
    <SectionCard
      title={
        <span className="inline-flex items-center gap-1.5">
          <BellRing size={16} strokeWidth={1.75} className="text-warning" aria-hidden />
          风险提示
        </span>
      }
      extra={
        <div className="flex items-center gap-1.5">
          {data && (
            <span className="text-xs text-fg-3 tabular-nums">共 {formatNumber(data.total)} 条</span>
          )}
          <Tooltip title="刷新告警事件">
            <Button
              type="text"
              size="small"
              aria-label="刷新风险提示"
              icon={<RefreshCw size={14} strokeWidth={1.75} />}
              loading={alertsQuery.isFetching}
              onClick={() => void alertsQuery.refetch()}
            />
          </Tooltip>
        </div>
      }
    >
      {alertsQuery.isPending ? (
        <Skeleton active paragraph={{ rows: 3 }} />
      ) : alertsQuery.isError ? (
        <Alert
          type="error"
          showIcon
          title={formatIngestError(alertsQuery.error, '告警事件加载失败')}
          action={
            <Button size="small" onClick={() => void alertsQuery.refetch()}>
              重试
            </Button>
          }
        />
      ) : items.length === 0 ? (
        <div className="py-4 text-center text-xs text-fg-3">暂无告警事件记录</div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => {
            const payloadEntries = Object.entries(item.payload)
            return (
              <div
                key={item.event_id}
                className="space-y-1.5 rounded-lg border border-line bg-sunken/40 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className="min-w-0 truncate font-mono text-xs font-medium text-fg"
                    title={item.type_code}
                  >
                    {item.type_code}
                  </span>
                  <EnumTag enumDef={IngestAlertEventStatus} value={item.status} />
                </div>

                {payloadEntries.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {payloadEntries.map(([key, val]) => (
                      <Tag key={key} className="me-0 font-mono text-[11px]">
                        {key}: {formatPayloadValue(val)}
                      </Tag>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-fg-3 tabular-nums">
                  <span>事件 ID {item.event_id}</span>
                  <span>发生：{formatDateTime(item.occurred_at)}</span>
                  {item.processed_at && <span>处理：{formatDateTime(item.processed_at)}</span>}
                </div>
              </div>
            )
          })}

          {data && data.total > ALERT_PAGE_SIZE && (
            <div className="flex justify-end pt-1">
              <Pagination
                size="small"
                simple
                current={page}
                pageSize={ALERT_PAGE_SIZE}
                total={data.total}
                onChange={setPage}
              />
            </div>
          )}
        </div>
      )}
    </SectionCard>
  )
}
