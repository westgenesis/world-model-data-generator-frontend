import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Progress, Skeleton, Tooltip } from 'antd'
import { HardDrive, RefreshCw } from 'lucide-react'
import { ingestTaskStorageUsageQueryOptions } from '@/api/ingestion'
import { SectionCard } from '@/components/SectionCard'
import { EMPTY_TEXT, formatBytes, formatDateTime, formatNumber } from '@/lib/format'
import { formatIngestError } from '../ingest-error'

interface IngestTaskStorageUsageCardProps {
  /** 任务 ID */
  taskId: number
}

/**
 * 接入任务详情 · 存储容量信息卡片（接口：GET /v1/ingest-tasks/{task_id}/storage-usage）
 * - 区分「本次任务已完成文件占用」与「整个目标桶实时用量」
 * - 项目未配置容量时 `total_capacity_bytes === -1`，剩余容量与使用率严格展示 `—`
 * - 不高频轮询，提供手动刷新与错误重试入口
 * @param props - 任务 ID
 */
export const IngestTaskStorageUsageCard = ({ taskId }: IngestTaskStorageUsageCardProps) => {
  const usageQuery = useQuery(ingestTaskStorageUsageQueryOptions(taskId))
  const data = usageQuery.data

  const hasCapacity = data !== undefined && data.total_capacity_bytes >= 0
  const hasUsagePercent = hasCapacity && data.usage_percent !== null
  const isExceeded = hasUsagePercent && (data.usage_percent ?? 0) > 100

  return (
    <SectionCard
      title={
        <span className="inline-flex items-center gap-1.5">
          <HardDrive size={16} strokeWidth={1.75} className="text-primary" aria-hidden />
          存储容量
        </span>
      }
      extra={
        <Tooltip title="刷新目标桶实时用量（后端约 30 秒缓存）">
          <Button
            type="text"
            size="small"
            aria-label="刷新存储容量"
            icon={<RefreshCw size={14} strokeWidth={1.75} />}
            loading={usageQuery.isFetching}
            onClick={() => void usageQuery.refetch()}
          />
        </Tooltip>
      }
    >
      {usageQuery.isPending ? (
        <Skeleton active paragraph={{ rows: 4 }} />
      ) : usageQuery.isError ? (
        <Alert
          type="error"
          showIcon
          title={formatIngestError(usageQuery.error, '存储容量信息获取失败，请稍后重试')}
          action={
            <Button size="small" onClick={() => void usageQuery.refetch()}>
              重试
            </Button>
          }
        />
      ) : data ? (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-lg border border-line bg-sunken/50 p-2.5">
              <div className="text-fg-3">本任务已入库占用</div>
              <div className="mt-1 text-sm font-semibold text-fg tabular-nums">
                {formatBytes(data.occupied_bytes)}
              </div>
              <div className="mt-0.5 text-[11px] text-fg-3 tabular-nums">
                共 {formatNumber(data.file_count)} 个文件（仅计已完成）
              </div>
            </div>

            <div className="rounded-lg border border-line bg-sunken/50 p-2.5">
              <div className="text-fg-3">目标桶实时用量</div>
              <div className="mt-1 text-sm font-semibold text-fg tabular-nums">
                {data.bucket_used_bytes !== null ? formatBytes(data.bucket_used_bytes) : EMPTY_TEXT}
              </div>
              <div className="mt-0.5 text-[11px] text-fg-3">整个目标桶用量</div>
            </div>
          </div>

          <dl className="space-y-1.5 border-t border-line pt-2.5">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-fg-3">目标存储源</dt>
              <dd className="truncate font-medium text-fg">
                {data.target_storage_source_name || EMPTY_TEXT}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-fg-3">目标存储桶</dt>
              <dd className="truncate font-mono text-fg-2">{data.target_bucket || EMPTY_TEXT}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-fg-3">项目参考容量</dt>
              <dd className="font-medium text-fg tabular-nums">
                {hasCapacity ? formatBytes(data.total_capacity_bytes) : '未配置'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-fg-3">项目剩余容量</dt>
              <dd className="text-fg-2 tabular-nums">
                {hasCapacity && data.remaining_capacity_bytes !== null
                  ? formatBytes(data.remaining_capacity_bytes)
                  : EMPTY_TEXT}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-fg-3">目标桶容量占比</dt>
              <dd className={`font-medium tabular-nums ${isExceeded ? 'text-danger' : 'text-fg'}`}>
                {hasUsagePercent ? `${formatNumber(data.usage_percent, 2)}%` : EMPTY_TEXT}
              </dd>
            </div>
          </dl>

          {hasUsagePercent && (
            <Progress
              percent={Math.min(100, data.usage_percent ?? 0)}
              size="small"
              showInfo={false}
              status={isExceeded ? 'exception' : 'normal'}
              className="mb-0!"
            />
          )}

          <div className="text-[11px] text-fg-3 tabular-nums">
            统计时间：{formatDateTime(data.measured_at)}
          </div>
        </div>
      ) : null}
    </SectionCard>
  )
}
