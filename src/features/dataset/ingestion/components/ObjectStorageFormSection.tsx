import { useMutation, useQuery } from '@tanstack/react-query'
import type { FormInstance } from 'antd'
import { Alert, Button, Form, Input, InputNumber, Select, Table, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { Eye, HelpCircle, RotateCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { IngestPreviewItem, IngestPreviewResponse } from '@/api/ingestion'
import { objectStorageFieldsSchema, previewIngestFiles, toPreviewFilesInput } from '@/api/ingestion'
import { healthyStorageSourcesQueryOptions } from '@/api/storage-sources'
import { EnumTag } from '@/components/EnumTag'
import { IngestResourceType } from '@/constants/enums'
import { zodRule } from '@/lib/form'
import { formatBytes, formatDateTime, formatNumber } from '@/lib/format'
import { formatIngestError } from '../ingest-error'

interface ObjectStorageFormSectionProps {
  /** 所属外层表单实例（用于读取当前值、填入默认桶与校验） */
  form: FormInstance
}

/** 预览表格列定义 */
const previewColumns: ColumnsType<IngestPreviewItem> = [
  {
    title: '文件名',
    dataIndex: 'file_name',
    key: 'file_name',
    ellipsis: true,
    render: (fileName: string, record) => (
      <Tooltip title={record.object_key}>
        <span className="font-medium text-fg">{fileName}</span>
      </Tooltip>
    ),
  },
  {
    title: '类型',
    dataIndex: 'resource_type',
    key: 'resource_type',
    width: 96,
    render: (value: IngestPreviewItem['resource_type']) => (
      <EnumTag enumDef={IngestResourceType} value={value} />
    ),
  },
  {
    title: '格式',
    dataIndex: 'format',
    key: 'format',
    width: 84,
    render: (format: string | null) =>
      format ? (
        <span className="font-mono text-xs text-fg-2 uppercase">{format}</span>
      ) : (
        <span className="text-xs text-fg-3">未知</span>
      ),
  },
  {
    title: '大小',
    dataIndex: 'size_bytes',
    key: 'size_bytes',
    width: 100,
    align: 'right',
    render: (bytes: number) => <span className="tabular-nums">{formatBytes(bytes)}</span>,
  },
  {
    title: '修改时间',
    dataIndex: 'last_modified',
    key: 'last_modified',
    width: 148,
    render: (value: string | null) => (
      <span className="text-xs text-fg-2 tabular-nums">{formatDateTime(value)}</span>
    ),
  },
]

/**
 * 对象存储拉取表单区：选择启用且健康的存储源、填写桶/前缀/排除文件/并发通道，并支持只读预览文件
 * @param props - 外层 AntD Form 实例
 */
export const ObjectStorageFormSection = ({ form }: ObjectStorageFormSectionProps) => {
  const {
    data: storageSources = [],
    isPending: sourcesLoading,
    isError: sourcesError,
    refetch: refetchSources,
  } = useQuery(healthyStorageSourcesQueryOptions)

  const selectedSourceId = Form.useWatch('source_storage_source_id', form) as number | undefined
  const watchedBucket = Form.useWatch('source_bucket', form) as string | undefined
  const watchedPrefix = Form.useWatch('source_prefix', form) as string | undefined
  const watchedFilters = Form.useWatch('file_filters', form) as string[] | undefined

  const selectedSource = useMemo(
    () => storageSources.find((item) => item.id === selectedSourceId) ?? null,
    [storageSources, selectedSourceId],
  )

  const [previewState, setPreviewState] = useState<{
    fingerprint: string
    data: IngestPreviewResponse
  } | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)

  const currentFingerprint = useMemo(
    () =>
      JSON.stringify({
        storage_source_id: selectedSourceId ?? null,
        bucket: (watchedBucket ?? '').trim(),
        path_prefix: (watchedPrefix ?? '').trim(),
        file_filters: watchedFilters ?? [],
      }),
    [selectedSourceId, watchedBucket, watchedPrefix, watchedFilters],
  )

  const isPreviewStale = previewState !== null && previewState.fingerprint !== currentFingerprint

  const previewMutation = useMutation({
    mutationFn: async () => {
      await form.validateFields([
        'source_storage_source_id',
        'source_bucket',
        'source_prefix',
        'file_filters',
      ])
      const payload = toPreviewFilesInput({
        storage_source_id: form.getFieldValue('source_storage_source_id') as number,
        bucket: form.getFieldValue('source_bucket') as string,
        path_prefix: form.getFieldValue('source_prefix') as string | undefined,
        file_filters: form.getFieldValue('file_filters') as string[] | undefined,
      })
      const fingerprint = currentFingerprint
      const data = await previewIngestFiles(payload)
      return { data, fingerprint }
    },
    onMutate: () => {
      setPreviewError(null)
    },
    onSuccess: ({ data, fingerprint }) => {
      setPreviewState({ data, fingerprint })
      setPreviewError(null)
    },
    onError: (error) => {
      // 仅在非表单校验错误时展示接口错误提示
      if (typeof error === 'object' && error !== null && 'errorFields' in error) return
      setPreviewError(formatIngestError(error, '预览失败，请检查存储源、桶名与路径配置'))
    },
  })

  return (
    <>
      {sourcesError && (
        <div className="mb-3 sm:col-span-2">
          <Alert
            type="error"
            showIcon
            title="存储源列表加载失败"
            action={
              <Button size="small" onClick={() => void refetchSources()}>
                重试
              </Button>
            }
          />
        </div>
      )}

      <Form.Item
        name="source_storage_source_id"
        label="平台存储源"
        required
        rules={[zodRule(objectStorageFieldsSchema.shape.source_storage_source_id)]}
        extra="仅展示已启用且最近连通性测试正常的平台存储源"
      >
        <Select
          placeholder="请选择存储源"
          loading={sourcesLoading}
          showSearch={{ optionFilterProp: 'label' }}
          notFoundContent={sourcesLoading ? '加载中…' : '暂无可用且连通正常的存储源'}
          options={storageSources.map((source) => ({
            value: source.id,
            label: source.default_bucket
              ? `${source.name}（默认桶：${source.default_bucket}）`
              : source.name,
          }))}
        />
      </Form.Item>

      <Form.Item
        label={
          <span className="inline-flex w-full items-center justify-between gap-2">
            <span>存储桶（Bucket）</span>
            {selectedSource?.default_bucket && (
              <Button
                type="link"
                size="small"
                className="h-auto! p-0! text-xs"
                onClick={() => form.setFieldValue('source_bucket', selectedSource.default_bucket)}
              >
                填入默认桶
              </Button>
            )}
          </span>
        }
        name="source_bucket"
        required
        rules={[zodRule(objectStorageFieldsSchema.shape.source_bucket)]}
        extra="必填，提交时不会自动回退至存储源默认桶"
      >
        <Input placeholder="例如 sim-data" maxLength={255} />
      </Form.Item>

      <Form.Item
        name="source_prefix"
        label="路径前缀"
        rules={[zodRule(objectStorageFieldsSchema.shape.source_prefix)]}
        extra="留空表示整个桶；提交前自动去除前导 /，不允许包含 .."
      >
        <Input placeholder="例如 raw/2026/" />
      </Form.Item>

      <Form.Item
        name="concurrency_channels"
        label={
          <span className="inline-flex items-center gap-1">
            <span>拉取并发通道</span>
            <Tooltip title="后端从对象存储拉取文件的并发通道数（默认 8，范围 1–64）">
              <HelpCircle size={14} strokeWidth={1.75} className="text-fg-3" />
            </Tooltip>
          </span>
        }
        rules={[zodRule(objectStorageFieldsSchema.shape.concurrency_channels)]}
      >
        <InputNumber min={1} max={64} precision={0} className="w-full!" placeholder="默认 8" />
      </Form.Item>

      <Form.Item
        name="file_filters"
        label="排除文件"
        className="sm:col-span-2"
        rules={[zodRule(objectStorageFieldsSchema.shape.file_filters)]}
        extra="匹配到的文件将被排除不拉取；支持 *（任意字符）与 ?（单字符）通配，大小写不敏感，仅匹配文件名，最多 50 项"
      >
        <Select
          mode="tags"
          tokenSeparators={[',', '，', ' ']}
          placeholder="输入如 *.tmp、*.log 后回车添加，留空表示不排除"
          open={false}
          suffixIcon={null}
        />
      </Form.Item>

      {/* 可选：只读预览命中文件 */}
      <div className="space-y-3 rounded-xl border border-line bg-sunken/50 p-3.5 sm:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-medium text-fg">文件预览（可选）</div>
            <div className="text-xs text-fg-3">
              只读列举匹配文件并统计命中总数与总大小，不会创建任务
            </div>
          </div>
          <Button
            icon={<Eye size={15} strokeWidth={1.75} />}
            loading={previewMutation.isPending}
            disabled={!selectedSourceId || !(watchedBucket ?? '').trim()}
            onClick={() => previewMutation.mutate()}
          >
            预览文件
          </Button>
        </div>

        {previewError && (
          <Alert
            type="error"
            showIcon
            title={previewError}
            action={
              <Button
                size="small"
                icon={<RotateCw size={13} strokeWidth={1.75} />}
                onClick={() => previewMutation.mutate()}
              >
                重试
              </Button>
            }
          />
        )}

        {isPreviewStale && (
          <Alert
            type="warning"
            showIcon
            title="当前拉取条件已变更，下方预览结果已过期，请重新点击「预览文件」确认。"
          />
        )}

        {previewState && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-fg-2">
              <span>
                全部命中：
                <strong className="font-semibold text-fg tabular-nums">
                  {formatNumber(previewState.data.hit_count)}
                </strong>{' '}
                个文件
              </span>
              <span>
                命中总大小：
                <strong className="font-semibold text-fg tabular-nums">
                  {formatBytes(previewState.data.total_size_bytes)}
                </strong>
              </span>
              <span>
                当前展示：
                <strong className="font-medium text-fg tabular-nums">
                  {formatNumber(previewState.data.returned_count)}
                </strong>{' '}
                条
              </span>
            </div>

            {previewState.data.truncated && (
              <Alert
                type="info"
                showIcon
                title={`仅预览前 ${previewState.data.max_items} 个文件，请通过路径前缀或排除文件缩小范围`}
              />
            )}

            <Table<IngestPreviewItem>
              rowKey="object_key"
              size="small"
              columns={previewColumns}
              dataSource={previewState.data.items}
              pagination={{ pageSize: 5, showSizeChanger: false, hideOnSinglePage: true }}
              locale={{ emptyText: '当前条件下未匹配到文件' }}
            />
          </div>
        )}
      </div>
    </>
  )
}
