import { useQuery } from '@tanstack/react-query'
import type { DescriptionsProps } from 'antd'
import { Alert, Button, Descriptions, Drawer, Skeleton, Tag } from 'antd'
import { useMemo } from 'react'
import type { AlertRecordItem, AlertRecordListItem } from '@/api/alerts'
import { alertRecordDetailQueryOptions, alertRecordNotificationsQueryOptions } from '@/api/alerts'
import { EnumTag } from '@/components/EnumTag'
import { AlertHandling, AlertLevel, AlertRecordStatus, MessageCategory } from '@/constants/enums'
import { EMPTY_TEXT, formatDateTime } from '@/lib/format'
import { getErrorMessage } from '@/lib/http'
import { AlertRecordNotificationsSection } from './AlertRecordNotificationsSection'

interface AlertRecordDetailDrawerProps {
  /** 是否打开 */
  open: boolean
  /** 列表选中的告警记录（用于即时预览及取 record_id） */
  record?: AlertRecordListItem
  /** 告警类型编码 → 中文名称映射 */
  typeNameMap: ReadonlyMap<string, string>
  /** 项目 ID → 项目名称映射 */
  projectNameMap: ReadonlyMap<number, string>
  /** 关闭抽屉 */
  onClose: () => void
}

/**
 * 格式化关联对象信息（合并名称、编码、类型与 ID）
 * @param detail - 告警记录详情
 */
const formatObjectDetail = (detail: AlertRecordItem): string => {
  const parts: string[] = []
  if (detail.object_name) parts.push(detail.object_name)
  if (detail.object_code && detail.object_code !== detail.object_name) {
    parts.push(`编码 ${detail.object_code}`)
  }
  const typeAndId = [
    detail.object_type,
    detail.object_id !== null ? String(detail.object_id) : null,
  ]
    .filter(Boolean)
    .join(' ')
  if (typeAndId) {
    parts.push(parts.length > 0 ? `（${typeAndId}）` : typeAndId)
  }
  return parts.length > 0 ? parts.join(' ') : EMPTY_TEXT
}

/**
 * 告警记录详情抽屉：展示告警详情（基础信息、正文、处置信息、事件快照）与通知投递明细
 * @param props - 开关状态、目标记录、辅助映射与回调
 */
