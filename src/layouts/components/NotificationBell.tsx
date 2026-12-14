import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Badge, Button, Empty, Popover, Segmented, Spin } from 'antd'
import type { LucideIcon } from 'lucide-react'
import { Bell, CheckCheck, CircleAlert, CircleX, Info } from 'lucide-react'
import type { UIEvent } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { MessageListItem } from '@/api/messages'
import {
  BELL_PAGE_SIZE,
  messageInfiniteQueryOptions,
  messageUnreadCountQueryOptions,
} from '@/api/messages'
import { EnumTag } from '@/components/EnumTag'
import { AlertLevel } from '@/constants/enums'
import { MessageDetailDrawer } from '@/features/user-service/messages/components/MessageDetailDrawer'
import { useMessageReadActions } from '@/features/user-service/messages/hooks/use-message-read-actions'
import {
  formatMessageObject,
  formatRelativeMessageTime,
} from '@/features/user-service/messages/message-utils'
import { useDrawerState } from '@/hooks/use-drawer-state'
import { EMPTY_TEXT } from '@/lib/format'

/** 顶栏通知筛选范围 */
type BellScope = 'all' | 'unread'

/** 滚动到底部触发加载下一页的像素阈值 */
const SCROLL_BOTTOM_THRESHOLD = 40

/** 消息级别对应的图标与配色 */
const LEVEL_STYLE: Record<MessageListItem['level'], { icon: LucideIcon; className: string }> = {
  urgent: { icon: CircleX, className: 'bg-danger-soft text-danger' },
  important: { icon: CircleAlert, className: 'bg-warning-soft text-warning' },
  notice: { icon: Info, className: 'bg-primary-soft text-primary' },
}

