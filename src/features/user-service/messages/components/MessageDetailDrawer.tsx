import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Alert, Button, Descriptions, Drawer, Skeleton } from 'antd'
import { Check, ExternalLink } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { MessageListItem } from '@/api/messages'
import { messageDetailQueryOptions } from '@/api/messages'
import { EnumTag } from '@/components/EnumTag'
import { AlertLevel, MessageCategory, MessageSource, MessageStatus } from '@/constants/enums'
import { EMPTY_TEXT, formatDateTime } from '@/lib/format'
import { getErrorMessage } from '@/lib/http'
import { useMessageReadActions } from '../hooks/use-message-read-actions'
import { formatMessageObject, resolveMessageObjectLink } from '../message-utils'

interface MessageDetailDrawerProps {
  /** 是否打开抽屉 */
  open: boolean
  /** 当前查看的消息摘要（关闭时保留，避免关闭动画期间闪变） */
  message?: MessageListItem
  /** 关闭抽屉 */
  onClose: () => void
  /** 查看未读消息自动标已读或手动标已读成功后的回调 */
  onMarkedRead?: (ids: number[]) => void
}

/**
 * 站内信详情抽屉：加载完整正文，打开未读消息时自动标记为已读，并支持直达关联对象
 * @param props - 抽屉状态与当前消息
 */
export const MessageDetailDrawer = ({
  open,
  message,
  onClose,
  onMarkedRead,
}: MessageDetailDrawerProps) => {
  const navigate = useNavigate()
  const messageId = message?.message_id
  const { data, isPending, isError, error } = useQuery(messageDetailQueryOptions(messageId, open))
  const { markRead, markReadSilent } = useMessageReadActions({ onMarkedRead })
  const { mutate: markReadSilently } = markReadSilent
  const autoMarkedIdRef = useRef<number | null>(null)

  // 打开未读消息详情时自动静默标记为已读（每个打开会话仅触发一次）
  useEffect(() => {
    if (!open) {
      autoMarkedIdRef.current = null
      return
    }
    if (!message || message.is_read) return
    if (autoMarkedIdRef.current === message.message_id) return
    autoMarkedIdRef.current = message.message_id
    markReadSilently([message.message_id])
  }, [open, message, markReadSilently])

  const detail = data ?? message
  const isRead = detail?.is_read ?? true
  const objectLink = detail ? resolveMessageObjectLink(detail) : null

  /** 跳转到关联对象对应页面 */
  const handleNavigateObject = () => {
    if (!objectLink) return
    onClose()
    if (objectLink.to === '/user-service/projects/$projectId') {
      void navigate({ to: objectLink.to, params: objectLink.params })
      return
    }
    void navigate({ to: objectLink.to })
  }

  return (
    <Drawer
      open={open}
      title="消息详情"
      size={560}
      destroyOnHidden
      onClose={onClose}
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {detail && !isRead && (
            <Button
              icon={<Check size={15} strokeWidth={1.75} aria-hidden />}
              loading={markRead.isPending}
              onClick={() => markRead.mutate([detail.message_id])}
            >
              标记已读
            </Button>
          )}
          {objectLink && (
            <Button
              type="primary"
              icon={<ExternalLink size={15} strokeWidth={1.75} aria-hidden />}
              onClick={handleNavigateObject}
            >
              直达关联对象
            </Button>
          )}
          <Button onClick={onClose}>关闭</Button>
        </div>
      }
    >
      {isError ? (
        <Alert type="error" showIcon title={getErrorMessage(error, '加载消息详情失败')} />
      ) : isPending || !data ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : (
        <div className="flex flex-col gap-5">
          <div>
            <h2 className="text-base leading-6 font-semibold text-fg">{data.title}</h2>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <EnumTag enumDef={AlertLevel} value={data.level} />
              <EnumTag enumDef={MessageCategory} value={data.category} />
              <EnumTag enumDef={MessageSource} value={data.source} />
              <EnumTag enumDef={MessageStatus} value={data.is_read ? 'read' : 'unread'} />
            </div>
          </div>

          <Descriptions
            size="small"
            bordered
            column={2}
            items={[
              {
                key: 'created_at',
                label: '发送时间',
                children: (
                  <span className="tabular-nums">
                    {formatDateTime(data.created_at, 'YYYY-MM-DD HH:mm:ss')}
                  </span>
                ),
              },
              {
                key: 'read_at',
                label: '阅读时间',
                children: (
                  <span className="tabular-nums">
                    {data.read_at
                      ? formatDateTime(data.read_at, 'YYYY-MM-DD HH:mm:ss')
                      : EMPTY_TEXT}
                  </span>
                ),
              },
              {
                key: 'category',
                label: '消息分类',
                children: data.category_label || MessageCategory.getLabel(data.category),
              },
              {
                key: 'source',
                label: '消息来源',
                children: data.source_label || MessageSource.getLabel(data.source),
              },
              {
                key: 'object',
                label: '关联对象',
                span: 2,
                children: formatMessageObject(data),
              },
              ...(data.record_id !== null
                ? [
                    {
                      key: 'record_id',
                      label: '告警记录 ID',
                      children: <span className="font-mono">{data.record_id}</span>,
                    },
                  ]
                : []),
              ...(data.notification_id !== null
                ? [
                    {
                      key: 'notification_id',
                      label: '通知投递 ID',
                      children: <span className="font-mono">{data.notification_id}</span>,
                    },
                  ]
                : []),
            ]}
          />

          <section>
            <h3 className="mb-2 text-[13px] font-semibold text-fg">消息内容</h3>
            <div className="rounded-lg border border-line bg-sunken p-4 text-[13px] leading-6 break-words whitespace-pre-wrap text-fg-2">
              {data.content || EMPTY_TEXT}
            </div>
          </section>
        </div>
      )}
    </Drawer>
  )
}