export const AlertRecordDetailDrawer = ({
  open,
  record,
  typeNameMap,
  projectNameMap,
  onClose,
}: AlertRecordDetailDrawerProps) => {
  const recordId = record?.record_id
  const enabled = open && recordId !== undefined

  const detailQuery = useQuery(alertRecordDetailQueryOptions(recordId, enabled))
  const notificationsQuery = useQuery(alertRecordNotificationsQueryOptions(recordId, enabled))

  const detail = detailQuery.data
  const preview = detail ?? record
  const notifications = useMemo(() => notificationsQuery.data ?? [], [notificationsQuery.data])

  const baseInfoItems: DescriptionsProps['items'] = useMemo(() => {
    if (!detail) return []
    const typeName = typeNameMap.get(detail.type_code)
    const projectLabel =
      detail.project_id !== null
        ? (projectNameMap.get(detail.project_id) ?? String(detail.project_id))
        : EMPTY_TEXT

    return [
      {
        key: 'record_id',
        label: '记录 ID',
        children: <span className="font-mono tabular-nums">{detail.record_id}</span>,
      },
      {
        key: 'category',
        label: '告警分类',
        children: <EnumTag enumDef={MessageCategory} value={detail.category} />,
      },
      {
        key: 'strategy',
        label: '所属策略',
        children: (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <span>{detail.strategy_name || EMPTY_TEXT}</span>
            <Tag variant="filled" className="me-0 font-mono text-xs">
              v{detail.strategy_version}
            </Tag>
            {detail.strategy_id === null && (
              <Tag variant="filled" className="me-0 text-xs">
                策略已删除
              </Tag>
            )}
          </span>
        ),
      },
      {
        key: 'type_code',
        label: '告警类型',
        children: typeName ? (
          <span>
            {typeName} <span className="font-mono text-xs text-fg-3">({detail.type_code})</span>
          </span>
        ) : (
          <span className="font-mono">{detail.type_code}</span>
        ),
      },
      {
        key: 'project',
        label: '所属项目',
        children: projectLabel,
      },
      {
        key: 'object',
        label: '关联对象',
        children: formatObjectDetail(detail),
      },
      {
        key: 'triggered_at',
        label: '触发时间',
        children: (
          <span className="tabular-nums">
            {formatDateTime(detail.triggered_at, 'YYYY-MM-DD HH:mm:ss')}
          </span>
        ),
      },
      {
        key: 'resolved_at',
        label: '恢复时间',
        children: (
          <span className="tabular-nums">
            {formatDateTime(detail.resolved_at, 'YYYY-MM-DD HH:mm:ss')}
          </span>
        ),
      },
      {
        key: 'event_id',
        label: '关联事件 ID',
        children:
          detail.event_id !== null ? (
            <span className="font-mono tabular-nums">{detail.event_id}</span>
          ) : (
            EMPTY_TEXT
          ),
      },
      {
        key: 'rule_id',
        label: '规则 ID',
        children:
          detail.rule_id !== null ? (
            <span className="font-mono tabular-nums">{detail.rule_id}</span>
          ) : (
            EMPTY_TEXT
          ),
      },
      {
        key: 'fingerprint',
        label: '去重指纹',
        span: 2,
        children: <span className="font-mono text-xs break-all">{detail.fingerprint}</span>,
      },
    ]
  }, [detail, projectNameMap, typeNameMap])

  const handlingInfoItems: DescriptionsProps['items'] = useMemo(() => {
    if (!detail) return []
    return [
      {
        key: 'handling',
        label: '处置状态',
        children: <EnumTag enumDef={AlertHandling} value={detail.handling} />,
      },
      {
        key: 'handler',
        label: '处置人',
        children: detail.handler_name || EMPTY_TEXT,
      },
      {
        key: 'handled_at',
        label: '处置时间',
        span: 2,
        children: (
          <span className="tabular-nums">
            {formatDateTime(detail.handled_at, 'YYYY-MM-DD HH:mm:ss')}
          </span>
        ),
      },
      {
        key: 'handling_note',
        label: '处置备注',
        span: 2,
        children: detail.handling_note ? (
          <span className="break-words whitespace-pre-wrap">{detail.handling_note}</span>
        ) : (
          <span className="text-fg-3">{EMPTY_TEXT}</span>
        ),
      },
    ]
  }, [detail])

  const snapshotEntries = detail?.snapshot ? Object.keys(detail.snapshot) : []

  return (
    <Drawer open={enabled} size={920} onClose={onClose} destroyOnHidden title="告警记录详情">
      <div className="space-y-5">
        {preview && (
          <section className="rounded-xl border border-line bg-sunken/50 p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <EnumTag enumDef={AlertLevel} value={preview.level} />
              <EnumTag enumDef={AlertRecordStatus} value={preview.status} />
              <EnumTag enumDef={AlertHandling} value={preview.handling} />
              <EnumTag enumDef={MessageCategory} value={preview.category} />
            </div>
            <h2 className="mt-2.5 text-base font-semibold break-words text-fg">{preview.title}</h2>
            <p className="mt-1.5 text-xs text-fg-3 tabular-nums">
              触发于 {formatDateTime(preview.triggered_at, 'YYYY-MM-DD HH:mm:ss')}
              {detail?.resolved_at && (
                <> · 恢复于 {formatDateTime(detail.resolved_at, 'YYYY-MM-DD HH:mm:ss')}</>
              )}
            </p>
          </section>
        )}

        {detailQuery.isError ? (
          <Alert
            type="error"
            showIcon
            title={getErrorMessage(detailQuery.error, '告警记录详情加载失败')}
            action={
              <Button
                size="small"
                htmlType="button"
                loading={detailQuery.isFetching}
                onClick={() => void detailQuery.refetch()}
              >
                重试
              </Button>
            }
          />
        ) : detailQuery.isPending || !detail ? (
          <div className="rounded-xl border border-line bg-card p-4">
            <Skeleton active paragraph={{ rows: 6 }} />
          </div>
        ) : (
          <>
            <section className="rounded-xl border border-line bg-card p-4">
              <h3 className="mb-2.5 text-[14px] font-semibold text-fg">告警正文</h3>
              <div className="rounded-lg bg-sunken/70 p-3 text-[13px] leading-6 break-words whitespace-pre-wrap text-fg-2">
                {detail.content || EMPTY_TEXT}
              </div>
            </section>

            <section className="rounded-xl border border-line bg-card p-4">
              <h3 className="mb-3 text-[14px] font-semibold text-fg">告警详情</h3>
              <Descriptions size="small" bordered column={2} items={baseInfoItems} />
            </section>

            <section className="rounded-xl border border-line bg-card p-4">
              <h3 className="mb-3 text-[14px] font-semibold text-fg">处置信息</h3>
              <Descriptions size="small" bordered column={2} items={handlingInfoItems} />
            </section>

            <section className="rounded-xl border border-line bg-card p-4">
              <h3 className="mb-2.5 text-[14px] font-semibold text-fg">事件快照</h3>
              {snapshotEntries.length > 0 ? (
                <pre className="max-h-64 overflow-auto rounded-lg bg-sunken p-3 font-mono text-[12px] leading-5 text-fg-2">
                  {JSON.stringify(detail.snapshot, null, 2)}
                </pre>
              ) : (
                <div className="text-[13px] text-fg-3">暂无事件快照</div>
              )}
            </section>
          </>
        )}

        <AlertRecordNotificationsSection
          notifications={notifications}
          loading={notificationsQuery.isPending || notificationsQuery.isFetching}
          isError={notificationsQuery.isError}
          error={notificationsQuery.error}
          onRetry={() => void notificationsQuery.refetch()}
        />
      </div>
    </Drawer>
  )
}
