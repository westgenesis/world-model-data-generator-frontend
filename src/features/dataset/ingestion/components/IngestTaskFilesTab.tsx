import { useQuery } from '@tanstack/react-query'
import { Alert, App, Button, Input, Select, Table, Tag, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { Download, RefreshCw } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import type { IngestFile, IngestTaskDetail } from '@/api/ingestion'
import { fetchFileDownloadUrl, ingestTaskFilesQueryOptions } from '@/api/ingestion'
import { EnumTag } from '@/components/EnumTag'
import { FilterBar, FilterField } from '@/components/FilterBar'
import type { IngestFileStatus, IngestResourceType } from '@/constants/enums'
import {
  IngestFileStatus as IngestFileStatusEnum,
  IngestResourceType as IngestResourceTypeEnum,
} from '@/constants/enums'
import { useListParams } from '@/hooks/use-list-params'
import { EMPTY_TEXT, formatBytes, formatDateTime, formatNumber } from '@/lib/format'
import { parseApiError } from '@/lib/http'
import { formatIngestError } from '../ingest-error'

interface IngestTaskFilesTabProps {
  /** 任务详情（用于判断是否轮询及对象任务空状态提示） */
  task: IngestTaskDetail
}

/** 文件清单筛选条件 */
interface IngestFileFilters {
  resource_type?: IngestResourceType
  status?: IngestFileStatus
  format: string
  keyword: string
}

/**
 * 触发浏览器直链下载预签名 URL（不附带平台 Authorization 请求头）
 * @param downloadUrl - 对象存储预签名下载地址
 * @param fileName - 建议保存的文件名
 */
const triggerDirectDownload = (downloadUrl: string, fileName: string): void => {
  const link = document.createElement('a')
  link.href = downloadUrl
  link.download = fileName
  link.rel = 'noopener noreferrer'
  link.target = '_blank'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

/**
 * 接入任务详情 · 文件清单 Tab：
 * 展示全局 `status_summary` 统计条、筛选栏、原始/解析子文件标识与已完成文件直链下载
 * @param props - 任务详情
 */
export const IngestTaskFilesTab = ({ task }: IngestTaskFilesTabProps) => {
  const { message } = App.useApp()
  const [downloadingId, setDownloadingId] = useState<number | null>(null)

  const { filters, setFilter, submit, reset, params, getPagination } =
    useListParams<IngestFileFilters>(
      { format: '', keyword: '' },
      { manualSearch: true, pageSize: 50 },
    )

  const queryParams = useMemo(
    () => ({
      resource_type: params.resource_type,
      status: params.status,
      format: params.format.trim() || undefined,
      keyword: params.keyword.trim() || undefined,
      page: params.page,
      pageSize: params.pageSize,
    }),
    [params],
  )

  const filesQuery = useQuery({
    ...ingestTaskFilesQueryOptions(task.id, queryParams),
    refetchInterval: () => {
      if (task.status === 'transferring') return 4_000
      if (task.status === 'pending' || task.status === 'verifying') return 10_000
      return false
    },
    refetchIntervalInBackground: false,
  })

  const { refetch } = filesQuery

  const handleDownload = useCallback(
    async (file: IngestFile) => {
      if (file.status !== 'completed') return
      setDownloadingId(file.id)
      try {
        const res = await fetchFileDownloadUrl(task.id, file.id)
        triggerDirectDownload(res.download_url, file.file_name)
      } catch (error) {
        const parsed = parseApiError(error)
        message.error(formatIngestError(error, '获取下载地址失败'))
        if (parsed.status === 404 || parsed.status === 409) {
          void refetch()
        }
      } finally {
        setDownloadingId((current) => (current === file.id ? null : current))
      }
    },
    [task.id, message, refetch],
  )

  const columns = useMemo<ColumnsType<IngestFile>>(
    () => [
      {
        title: '文件名',
        key: 'file_name',
        width: 280,
        render: (_, record) => {
          const isOriginal = record.parent_file_id === null
          const pathHint = record.normalized_path || record.original_path
          return (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Tooltip title={pathHint}>
                  <span className="truncate font-medium text-fg">{record.file_name}</span>
                </Tooltip>
                <Tag
                  variant="filled"
                  color={isOriginal ? 'processing' : 'default'}
                  className="me-0 shrink-0 text-xs"
                >
                  {isOriginal ? '原始文件' : '解析子文件'}
                </Tag>
              </div>
              {pathHint !== record.file_name && (
                <div className="mt-0.5 truncate font-mono text-xs text-fg-3" title={pathHint}>
                  {pathHint}
                </div>
              )}
            </div>
          )
        },
      },
      {
        title: '资源类型',
        dataIndex: 'resource_type',
        key: 'resource_type',
        width: 108,
        render: (value: IngestResourceType) => (
          <EnumTag enumDef={IngestResourceTypeEnum} value={value} />
        ),
      },
      {
        title: '格式',
        dataIndex: 'format',
        key: 'format',
        width: 88,
        render: (format: string | null) =>
          format ? (
            <span className="font-mono text-xs text-fg-2 uppercase">{format}</span>
          ) : (
            <span className="text-xs text-fg-3">未知</span>
          ),
      },
      {
        title: '大小',
        key: 'size',
        width: 120,
        align: 'right',
        render: (_, record) => {
          // 优先展示最终实际大小，合并前使用声明大小或已上传大小，绝不把 null 当 0 B
          const displayBytes =
            record.size_bytes ?? record.declared_size_bytes ?? record.transferred_size_bytes
          return <span className="text-fg-2 tabular-nums">{formatBytes(displayBytes)}</span>
        },
      },
      {
        title: '状态',
        dataIndex: 'status',
        key: 'status',
        width: 104,
        render: (status: IngestFileStatus) => (
          <EnumTag enumDef={IngestFileStatusEnum} value={status} />
        ),
      },
      {
        title: '错误信息',
        key: 'error',
        width: 220,
        ellipsis: true,
        render: (_, record) =>
          record.error_message ? (
            <Tooltip
              title={
                record.error_code
                  ? `${record.error_message}（${record.error_code}）`
                  : record.error_message
              }
            >
              <span className="text-xs text-danger">{record.error_message}</span>
            </Tooltip>
          ) : (
            <span className="text-fg-3">{EMPTY_TEXT}</span>
          ),
      },
      {
        title: '更新时间',
        dataIndex: 'updated_at',
        key: 'updated_at',
        width: 152,
        render: (value: string) => (
          <span className="text-xs text-fg-2 tabular-nums">{formatDateTime(value)}</span>
        ),
      },
      {
        title: '操作',
        key: 'actions',
        width: 96,
        fixed: 'right',
        render: (_, record) => {
          const canDownload = record.status === 'completed'
          if (canDownload) {
            return (
              <Button
                type="link"
                size="small"
                className="px-1!"
                loading={downloadingId === record.id}
                icon={<Download size={14} strokeWidth={1.75} />}
                onClick={() => void handleDownload(record)}
              >
                下载
              </Button>
            )
          }
          return (
            <Tooltip title="文件尚未处理完成，暂不可下载">
              <span>
                <Button
                  type="link"
                  size="small"
                  className="px-1!"
                  disabled
                  icon={<Download size={14} strokeWidth={1.75} />}
                >
                  下载
                </Button>
              </span>
            </Tooltip>
          )
        },
      },
    ],
    [downloadingId, handleDownload],
  )

  const summary = filesQuery.data?.status_summary
  const isWaitingObjectFiles = task.source_type === 'object_storage' && (summary?.total ?? 0) === 0

  return (
    <div className="space-y-4">
      {/* 文件状态汇总条（后端保证不随筛选或分页变化） */}
      {summary && (
        <div
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
          data-testid="file-status-summary"
        >
          {[
            { key: 'total', label: '全部文件', value: summary.total, tone: 'text-fg' },
            { key: 'pending', label: '待处理', value: summary.pending, tone: 'text-fg-2' },
            {
              key: 'transferring',
              label: '传输中',
              value: summary.transferring,
              tone: 'text-primary',
            },
            { key: 'processing', label: '处理中', value: summary.processing, tone: 'text-warning' },
            { key: 'completed', label: '已完成', value: summary.completed, tone: 'text-success' },
            { key: 'failed', label: '失败', value: summary.failed, tone: 'text-danger' },
          ].map((item) => (
            <div
              key={item.key}
              className="rounded-xl border border-line bg-card px-4 py-3 shadow-card"
            >
              <div className="text-xs text-fg-3">{item.label}</div>
              <div className={`mt-1 text-xl font-semibold tabular-nums ${item.tone}`}>
                {formatNumber(item.value)}
              </div>
            </div>
          ))}
        </div>
      )}

      <FilterBar onSearch={submit} onReset={reset}>
        <FilterField label="资源类型">
          <Select
            aria-label="资源类型"
            className="w-32"
            placeholder="全部"
            allowClear
            value={filters.resource_type}
            onChange={(value) => setFilter('resource_type', value)}
            options={IngestResourceTypeEnum.options}
          />
        </FilterField>

        <FilterField label="状态">
          <Select
            aria-label="文件状态"
            className="w-32"
            placeholder="全部"
            allowClear
            value={filters.status}
            onChange={(value) => setFilter('status', value)}
            options={IngestFileStatusEnum.options}
          />
        </FilterField>

        <FilterField label="格式">
          <Input
            className="w-28"
            placeholder="如 zip / pcd"
            allowClear
            maxLength={16}
            value={filters.format}
            onChange={(event) => setFilter('format', event.target.value)}
            onPressEnter={submit}
          />
        </FilterField>

        <FilterField label="路径关键词">
          <Input
            className="w-52"
            placeholder="搜索原始或规范化路径"
            allowClear
            maxLength={128}
            value={filters.keyword}
            onChange={(event) => setFilter('keyword', event.target.value)}
            onPressEnter={submit}
          />
        </FilterField>

        <div className="ms-auto">
          <Button
            icon={<RefreshCw size={15} strokeWidth={1.75} />}
            loading={filesQuery.isFetching}
            onClick={() => void filesQuery.refetch()}
          >
            刷新
          </Button>
        </div>
      </FilterBar>

      {filesQuery.isError && (
        <Alert
          type="error"
          showIcon
          title={formatIngestError(filesQuery.error, '文件清单加载失败')}
          action={
            <Button size="small" onClick={() => void filesQuery.refetch()}>
              重试
            </Button>
          }
        />
      )}

      <div className="overflow-hidden rounded-xl border border-line bg-card shadow-card">
        <Table<IngestFile>
          rowKey="id"
          columns={columns}
          dataSource={filesQuery.data?.items ?? []}
          loading={filesQuery.isFetching}
          pagination={getPagination(filesQuery.data?.total ?? 0)}
          scroll={{ x: 1120 }}
          locale={{
            emptyText: isWaitingObjectFiles ? '等待后端处理，暂无文件' : '暂无匹配的文件记录',
          }}
        />
      </div>
    </div>
  )
}
