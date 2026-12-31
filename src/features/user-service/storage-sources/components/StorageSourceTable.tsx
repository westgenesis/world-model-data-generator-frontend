import type { TablePaginationConfig, TableProps } from 'antd'
import { Button, Table, Tag, Tooltip } from 'antd'
import { CircleAlert } from 'lucide-react'
import type { StorageSourceRecord } from '@/api/storage-sources'
import { EnumTag } from '@/components/EnumTag'
import {
  EnabledState,
  StorageAuthType,
  StorageConnectivity,
  StorageSourceType,
  StorageTestStage,
} from '@/constants/enums'
import { formatDateTime } from '@/lib/format'

interface StorageSourceTableProps {
  /** 当前页数据 */
  data: StorageSourceRecord[]
  /** 列表加载状态 */
  loading: boolean
  /** 分页配置 */
  pagination: TablePaginationConfig
  /** 正在执行连通性测试的存储源 ID */
  testingId?: number | null
  /** 正在切换启停状态的存储源 ID */
  togglingId?: number | null
  /** 正在执行删除的存储源 ID */
  deletingId?: number | null
  /** 当前用户是否拥有存储源删除权限（storage:source:delete） */
  canDelete?: boolean
  /** 查看详情 */
  onView: (source: StorageSourceRecord) => void
  /** 编辑存储源 */
  onEdit: (source: StorageSourceRecord) => void
  /** 测试已保存存储源连通性 */
  onTest: (source: StorageSourceRecord) => void
  /** 切换启用 / 停用 */
  onToggleState: (source: StorageSourceRecord) => void
  /** 删除存储源 */
  onDelete: (source: StorageSourceRecord) => void
}

/**
 * 计算存储源删除按钮的禁用原因（满足非默认源且已停用方可发起删除）
 * @param source - 存储源记录
 * @returns 禁用提示文案；允许删除时返回 null
 */
const getDeleteDisabledReason = (source: StorageSourceRecord): string | null => {
  if (source.is_default) return '默认存储源不可删除，请先切换默认源'
  if (source.state === 'enabled') return '请先停用该存储源后再删除'
  return null
}

/**
 * 格式化失败环节与失败原因，用于连通异常态的悬浮提示
 * @param source - 存储源记录
 * @returns 可读的异常说明；无明细时返回默认提示
 */
const formatConnectivityTooltip = (source: StorageSourceRecord): string => {
  const parts: string[] = []
  if (source.last_test_stage) {
    parts.push(`失败环节：${StorageTestStage.getLabel(source.last_test_stage)}`)
  }
  if (source.last_test_message) {
    parts.push(source.last_test_message)
  }
  return parts.join(' · ') || '最近一次连通性测试未通过，请检查配置后重试'
}

/**
 * 平台存储源列表表格
 * @param props - 列表数据、分页、加载状态与行操作回调
 */
