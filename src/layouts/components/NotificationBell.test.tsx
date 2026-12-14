import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MessageItem, MessageListItem } from '@/api/messages'
import * as messagesApi from '@/api/messages'
import * as http from '@/lib/http'
import { NotificationBell } from './NotificationBell'

const mockNavigate = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => mockNavigate,
  Link: ({
    children,
    to,
    onClick,
    className,
  }: {
    children: ReactNode
    to: string
    onClick?: () => void
    className?: string
  }) => (
    <a href={to} onClick={onClick} className={className}>
      {children}
    </a>
  ),
}))

/** 构造测试用站内信条目 */
const makeMessage = (id: number, overrides: Partial<MessageListItem> = {}): MessageListItem => ({
  message_id: id,
  title: `测试消息 #${id}`,
  category: 'task_notice',
  category_label: '任务通知',
  level: id % 3 === 0 ? 'urgent' : id % 2 === 0 ? 'important' : 'notice',
  level_label: id % 3 === 0 ? '紧急' : id % 2 === 0 ? '重要' : '提示',
  source: 'alert',
  source_label: '告警通知',
  object_type: 'task',
  object_id: id,
  object_code: `T-${id}`,
  object_name: `任务 ${id}`,
  record_id: null,
  notification_id: null,
  is_read: id > 3,
  read_at: id > 3 ? '2026-12-14T08:00:00+08:00' : null,
  created_at: '2026-12-14T09:00:00+08:00',
  ...overrides,
})

const PAGE_1_ITEMS = Array.from({ length: 10 }, (_, idx) => makeMessage(idx + 1))
const PAGE_2_ITEMS = [makeMessage(10), makeMessage(11), makeMessage(12)] // 刻意包含重复 ID 10 测试去重

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })

  globalThis.ResizeObserver = class ResizeObserver {
    observe = vi.fn()
    unobserve = vi.fn()
    disconnect = vi.fn()
  }
})

beforeEach(() => {
  vi.restoreAllMocks()
  mockNavigate.mockReset()
})

const renderBell = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <App>
        <NotificationBell />
      </App>
    </QueryClientProvider>,
  )
}

describe('NotificationBell', () => {
  it('展示未读数量并在滚动到底部时自动请求下一页分页并去重', async () => {
    const getJsonSpy = vi
      .spyOn(http, 'getJson')
      .mockImplementation(async (url, _schema, params) => {
        if (url === 'v1/messages/unread-count') {
          return { count: 3 }
        }
        if (url === 'v1/messages') {
          const page = Number(params?.page ?? 1)
          const unreadOnly = Boolean(params?.unread_only)
          if (unreadOnly) {
            return {
              items: PAGE_1_ITEMS.filter((item) => !item.is_read),
              total: 3,
              page: 1,
              size: 10,
            }
          }
          return page === 1
            ? { items: PAGE_1_ITEMS, total: 12, page: 1, size: 10 }
            : { items: PAGE_2_ITEMS, total: 12, page: 2, size: 10 }
        }
        if (url === 'v1/messages/1') {
          const detail: MessageItem = {
            ...PAGE_1_ITEMS[0],
            content: '第一条消息的详细正文内容',
          }
          return detail
        }
        throw new Error(`Unexpected url: ${url}`)
      })

    const markReadSpy = vi.spyOn(messagesApi, 'markMessagesRead').mockResolvedValue({ count: 1 })
    const user = userEvent.setup()
    renderBell()

    // 未读角标渲染
    const bellButton = await screen.findByRole('button', { name: '消息通知，3 条未读' })
    expect(bellButton).toBeInTheDocument()

    // 打开弹出层并加载第 1 页
    await user.click(bellButton)
    expect(await screen.findByText('测试消息 #1')).toBeInTheDocument()
    expect(screen.getByText('向下滚动加载更多')).toBeInTheDocument()

    // 模拟滚动到底部，触发第 2 页加载
    const scrollContainer = screen.getByTestId('notification-scroll-container')
    Object.defineProperty(scrollContainer, 'scrollHeight', { value: 600, configurable: true })
    Object.defineProperty(scrollContainer, 'clientHeight', { value: 300, configurable: true })
    Object.defineProperty(scrollContainer, 'scrollTop', {
      value: 280,
      writable: true,
      configurable: true,
    })
    fireEvent.scroll(scrollContainer)

    expect(await screen.findByText('测试消息 #11')).toBeInTheDocument()
    expect(screen.getByText('测试消息 #12')).toBeInTheDocument()
    // 重复的 #10 只渲染一次
    expect(screen.getAllByText('测试消息 #10')).toHaveLength(1)
    expect(screen.getByText('已加载全部 12 条消息')).toBeInTheDocument()

    // 确认分页请求参数正确
    expect(getJsonSpy).toHaveBeenCalledWith(
      'v1/messages',
      expect.anything(),
      expect.objectContaining({ page: 1, size: 10 }),
    )
    expect(getJsonSpy).toHaveBeenCalledWith(
      'v1/messages',
      expect.anything(),
      expect.objectContaining({ page: 2, size: 10 }),
    )

    // 切换到「未读」筛选
    await user.click(screen.getByText('未读'))
    await waitFor(() => {
      expect(getJsonSpy).toHaveBeenCalledWith(
        'v1/messages',
        expect.anything(),
        expect.objectContaining({ unread_only: true, page: 1, size: 10 }),
      )
    })

    // 点击未读消息打开详情抽屉并自动标记已读
    await user.click(screen.getByRole('button', { name: /测试消息 #1/ }))
    expect(await screen.findByText('第一条消息的详细正文内容')).toBeInTheDocument()
    await waitFor(() => {
      expect(markReadSpy).toHaveBeenCalledWith([1])
    })
  })

  it('支持在顶栏弹出层一键全部已读', async () => {
    vi.spyOn(http, 'getJson').mockImplementation(async (url) => {
      if (url === 'v1/messages/unread-count') return { count: 2 }
      if (url === 'v1/messages') {
        return { items: PAGE_1_ITEMS.slice(0, 2), total: 2, page: 1, size: 10 }
      }
      throw new Error(`Unexpected url: ${url}`)
    })
    const markAllSpy = vi.spyOn(messagesApi, 'markAllMessagesRead').mockResolvedValue({ count: 0 })

    const user = userEvent.setup()
    renderBell()

    const bellButton = await screen.findByRole('button', { name: '消息通知，2 条未读' })
    await user.click(bellButton)

    await user.click(await screen.findByRole('button', { name: /全部已读/ }))
    await waitFor(() => {
      expect(markAllSpy).toHaveBeenCalledTimes(1)
    })
  })
})
