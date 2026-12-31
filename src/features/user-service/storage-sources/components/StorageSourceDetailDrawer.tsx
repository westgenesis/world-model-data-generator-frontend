import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Descriptions, Drawer, Skeleton, Tag, Tooltip } from 'antd'
import { Pencil, PlugZap, Trash2 } from 'lucide-react'
import type { StorageSourceRecord } from '@/api/storage-sources'
import { storageSourceDetailQueryOptions } from '@/api/storage-sources'
import { EnumTag } from '@/components/EnumTag'
import {
  EnabledState,
  StorageAuthType,
  StorageConnectivity,
  StorageSourceType,
  StorageTestStage,
} from '@/constants/enums'
import { EMPTY_TEXT, formatDateTime } from '@/lib/format'

interface StorageSourceDetailDrawerProps {
  /** 是否打开 */
  open: boolean
  /** 列表页选中的存储源记录（用于即时渲染并作为详情回退） */
  source?: StorageSourceRecord
  /** 是否正在执行连通性测试 */
  testing?: boolean
  /** 是否正在执行删除 */
  deleting?: boolean
  /** 当前用户是否具备删除权限 */
  canDelete?: boolean
  /** 关闭回调 */
  onClose: () => void
  /** 点击编辑 */
  onEdit: (source: StorageSourceRecord) => void
  /** 点击测试连接 */
  onTest: (source: StorageSourceRecord) => void
  /** 点击删除 */
  onDelete?: (source: StorageSourceRecord) => void
}

/**
 * 存储源详情抽屉（接口：GET /v1/storage-sources/{source_id}）
 * @param props - 抽屉状态、当前存储源与操作回调
 */
export const StorageSourceDetailDrawer = ({
  open,
  source,
  testing,
  deleting,
  canDelete = false,
  onClose,
  onEdit,
  onTest,
  onDelete,
}: StorageSourceDetailDrawerProps) => {
  const sourceId = source?.id
  const { data: detail, isPending } = useQuery({
    ...storageSourceDetailQueryOptions(sourceId ?? 0),
    enabled: open && Boolean(sourceId),
    placeholderData: source,
  })

  const record = detail ?? source

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size={620}
      destroyOnHidden
      title={
        record ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate">{record.name}</span>
            {record.is_default && (
              <Tag variant="filled" color="processing" className="me-0">
                默认存储源
              </Tag>
            )}
          </div>
        ) : (
          '存储源详情'
        )
      }
      extra={
        record && (
          <div className="flex items-center gap-2">
            <Button
              size="small"
              icon={<PlugZap size={14} strokeWidth={1.75} />}
              loading={testing}
              onClick={() => onTest(record)}
            >
              测试连接
            </Button>
            <Button
              size="small"
              type="primary"
              icon={<Pencil size={14} strokeWidth={1.75} />}
              onClick={() => {
                onClose()
                onEdit(record)
              }}
            >
              编辑
            </Button>
            {canDelete &&
              onDelete &&
              (record.is_default || record.state === 'enabled' ? (
                <Tooltip
                  title={
                    record.is_default
                      ? '默认存储源不可删除，请先切换默认源'
                      : '请先停用该存储源后再删除'
                  }
                >
                  <span>
                    <Button
                      size="small"
                      danger
                      disabled
                      icon={<Trash2 size={14} strokeWidth={1.75} />}
                    >
                      删除
                    </Button>
                  </span>
                </Tooltip>
              ) : (
                <Button
                  size="small"
                  danger
                  loading={deleting}
                  icon={<Trash2 size={14} strokeWidth={1.75} />}
                  onClick={() => onDelete(record)}
                >
                  删除
                </Button>
              ))}
          </div>
        )
      }
    >
      {!record && isPending ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : record ? (
        <div className="space-y-5">
          <div className="rounded-xl border border-line bg-sunken/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-medium text-fg">最近连通性状态</div>
              <EnumTag enumDef={StorageConnectivity} value={record.connectivity_status} />
            </div>

            <div className="mt-2 grid grid-cols-1 gap-1.5 text-xs text-fg-2 sm:grid-cols-2">
              <div>
                最近测试时间：
                <span className="text-fg tabular-nums">{formatDateTime(record.last_test_at)}</span>
              </div>
              <div>
                失败环节：
                <span className="text-fg">
                  {record.last_test_stage
                    ? StorageTestStage.getLabel(record.last_test_stage)
                    : EMPTY_TEXT}
                </span>
              </div>
            </div>

            {record.connectivity_status === 'unhealthy' && record.last_test_message && (
              <Alert type="error" showIcon className="mt-3!" title={record.last_test_message} />
            )}

            {record.connectivity_status === 'untested' && (
              <div className="mt-2 text-xs text-fg-3">
                尚未执行过连通性测试，未测试通过前不会出现在数据接入任务的可选列表中。
              </div>
            )}
          </div>

          <Descriptions
            column={2}
            size="small"
            bordered
            items={[
              {
                key: 'id',
                label: '存储源 ID',
                children: <span className="font-mono tabular-nums">{record.id}</span>,
              },
              {
                key: 'state',
                label: '启用状态',
                children: <EnumTag enumDef={EnabledState} value={record.state} />,
              },
              {
                key: 'type',
                label: '存储源类型',
                children: <EnumTag enumDef={StorageSourceType} value={record.type} />,
              },
              {
                key: 'region',
                label: '存储区域',
                children: record.region ? (
                  <span className="font-mono text-xs">{record.region}</span>
                ) : (
                  <span className="text-fg-3">{EMPTY_TEXT}</span>
                ),
              },
              {
                key: 'endpoint_url',
                label: '接入地址',
                span: 2,
                children: (
                  <span className="font-mono text-xs break-all text-fg">{record.endpoint_url}</span>
                ),
              },
              {
                key: 'default_bucket',
                label: '默认存储桶',
                span: 2,
                children: <span className="font-mono text-xs">{record.default_bucket}</span>,
              },
              {
                key: 'auth_type',
                label: '鉴权方式',
                children: <EnumTag enumDef={StorageAuthType} value={record.auth_type} />,
              },
              {
                key: 'has_secret_key',
                label: '密钥状态',
                children:
                  record.auth_type === 'anonymous' ? (
                    <span className="text-fg-3">无需密钥</span>
                  ) : record.has_secret_key ? (
                    <Tag variant="filled" color="success" className="me-0">
                      已保存 Secret Key
                    </Tag>
                  ) : (
                    <Tag variant="filled" color="warning" className="me-0">
                      未配置 Secret Key
                    </Tag>
                  ),
              },
              {
                key: 'access_key_id',
                label: 'Access Key ID',
                span: 2,
                children: record.access_key_id ? (
                  <span className="font-mono text-xs break-all">{record.access_key_id}</span>
                ) : (
                  <span className="text-fg-3">{EMPTY_TEXT}</span>
                ),
              },
              {
                key: 'description',
                label: '用途说明',
                span: 2,
                children: record.description || <span className="text-fg-3">{EMPTY_TEXT}</span>,
              },
              {
                key: 'created_at',
                label: '创建时间',
                children: (
                  <span className="text-xs tabular-nums">{formatDateTime(record.created_at)}</span>
                ),
              },
              {
                key: 'updated_at',
                label: '更新时间',
                children: (
                  <span className="text-xs tabular-nums">{formatDateTime(record.updated_at)}</span>
                ),
              },
            ]}
          />
        </div>
      ) : null}
    </Drawer>
  )
}
