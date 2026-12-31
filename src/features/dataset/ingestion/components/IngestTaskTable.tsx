import { Link } from '@tanstack/react-router'
import type { TablePaginationConfig } from 'antd'
import { Button, Progress, Table, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useMemo } from 'react'
import type { IngestTaskSummary } from '@/api/ingestion'
import { EnumTag } from '@/components/EnumTag'
import { IngestSourceType, IngestTaskStatus, IngestVerifyStatus } from '@/constants/enums'
import { EMPTY_TEXT, formatBytes, formatDateTime, formatDuration, formatNumber } from '@/lib/format'
import type { UploadSessionView } from '@/stores/ingest-upload-store'
import { useIngestUploadStore } from '@/stores/ingest-upload-store'

interface IngestTaskTableProps {
  /** 任务列表数据 */
  data: IngestTaskSummary[]
  /** 加载中 */
  loading: boolean
  /** 分页配置 */
  pagination: TablePaginationConfig
  /** 当前用户是否具备删除终态任务的操作权限 */
  canDelete?: boolean
  /** 正在提交重试检测的任务 ID */
  retryingId?: number | null
  /** 触发人工重试检测 */
  onRetry?: (task: IngestTaskSummary) => void
  /** 触发删除任务弹窗 */
  onDelete?: (task: IngestTaskSummary) => void
}

/** 将本地上传实时会话阶段映射为任务列表展示状态 */
const resolveDisplayStatus = (
  record: IngestTaskSummary,
  session?: UploadSessionView,
): IngestTaskStatus => {
  if (!session) return record.status
  if (session.phase === 'uploading' || session.phase === 'completing') return 'transferring'
  if (session.phase === 'verifying') return 'verifying'
  if (session.phase === 'fatal_failed') return 'failed'
  return record.status
}

/** 计算进度条 AntD 状态 */
const getProgressStatus = (
  status: IngestTaskStatus,
): 'normal' | 'active' | 'success' | 'exception' => {
  if (status === 'failed') return 'exception'
  if (status === 'completed') return 'success'
  if (status === 'transferring') return 'active'
  return 'normal'
}

/**
 * 推导列表「文件数 / 大小」列展示字节数：
 * 已入库大小优先，其次声明大小，再次已传输大小
 * @param record - 任务摘要记录
 * @returns 展示字节数；均无值时返回 null
 */
const resolveSummaryDisplayBytes = (record: IngestTaskSummary): number | null => {
  if (record.stored_size_bytes > 0) return record.stored_size_bytes
  if (record.declared_size_bytes > 0) return record.declared_size_bytes
  if (record.transferred_size_bytes > 0) return record.transferred_size_bytes
  return null
}

/**
 * 数据接入任务列表表格：合并本地实时分片上传进度，严格按对接文档 2.4 / 6 / 7.4 / 7.5 展示列与操作按钮
 * @param props - 表格数据、加载态、分页配置与操作回调
 */
