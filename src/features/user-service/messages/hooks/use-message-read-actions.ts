import { App } from 'antd'
import type { MessageCountResult } from '@/api/messages'
import {
  markAllMessagesRead,
  markMessagesRead,
  MAX_MARK_READ_BATCH,
  MESSAGES_QUERY_KEY,
} from '@/api/messages'
import { useActionMutation } from '@/hooks/use-action-mutation'

interface UseMessageReadActionsOptions {
  /** 单条或批量标记已读成功后的额外回调（如清空勾选） */
  onMarkedRead?: (ids: number[]) => void
  /** 全部标记已读成功后的额外回调 */
  onMarkedAllRead?: () => void
}

/**
 * 按后端单次上限（200 条）分批调用标记已读接口，避免超长数组触发 422
 * @param ids - 待标记的消息 ID 列表
 * @returns 累计影响行数
 */
const markMessagesReadInChunks = async (ids: number[]): Promise<MessageCountResult> => {
  let count = 0
  for (let i = 0; i < ids.length; i += MAX_MARK_READ_BATCH) {
    const chunk = ids.slice(i, i + MAX_MARK_READ_BATCH)
    const res = await markMessagesRead(chunk)
    count += res.count
  }
  return { count }
}

/**
 * 站内信已读写操作封装：提供单条/批量已读、静默已读（查看详情时）和全部已读
 * @param options - 成功回调配置
 */
export const useMessageReadActions = ({
  onMarkedRead,
  onMarkedAllRead,
}: UseMessageReadActionsOptions = {}) => {
  const { modal } = App.useApp()

  const markRead = useActionMutation<number[], MessageCountResult>({
    mutationFn: markMessagesReadInChunks,
    successMessage: (res) =>
      res.count > 0 ? `已标记 ${res.count} 条消息为已读` : '选中消息已处于已读状态',
    invalidateKeys: [[...MESSAGES_QUERY_KEY]],
    onSuccess: (_, ids) => onMarkedRead?.(ids),
  })

  const markReadSilent = useActionMutation<number[], MessageCountResult>({
    mutationFn: markMessagesReadInChunks,
    successMessage: false,
    invalidateKeys: [[...MESSAGES_QUERY_KEY]],
    onSuccess: (_, ids) => onMarkedRead?.(ids),
  })

  const markAllRead = useActionMutation<void, MessageCountResult>({
    mutationFn: markAllMessagesRead,
    successMessage: '已将全部未读消息标记为已读',
    invalidateKeys: [[...MESSAGES_QUERY_KEY]],
    onSuccess: () => onMarkedAllRead?.(),
  })

  /**
   * 弹窗二次确认后执行全部标记已读
   * @param unreadCount - 当前未读数，用于提示文案
   */
  const confirmMarkAllRead = (unreadCount?: number) => {
    modal.confirm({
      title: '确认全部标记已读？',
      content:
        unreadCount && unreadCount > 0
          ? `当前共有 ${unreadCount} 条未读消息，确认后将全部更新为已读状态。`
          : '确认将当前所有未读消息更新为已读状态？',
      okText: '全部标记已读',
      cancelText: '取消',
      onOk: () => markAllRead.mutateAsync(),
    })
  }

  return {
    markRead,
    markReadSilent,
    markAllRead,
    confirmMarkAllRead,
  }
}
