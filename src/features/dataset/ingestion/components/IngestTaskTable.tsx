import { Link } from '@tanstack/react-router'
import type { TablePaginationConfig } from 'antd'
import { Button, Progress, Table } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useMemo } from 'react'
import type { IngestTaskSummary } from '@/api/ingestion'
import { EnumTag } from '@/components/EnumTag'
import { IngestSourceType, IngestTaskStatus } from '@/constants/enums'
import { EMPTY_TEXT, formatDateTime, formatDuration } from '@/lib/format'
import type { UploadSessionView } from '@/stores/ingest-upload-store'
import { useIngestUploadStore } from '@/stores/ingest-upload-store'

interface IngestTaskTableProps {
  /** 任务列表数据 */
  data: IngestTaskSummary[]
  /** 加载中 */
  loading: boolean
  /** 分页配置 */
  pagination: TablePaginationConfig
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
 * 数据接入任务列表表格：合并本地实时分片上传进度，严格按对接文档 2.4 展示行操作按钮
 * @param props - 表格数据、加载态与分页配置
 */
export const IngestTaskTable = ({ data, loading, pagination }: IngestTaskTableProps) => {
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
        width: 260,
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
        width: 160,
        ellipsis: true,
      },
      {
        title: '来源',
        dataIndex: 'source_type',
        key: 'source_type',
        width: 108,
        render: (value: IngestSourceType) => <EnumTag enumDef={IngestSourceType} value={value} />,
      },
      {
        title: '状态',
        key: 'status',
        width: 112,
        render: (_, record) => {
          const status = resolveDisplayStatus(record, sessions[record.id])
          return <EnumTag enumDef={IngestTaskStatus} value={status} />
        },
      },
      {
        title: '进度',
        key: 'progress',
        width: 160,
        render: (_, record) => {
          const session = sessions[record.id]
          const status = resolveDisplayStatus(record, session)
          const percent = session ? session.percent : record.progress_percent
          return (
            <Progress
              percent={percent}
              size="small"
              status={getProgressStatus(status)}
              className="mb-0! min-w-[112px]"
            />
          )
        },
      },
      {
        title: '创建人',
        dataIndex: 'created_by_name',
        key: 'created_by_name',
        width: 112,
        render: (name: string | null) => name || EMPTY_TEXT,
      },
      {
        title: '耗时',
        dataIndex: 'duration_seconds',
        key: 'duration_seconds',
        width: 104,
        render: (seconds: number | null) => (
          <span className="text-fg-2 tabular-nums">{formatDuration(seconds)}</span>
        ),
      },
      {
        title: '创建时间',
        dataIndex: 'created_at',
        key: 'created_at',
        width: 152,
        render: (value: string) => (
          <span className="text-xs text-fg-2 tabular-nums">{formatDateTime(value)}</span>
        ),
      },
      {
        title: '操作',
        key: 'actions',
        width: 160,
        fixed: 'right',
        render: (_, record) => {
          const session = sessions[record.id]
          const displayStatus = resolveDisplayStatus(record, session)
          const isUploadableLocal =
            record.source_type === 'local_upload' &&
            (displayStatus === 'pending_upload' || displayStatus === 'transferring')

          return (
            <div className="flex items-center gap-1">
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
            </div>
          )
        },
      },
    ],
    [sessions, pauseUpload, resumeUpload, retryUpload, retryCompleteUpload],
  )

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-card shadow-card">
      <Table<IngestTaskSummary>
        rowKey="id"
        columns={columns}
        dataSource={data}
        loading={loading}
        pagination={pagination}
        scroll={{ x: 1180 }}
        locale={{ emptyText: '暂无数据接入任务' }}
      />
    </div>
  )
}