export const IngestTaskTable = ({
  data,
  loading,
  pagination,
  canDelete = false,
  retryingId = null,
  onRetry,
  onDelete,
}: IngestTaskTableProps) => {
  const sessions = useIngestUploadStore((s) => s.sessions)
  const pauseUpload = useIngestUploadStore((s) => s.pauseUpload)
  const resumeUpload = useIngestUploadStore((s) => s.resumeUpload)
  const retryUpload = useIngestUploadStore((s) => s.retryUpload)
  const retryCompleteUpload = useIngestUploadStore((s) => s.retryCompleteUpload)

  const columns = useMemo<ColumnsType<IngestTaskSummary>>(
    () => [
      {
        title: '任务名称 / 编号',
        key: 'name',
        width: 240,
        render: (_, record) => (
          <div className="min-w-0">
            <Link
              to="/dataset/ingestion/$taskId"
              params={{ taskId: String(record.id) }}
              className="block truncate font-medium text-fg transition-colors hover:text-primary"
            >
              {record.name}
            </Link>
            <div className="mt-0.5 truncate font-mono text-xs text-fg-3">{record.task_no}</div>
          </div>
        ),
      },
      {
        title: '所属项目',
        dataIndex: 'project_name',
        key: 'project_name',
        width: 150,
        ellipsis: true,
      },
      {
        title: '来源',
        dataIndex: 'source_type',
        key: 'source_type',
        width: 100,
        render: (value: IngestSourceType) => <EnumTag enumDef={IngestSourceType} value={value} />,
      },
      {
        title: '文件数 / 大小',
        key: 'files_summary',
        width: 148,
        render: (_, record) => {
          const displayBytes = resolveSummaryDisplayBytes(record)
          const tooltipContent = (
            <div className="space-y-0.5 text-xs tabular-nums">
              <div>文件总数：{formatNumber(record.file_count)}</div>
              <div>声明大小：{formatBytes(record.declared_size_bytes)}</div>
              <div>已传输：{formatBytes(record.transferred_size_bytes)}</div>
              <div>已入库（已完成）：{formatBytes(record.stored_size_bytes)}</div>
            </div>
          )
          return (
            <Tooltip title={tooltipContent}>
              <div className="text-xs text-fg-2 tabular-nums">
                <span className="font-medium text-fg">{formatNumber(record.file_count)}</span>
                <span className="mx-1 text-fg-3">/</span>
                <span>{displayBytes !== null ? formatBytes(displayBytes) : EMPTY_TEXT}</span>
              </div>
            </Tooltip>
          )
        },
      },
      {
        title: '状态',
        key: 'status',
        width: 100,
        render: (_, record) => {
          const status = resolveDisplayStatus(record, sessions[record.id])
          return <EnumTag enumDef={IngestTaskStatus} value={status} />
        },
      },
      {
        title: '进度',
        key: 'progress',
        width: 148,
        render: (_, record) => {
          const session = sessions[record.id]
          const status = resolveDisplayStatus(record, session)
          const percent = session ? session.percent : record.progress_percent
          return (
            <Progress
              percent={percent}
              size="small"
              status={getProgressStatus(status)}
              className="mb-0! min-w-[100px]"
            />
          )
        },
      },
      {
        title: '核验结果',
        dataIndex: 'check_status',
        key: 'check_status',
        width: 104,
        render: (value: IngestVerifyStatus) => (
          <EnumTag enumDef={IngestVerifyStatus} value={value} />
        ),
      },
      {
        title: '创建人',
        dataIndex: 'created_by_name',
        key: 'created_by_name',
        width: 100,
        render: (name: string | null) => name || EMPTY_TEXT,
      },
      {
        title: '耗时',
        dataIndex: 'duration_seconds',
        key: 'duration_seconds',
        width: 96,
        render: (seconds: number | null) => (
          <span className="text-fg-2 tabular-nums">{formatDuration(seconds)}</span>
        ),
      },
      {
        title: '创建时间',
        dataIndex: 'created_at',
        key: 'created_at',
        width: 148,
        render: (value: string) => (
          <span className="text-xs text-fg-2 tabular-nums">{formatDateTime(value)}</span>
        ),
      },
      {
        title: '操作',
        key: 'actions',
        width: 210,
        fixed: 'right',
        render: (_, record) => {
          const session = sessions[record.id]
          const displayStatus = resolveDisplayStatus(record, session)
          const isUploadableLocal =
            record.source_type === 'local_upload' &&
            (displayStatus === 'pending_upload' || displayStatus === 'transferring')
          const canRetryTask = record.status === 'failed' && record.can_retry === true
          const isTerminal = displayStatus === 'completed' || displayStatus === 'failed'

          return (
            <div className="flex flex-wrap items-center gap-1">
              <Link to="/dataset/ingestion/$taskId" params={{ taskId: String(record.id) }}>
                <Button type="link" size="small" className="px-1!">
                  详情
                </Button>
              </Link>

              {isUploadableLocal && session?.phase === 'uploading' && (
                <Button
                  type="link"
                  size="small"
                  className="px-1!"
                  onClick={() => pauseUpload(record.id)}
                >
                  暂停
                </Button>
              )}

              {isUploadableLocal && session?.phase === 'paused' && (
                <Button
                  type="link"
                  size="small"
                  className="px-1!"
                  onClick={() => resumeUpload(record.id)}
                >
                  继续上传
                </Button>
              )}

              {isUploadableLocal && session?.phase === 'error' && (
                <Button
                  type="link"
                  size="small"
                  className="px-1!"
                  onClick={() => retryUpload(record.id)}
                >
                  重试上传
                </Button>
              )}

              {isUploadableLocal && session?.phase === 'complete_failed' && (
                <Button
                  type="link"
                  size="small"
                  className="px-1!"
                  onClick={() => retryCompleteUpload(record.id)}
                >
                  重试完成
                </Button>
              )}

              {isUploadableLocal && !session && (
                <Link to="/dataset/ingestion/$taskId" params={{ taskId: String(record.id) }}>
                  <Button type="link" size="small" className="px-1!">
                    继续上传
                  </Button>
                </Link>
              )}

              {canRetryTask && onRetry && (
                <Button
                  type="link"
                  size="small"
                  className="px-1!"
                  loading={retryingId === record.id}
                  onClick={() => onRetry(record)}
                >
                  重试检测
                </Button>
              )}

              {isTerminal && canDelete && onDelete && (
                <Button
                  type="link"
                  size="small"
                  danger
                  className="px-1!"
                  onClick={() => onDelete(record)}
                >
                  删除
                </Button>
              )}
            </div>
          )
        },
      },
    ],
    [
      sessions,
      pauseUpload,
      resumeUpload,
      retryUpload,
      retryCompleteUpload,
      canDelete,
      retryingId,
      onRetry,
      onDelete,
    ],
  )

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-card shadow-card">
      <Table<IngestTaskSummary>
        rowKey="id"
        columns={columns}
        dataSource={data}
        loading={loading}
        pagination={pagination}
        scroll={{ x: 1480 }}
        locale={{ emptyText: '暂无数据接入任务' }}
      />
    </div>
  )
}
