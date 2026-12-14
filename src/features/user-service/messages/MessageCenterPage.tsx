import { useQuery } from '@tanstack/react-query'
import { Button, Input, Select } from 'antd'
import { CheckCheck } from 'lucide-react'
import { useState } from 'react'
import type { MessageListItem, MessageListParams } from '@/api/messages'
import { messageListQueryOptions, messageStatisticsQueryOptions } from '@/api/messages'
import { FilterBar, FilterField } from '@/components/FilterBar'
import { PageHeader } from '@/components/PageHeader'
import type {
  AlertLevel as AlertLevelValue,
  MessageCategory as MessageCategoryValue,
  MessageSource as MessageSourceValue,
  MessageStatus as MessageStatusValue,
} from '@/constants/enums'
import { AlertLevel, MessageCategory, MessageSource, MessageStatus } from '@/constants/enums'
import { useDrawerState } from '@/hooks/use-drawer-state'
import { useListParams } from '@/hooks/use-list-params'
import { MessageDetailDrawer } from './components/MessageDetailDrawer'
import { MessageStats } from './components/MessageStats'
import { MessageTable } from './components/MessageTable'
import { useMessageReadActions } from './hooks/use-message-read-actions'

/** 消息中心筛选条件 */
interface MessageFilters {
  category?: MessageCategoryValue
  level?: AlertLevelValue
  status?: MessageStatusValue
  source?: MessageSourceValue
  keyword: string
}

/** 筛选条件初始值 */
const createInitialFilters = (): MessageFilters => ({
  keyword: '',
})

/** 消息中心页面（接口：/v1/messages，参考 docs/原型/M1用户服务管理_原型.html） */
export const MessageCenterPage = () => {
  const { filters, setFilter, submit, reset, params, getPagination } =
    useListParams<MessageFilters>(createInitialFilters(), { manualSearch: true })

  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [markingId, setMarkingId] = useState<number | null>(null)
  const detailDrawer = useDrawerState<MessageListItem>()

  const listParams: MessageListParams = {
    category: params.category,
    level: params.level,
    status: params.status,
    source: params.source,
    keyword: params.keyword.trim() || undefined,
    page: params.page,
    pageSize: params.pageSize,
  }

  const { data, isFetching } = useQuery(messageListQueryOptions(listParams))
  const { data: stats } = useQuery(messageStatisticsQueryOptions)

  const { markRead, markAllRead, confirmMarkAllRead } = useMessageReadActions({
    onMarkedRead: (ids) => {
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)))
    },
    onMarkedAllRead: () => {
      setSelectedIds([])
    },
  })

  /** 提交筛选时清空旧页勾选 */
  const handleSearch = () => {
    setSelectedIds([])
    submit()
  }

  /** 重置筛选时清空勾选 */
  const handleReset = () => {
    setSelectedIds([])
    reset()
  }

  /** 单条标记已读 */
  const handleMarkSingleRead = (item: MessageListItem) => {
    setMarkingId(item.message_id)
    markRead.mutate([item.message_id], {
      onSettled: () => setMarkingId(null),
    })
  }

  /** 批量标记已读 */
  const handleBatchMarkRead = (ids: number[]) => {
    if (ids.length === 0) return
    markRead.mutate(ids)
  }

  const pagination = getPagination(data?.total)
  const tablePagination = {
    ...pagination,
    onChange: (current: number, size: number) => {
      setSelectedIds([])
      pagination.onChange?.(current, size)
    },
  }

  const unreadCount = stats?.unread ?? 0

  return (
    <>
      <PageHeader
        title="消息中心"
        description="站内消息的统一汇总，查看和处置系统通知与告警，点击消息可查看详情并直达关联对象。"
        extra={
          <Button
            type="primary"
            icon={<CheckCheck size={16} strokeWidth={1.75} aria-hidden />}
            disabled={unreadCount === 0}
            loading={markAllRead.isPending}
            onClick={() => confirmMarkAllRead(unreadCount)}
          >
            全部标记已读
          </Button>
        }
      />

      <MessageStats />

      <FilterBar onSearch={handleSearch} onReset={handleReset}>
        <FilterField label="分类">
          <Select
            className="w-36"
            placeholder="全部"
            allowClear
            value={filters.category}
            onChange={(value) => setFilter('category', value)}
            options={MessageCategory.options}
          />
        </FilterField>
        <FilterField label="级别">
          <Select
            className="w-28"
            placeholder="全部"
            allowClear
            value={filters.level}
            onChange={(value) => setFilter('level', value)}
            options={AlertLevel.options}
          />
        </FilterField>
        <FilterField label="状态">
          <Select
            className="w-28"
            placeholder="全部"
            allowClear
            value={filters.status}
            onChange={(value) => setFilter('status', value)}
            options={MessageStatus.options}
          />
        </FilterField>
        <FilterField label="来源">
          <Select
            className="w-32"
            placeholder="全部"
            allowClear
            value={filters.source}
            onChange={(value) => setFilter('source', value)}
            options={MessageSource.options}
          />
        </FilterField>
        <FilterField label="关键词">
          <Input
            className="w-56"
            placeholder="标题 / 正文 / 关联对象"
            allowClear
            value={filters.keyword}
            onChange={(e) => setFilter('keyword', e.target.value)}
            onPressEnter={handleSearch}
          />
        </FilterField>
      </FilterBar>

      <MessageTable
        data={data?.items ?? []}
        loading={isFetching}
        pagination={tablePagination}
        selectedIds={selectedIds}
        onSelectedIdsChange={setSelectedIds}
        onView={detailDrawer.show}
        onMarkRead={handleMarkSingleRead}
        onBatchMarkRead={handleBatchMarkRead}
        markingId={markingId}
        batchMarking={markRead.isPending && markingId === null}
      />

      <MessageDetailDrawer
        open={detailDrawer.open}
        message={detailDrawer.record}
        onClose={detailDrawer.close}
        onMarkedRead={(ids) => setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)))}
      />
    </>
  )
}