/** 顶栏消息铃铛：展示未读红点与消息列表，支持滚动到底部加载分页、切换只看未读与一键全部已读 */
export const NotificationBell = () => {
  const [open, setOpen] = useState(false)
  const [scope, setScope] = useState<BellScope>('all')
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)
  const detailDrawer = useDrawerState<MessageListItem>()

  const unreadOnly = scope === 'unread'
  const { data: unreadData } = useQuery(messageUnreadCountQueryOptions)
  const unreadCount = unreadData?.count ?? 0

  const {
    data,
    isPending,
    isError,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
    refetch,
  } = useInfiniteQuery(messageInfiniteQueryOptions({ unreadOnly, size: BELL_PAGE_SIZE }, open))

  const { markAllRead } = useMessageReadActions()

  // 合并分页并按 message_id 去重，避免分页期间插入新消息导致重复项
  const items = useMemo(() => {
    const seen = new Set<number>()
    const list: MessageListItem[] = []
    for (const page of data?.pages ?? []) {
      for (const item of page.items) {
        if (!seen.has(item.message_id)) {
          seen.add(item.message_id)
          list.push(item)
        }
      }
    }
    return list
  }, [data?.pages])

  const total = data?.pages[0]?.total ?? 0

  /** 满足条件时拉取下一页 */
  const loadMoreIfNeeded = useCallback(() => {
    if (!open || !hasNextPage || isFetchingNextPage || isFetchNextPageError) return
    void fetchNextPage()
  }, [open, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage])

  // 通过 IntersectionObserver 监听底部哨兵，适配正常滚动与首屏未撑满滚动区的情况
  useEffect(() => {
    if (!open || !hasNextPage || isFetchNextPageError) return
    if (typeof IntersectionObserver === 'undefined') return
    const root = scrollContainerRef.current
    const sentinel = sentinelRef.current
    if (!root || !sentinel) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMoreIfNeeded()
        }
      },
      { root, rootMargin: `0px 0px ${SCROLL_BOTTOM_THRESHOLD}px 0px` },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [open, hasNextPage, isFetchNextPageError, loadMoreIfNeeded, items.length])

  /** 滚动到底部阈值内触发下一页加载 */
  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const { scrollTop, clientHeight, scrollHeight } = event.currentTarget
    if (scrollHeight - scrollTop - clientHeight <= SCROLL_BOTTOM_THRESHOLD) {
      loadMoreIfNeeded()
    }
  }

  /** 切换全部/未读页签时将列表滚动位置归零 */
  const handleScopeChange = (nextScope: BellScope) => {
    setScope(nextScope)
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0
    }
  }

  /** 点击单条消息：收起弹出层并打开消息详情抽屉 */
  const handleSelectItem = (item: MessageListItem) => {
    setOpen(false)
    detailDrawer.show(item)
  }

  const title = (
    <div className="flex items-center justify-between gap-2 pb-1">
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold text-fg">消息通知</span>
        <Segmented<BellScope>
          size="small"
          value={scope}
          onChange={handleScopeChange}
          options={[
            { label: '全部', value: 'all' },
            { label: '未读', value: 'unread' },
          ]}
        />
      </div>
      <Button
        type="link"
        size="small"
        icon={<CheckCheck size={14} strokeWidth={1.75} aria-hidden />}
        disabled={unreadCount === 0}
        loading={markAllRead.isPending}
        onClick={() => markAllRead.mutate()}
        className="px-1!"
      >
        全部已读
      </Button>
    </div>
  )

  const content = (
    <div className="-mx-1 w-96">
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        data-testid="notification-scroll-container"
        className="max-h-96 overflow-y-auto overscroll-contain"
      >
        {isPending ? (
          <div className="flex items-center justify-center py-10">
            <Spin />
          </div>
        ) : isError && items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-8 text-xs text-fg-3">
            <span>加载消息失败</span>
            <Button size="small" onClick={() => void refetch()}>
              重试
            </Button>
          </div>
        ) : items.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={unreadOnly ? '暂无未读消息' : '暂无消息'}
          />
        ) : (
          <>
            <ul role="list" className="m-0 list-none p-0">
              {items.map((item) => {
                const { icon: Icon, className } = LEVEL_STYLE[item.level]
                const objectText = formatMessageObject(item)
                return (
                  <li key={item.message_id} className="border-b border-line/60 last:border-b-0">
                    <button
                      type="button"
                      onClick={() => handleSelectItem(item)}
                      className={`flex w-full cursor-pointer items-start gap-3 rounded-lg p-2.5 text-left transition-colors hover:bg-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${
                        item.is_read ? 'opacity-80' : 'bg-primary-soft/25'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full ${className}`}
                      >
                        <Icon size={16} strokeWidth={1.75} aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {!item.is_read && (
                            <span
                              aria-hidden
                              className="size-1.5 shrink-0 rounded-full bg-primary"
                            />
                          )}
                          <span
                            className={`min-w-0 flex-1 truncate text-[13px] leading-5 ${
                              item.is_read ? 'font-normal text-fg-2' : 'font-medium text-fg'
                            }`}
                          >
                            {item.title}
                          </span>
                          <span className="shrink-0">
                            <EnumTag enumDef={AlertLevel} value={item.level} />
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-fg-3">
                          <span className="shrink-0">{item.category_label}</span>
                          {objectText !== EMPTY_TEXT && (
                            <>
                              <span aria-hidden>·</span>
                              <span className="min-w-0 truncate">{objectText}</span>
                            </>
                          )}
                          <span aria-hidden>·</span>
                          <span className="shrink-0 tabular-nums">
                            {formatRelativeMessageTime(item.created_at)}
                          </span>
                        </div>
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>

            <div ref={sentinelRef} className="py-2 text-center text-xs text-fg-3">
              {isFetchingNextPage ? (
                <span className="inline-flex items-center gap-1.5">
                  <Spin size="small" />
                  <span>正在加载更多…</span>
                </span>
              ) : isFetchNextPageError ? (
                <span className="inline-flex items-center gap-2">
                  <span>加载更多失败</span>
                  <Button
                    type="link"
                    size="small"
                    className="h-auto! p-0! text-xs!"
                    onClick={() => void fetchNextPage()}
                  >
                    重试
                  </Button>
                </span>
              ) : hasNextPage ? (
                <span>向下滚动加载更多</span>
              ) : (
                <span>已加载全部 {total} 条消息</span>
              )}
            </div>
          </>
        )}
      </div>

      <div className="mt-1 flex items-center justify-between border-t border-line px-1 pt-2.5 text-xs">
        <span className="text-fg-3">
          {unreadCount > 0 ? `未读 ${unreadCount} 条` : '暂无未读消息'}
        </span>
        <Link
          to="/user-service/messages"
          onClick={() => setOpen(false)}
          className="text-[13px] text-primary!"
        >
          查看全部消息
        </Link>
      </div>
    </div>
  )

  return (
    <>
      <Popover
        trigger="click"
        placement="bottomRight"
        open={open}
        onOpenChange={setOpen}
        title={title}
        content={content}
      >
        <Badge count={unreadCount} overflowCount={99} size="small" offset={[-6, 6]}>
          <Button
            type="text"
            aria-label={unreadCount > 0 ? `消息通知，${unreadCount} 条未读` : '消息通知'}
            icon={<Bell size={18} strokeWidth={1.75} aria-hidden />}
            className="text-fg-2!"
          />
        </Badge>
      </Popover>

      <MessageDetailDrawer
        open={detailDrawer.open}
        message={detailDrawer.record}
        onClose={detailDrawer.close}
      />
    </>
  )
}
