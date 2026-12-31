import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Table } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { FileSearch } from 'lucide-react'
import type { IngestRecognitionItem } from '@/api/ingestion'
import { ingestTaskRecognitionQueryOptions } from '@/api/ingestion'
import { EnumTag } from '@/components/EnumTag'
import { SectionCard } from '@/components/SectionCard'
import { IngestRecognitionStatus, IngestResourceType } from '@/constants/enums'
import { formatBytes, formatNumber } from '@/lib/format'
import { formatIngestError } from '../ingest-error'

interface IngestTaskRecognitionCardProps {
  /** 任务 ID */
  taskId: number
}

/** 结构化识别结果表格列定义（严格按后端已采集字段展示，不虚构未采集属性） */
const columns: ColumnsType<IngestRecognitionItem> = [
  {
    title: '数据类型',
    dataIndex: 'resource_type',
    key: 'resource_type',
    width: 112,
    render: (value: IngestRecognitionItem['resource_type']) => (
      <EnumTag enumDef={IngestResourceType} value={value} />
    ),
  },
  {
    title: '识别格式',
    dataIndex: 'format',
    key: 'format',
    width: 100,
    render: (format: string | null) =>
      format ? (
        <span className="font-mono text-xs text-fg uppercase">{format}</span>
      ) : (
        <span className="text-xs text-fg-3">未知</span>
      ),
  },
  {
    title: '文件数',
    dataIndex: 'file_count',
    key: 'file_count',
    width: 96,
    align: 'right',
    render: (count: number) => <span className="tabular-nums">{formatNumber(count)}</span>,
  },
  {
    title: '大小',
    dataIndex: 'size_bytes',
    key: 'size_bytes',
    width: 112,
    align: 'right',
    render: (bytes: number) => <span className="text-fg-2 tabular-nums">{formatBytes(bytes)}</span>,
  },
  {
    title: '识别状态',
    dataIndex: 'recognition_status',
    key: 'recognition_status',
    width: 100,
    render: (status: IngestRecognitionItem['recognition_status']) => (
      <EnumTag enumDef={IngestRecognitionStatus} value={status} />
    ),
  },
]

/**
 * 接入任务详情 · 数据构成识别结果卡片（接口：GET /v1/ingest-tasks/{task_id}/recognition-result）
 * 按 resource_type + format 稳定分组展示，空任务正常展示空状态
 * @param props - 任务 ID
 */
export const IngestTaskRecognitionCard = ({ taskId }: IngestTaskRecognitionCardProps) => {
  const recognitionQuery = useQuery(ingestTaskRecognitionQueryOptions(taskId))
  const data = recognitionQuery.data

  return (
    <SectionCard
      title={
        <span className="inline-flex items-center gap-1.5">
          <FileSearch size={16} strokeWidth={1.75} className="text-primary" aria-hidden />
          数据构成识别结果
        </span>
      }
      extra={
        data ? (
          <span className="text-xs text-fg-3 tabular-nums">
            共 {formatNumber(data.total_file_count)} 个文件 · {formatBytes(data.total_size_bytes)}
          </span>
        ) : null
      }
    >
      {recognitionQuery.isError ? (
        <Alert
          type="error"
          showIcon
          title={formatIngestError(recognitionQuery.error, '数据构成识别结果加载失败')}
          action={
            <Button size="small" onClick={() => void recognitionQuery.refetch()}>
              重试
            </Button>
          }
        />
      ) : (
        <Table<IngestRecognitionItem>
          rowKey={(item) => `${item.resource_type}::${item.format ?? '__none__'}`}
          size="small"
          columns={columns}
          dataSource={data?.items ?? []}
          loading={recognitionQuery.isPending}
          pagination={false}
          locale={{ emptyText: '暂无已入库文件识别结果' }}
        />
      )}
    </SectionCard>
  )
}