export const StorageSourceTable = ({
  data,
  loading,
  pagination,
  testingId,
  togglingId,
  deletingId,
  canDelete = false,
  onView,
  onEdit,
  onTest,
  onToggleState,
  onDelete,
}: StorageSourceTableProps) => {
  const columns: NonNullable<TableProps<StorageSourceRecord>['columns']> = [
    {
      title: '存储源名称',
      dataIndex: 'name',
      width: 220,
      render: (name: string, record) => (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              className="cursor-pointer truncate border-0 bg-transparent p-0 text-left font-medium text-fg transition-colors hover:text-primary"
              onClick={() => onView(record)}
            >
              {name}
            </button>
            {record.is_default && (
              <Tag variant="filled" color="processing" className="me-0 shrink-0">
                默认
              </Tag>
            )}
          </div>
          {record.description && (
            <Tooltip title={record.description}>
              <div className="mt-0.5 truncate text-xs text-fg-3">{record.description}</div>
            </Tooltip>
          )}
        </div>
      ),
    },
    {
      title: '类型',
      dataIndex: 'type',
      width: 108,
      render: (value: StorageSourceRecord['type']) => (
        <EnumTag enumDef={StorageSourceType} value={value} />
      ),
    },
    {
      title: '接入地址',
      dataIndex: 'endpoint_url',
      width: 250,
      ellipsis: true,
      render: (url: string, record) => (
        <div className="min-w-0">
          <Tooltip title={url}>
            <div className="truncate font-mono text-xs text-fg">{url}</div>
          </Tooltip>
          {record.region && (
            <div className="mt-0.5 truncate text-xs text-fg-3">区域：{record.region}</div>
          )}
        </div>
      ),
    },
    {
      title: '默认存储桶',
      dataIndex: 'default_bucket',
      width: 150,
      ellipsis: true,
      render: (bucket: string) => (
        <Tooltip title={bucket}>
          <span className="font-mono text-xs text-fg-2">{bucket}</span>
        </Tooltip>
      ),
    },
    {
      title: '鉴权方式',
      dataIndex: 'auth_type',
      width: 108,
      render: (value: StorageSourceRecord['auth_type']) => (
        <EnumTag enumDef={StorageAuthType} value={value} />
      ),
    },
    {
      title: '状态',
      dataIndex: 'state',
      width: 88,
      render: (value: StorageSourceRecord['state']) => (
        <EnumTag enumDef={EnabledState} value={value} />
      ),
    },
    {
      title: '连通状态',
      dataIndex: 'connectivity_status',
      width: 136,
      render: (value: StorageSourceRecord['connectivity_status'], record) => (
        <div className="inline-flex items-center gap-1.5">
          <EnumTag enumDef={StorageConnectivity} value={value} />
          {value === 'unhealthy' && (
            <Tooltip title={formatConnectivityTooltip(record)}>
              <CircleAlert
                size={15}
                strokeWidth={1.75}
                aria-label="查看连接异常原因"
                className="shrink-0 cursor-help text-danger"
              />
            </Tooltip>
          )}
        </div>
      ),
    },
    {
      title: '最近测试',
      dataIndex: 'last_test_at',
      width: 152,
      render: (value: string | null) => (
        <span className="text-xs text-fg-2 tabular-nums">{formatDateTime(value)}</span>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: canDelete ? 286 : 240,
      fixed: 'end',
      render: (_, record) => {
        const deleteDisabledReason = getDeleteDisabledReason(record)
        return (
          <div className="-ms-2 flex flex-wrap items-center">
            <Button type="link" size="small" onClick={() => onView(record)}>
              详情
            </Button>
            <Button type="link" size="small" onClick={() => onEdit(record)}>
              编辑
            </Button>
            <Button
              type="link"
              size="small"
              loading={testingId === record.id}
              onClick={() => onTest(record)}
            >
              测试连接
            </Button>
            <Button
              type="link"
              size="small"
              danger={record.state === 'enabled'}
              loading={togglingId === record.id}
              onClick={() => onToggleState(record)}
            >
              {record.state === 'enabled' ? '停用' : '启用'}
            </Button>
            {canDelete &&
              (deleteDisabledReason ? (
                <Tooltip title={deleteDisabledReason}>
                  <span>
                    <Button type="link" size="small" danger disabled>
                      删除
                    </Button>
                  </span>
                </Tooltip>
              ) : (
                <Button
                  type="link"
                  size="small"
                  danger
                  loading={deletingId === record.id}
                  onClick={() => onDelete(record)}
                >
                  删除
                </Button>
              ))}
          </div>
        )
      },
    },
  ]

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-card shadow-card">
      <Table<StorageSourceRecord>
        rowKey="id"
        columns={columns}
        dataSource={data}
        loading={loading}
        pagination={{ ...pagination, className: 'px-4' }}
        scroll={{ x: canDelete ? 1498 : 1452 }}
      />
    </div>
  )
}
