import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { envelope, pagedSchema } from '@/api/common'
import type { MessageItem, MessageListItem, MessageStatistics } from '@/api/messages'
import * as messagesApi from '@/api/messages'
import {
  MESSAGES_QUERY_KEY,
  messageCountSchema,
  messageItemSchema,
  messageListItemSchema,
  messageStatisticsSchema,
} from '@/api/messages'
import * as http from '@/lib/http'
import { MessageCenterPage } from './MessageCenterPage'

const mockNavigate = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => mockNavigate,
}))

const MOCK_STATISTICS: MessageStatistics = {
  total: 32,
  unread: 5,
  today: 4,
  urgent: 2,
  important: 7,
  retention_days: 90,
}

const MOCK_MESSAGES: MessageListItem[] = [
  {
    message_id: 101,
    title: '检测到 3 次越权访问尝试',
    category: 'security_alert',
    category_label: '安全告警',
    level: 'urgent',
    level_label: '紧急',
    source: 'alert',
    source_label: '告警通知',
    object_type: 'user',
    object_id: 42,
    object_code: 'U-0042',
    object_name: '赵工',
    record_id: 8801,
    notification_id: 9901,
    is_read: false,
    read_at: null,
    created_at: '2026-12-14T09:30:00+08:00',
  },
  {
    message_id: 102,
    title: '生成任务 T-20261214-07 执行失败',
    category: 'task_notice',
    category_label: '任务通知',
    level: 'important',
    level_label: '重要',
    source: 'alert',
    source_label: '告警通知',
    object_type: 'project',
    object_id: 12,
    object_code: 'PRJ-12',
    object_name: '雨天场景数据生产',
    record_id: 8802,
    notification_id: null,
    is_read: false,
    read_at: null,
    created_at: '2026-12-14T08:15:00+08:00',
  },
  {
    message_id: 103,
    title: '系统将于本周末例行维护',
    category: 'system_notice',
    category_label: '系统公告',
    level: 'notice',
    level_label: '提示',
    source: 'system',
    source_label: '系统消息',
    object_type: 'system',
    object_id: null,
    object_code: null,
    object_name: null,
    record_id: null,
    notification_id: null,
    is_read: true,
    read_at: '2026-12-13T18:00:00+08:00',
    created_at: '2026-12-13T16:00:00+08:00',
  },
]

const MOCK_DETAIL_101: MessageItem = {
  ...MOCK_MESSAGES[0],
  content: '检测到账号 zhao.gong 连续 3 次访问未授权数据集，系统已自动拦截。',
}

const MOCK_DETAIL_103: MessageItem = {
  ...MOCK_MESSAGES[2],
  content: '系统将于周日 02:00-04:00 进行例行维护，请提前保存工作。',
}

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
  vi.spyOn(http, 'getJson').mockImplementation(async (url) => {
    if (url === 'v1/messages/statistics') return MOCK_STATISTICS
    if (url === 'v1/messages') {
      return { items: MOCK_MESSAGES, total: MOCK_MESSAGES.length, page: 1, size: 20 }
    }
    if (url === 'v1/messages/101') return MOCK_DETAIL_101
    if (url === 'v1/messages/103') return MOCK_DETAIL_103
    throw new Error(`Unexpected url: ${url}`)
  })
})

const createQueryClient = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  queryClient.setQueryData([...MESSAGES_QUERY_KEY, 'statistics'], MOCK_STATISTICS)
  queryClient.setQueryData(
    [
      ...MESSAGES_QUERY_KEY,
      'list',
      {
        category: undefined,
        level: undefined,
        status: undefined,
        source: undefined,
        keyword: undefined,
        page: 1,
        pageSize: 20,
      },
    ],
    {
      items: MOCK_MESSAGES,
      total: MOCK_MESSAGES.length,
      page: 1,
      size: 20,
    },
  )
  queryClient.setQueryData([...MESSAGES_QUERY_KEY, 'detail', 101], MOCK_DETAIL_101)
  queryClient.setQueryData([...MESSAGES_QUERY_KEY, 'detail', 103], MOCK_DETAIL_103)
  return queryClient
}

const renderPage = () => {
  const queryClient = createQueryClient()
  return render(
    <QueryClientProvider client={queryClient}>
      <App>
        <MessageCenterPage />
      </App>
    </QueryClientProvider>,
  )
}

describe('MessageCenterPage', () => {
  it('可正确解析站内信统计、分页列表、详情与已读结果响应结构', () => {
    expect(
      envelope(messageStatisticsSchema).parse({ data: MOCK_STATISTICS, request_id: 'req-1' }),
    ).toEqual(MOCK_STATISTICS)

    expect(
      envelope(pagedSchema(messageListItemSchema)).parse({
        data: { items: MOCK_MESSAGES, total: 3, page: 1, size: 20 },
        request_id: 'req-2',
      }),
    ).toEqual({ items: MOCK_MESSAGES, total: 3, page: 1, size: 20 })

    expect(
      envelope(messageItemSchema).parse({ data: MOCK_DETAIL_101, request_id: 'req-3' }),
    ).toEqual(MOCK_DETAIL_101)

    expect(envelope(messageCountSchema).parse({ data: { count: 2 }, request_id: 'req-4' })).toEqual(
      { count: 2 },
    )
  })

  it('渲染统计卡片与消息表格，并禁用已读消息的批量勾选', () => {
    renderPage()

    expect(screen.getByRole('heading', { name: '消息中心' })).toBeInTheDocument()
    expect(screen.getByText('消息总数')).toBeInTheDocument()
    expect(screen.getByText('未读消息')).toBeInTheDocument()
    expect(screen.getByText('消息保留期')).toBeInTheDocument()
    expect(screen.getByText('到期自动清理')).toBeInTheDocument()

    expect(screen.getByText('检测到 3 次越权访问尝试')).toBeInTheDocument()
    expect(screen.getByText('用户 · 赵工（U-0042）')).toBeInTheDocument()
    expect(screen.getByText('项目 · 雨天场景数据生产（PRJ-12）')).toBeInTheDocument()

    const unreadCheckbox = screen.getByRole('checkbox', {
      name: '选择消息 检测到 3 次越权访问尝试',
    })
    const readCheckbox = screen.getByRole('checkbox', {
      name: '选择消息 系统将于本周末例行维护',
    })
    expect(unreadCheckbox).not.toBeDisabled()
    expect(readCheckbox).toBeDisabled()
  })

  it('查看未读消息详情时展示正文、自动静默标记已读并支持直达关联对象', async () => {
    const markReadSpy = vi.spyOn(messagesApi, 'markMessagesRead').mockResolvedValue({ count: 1 })
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: '查看 检测到 3 次越权访问尝试' }))

    expect(
      await screen.findByText('检测到账号 zhao.gong 连续 3 次访问未授权数据集，系统已自动拦截。'),
    ).toBeInTheDocument()

    await waitFor(() => {
      expect(markReadSpy).toHaveBeenCalledTimes(1)
      expect(markReadSpy).toHaveBeenCalledWith([101])
    })

    await user.click(screen.getByRole('button', { name: /直达关联对象/ }))
    expect(mockNavigate).toHaveBeenCalledWith({ to: '/user-service/users' })
  })

  it('查看已读消息详情时不重复调用标记已读接口', async () => {
    const markReadSpy = vi.spyOn(messagesApi, 'markMessagesRead').mockResolvedValue({ count: 0 })
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: '查看 系统将于本周末例行维护' }))
    expect(
      await screen.findByText('系统将于周日 02:00-04:00 进行例行维护，请提前保存工作。'),
    ).toBeInTheDocument()
    expect(markReadSpy).not.toHaveBeenCalled()
  })

  it('支持单条标记已读、批量标记已读与全部标记已读', async () => {
    const markReadSpy = vi.spyOn(messagesApi, 'markMessagesRead').mockResolvedValue({ count: 2 })
    const markAllSpy = vi.spyOn(messagesApi, 'markAllMessagesRead').mockResolvedValue({ count: 0 })
    const user = userEvent.setup()
    renderPage()

    // 单条标记已读
    await user.click(screen.getByRole('button', { name: '标记已读 检测到 3 次越权访问尝试' }))
    await waitFor(() => {
      expect(markReadSpy).toHaveBeenCalledWith([101])
    })

    // 勾选两条未读消息并批量标记已读
    await user.click(screen.getByRole('checkbox', { name: '选择消息 检测到 3 次越权访问尝试' }))
    await user.click(
      screen.getByRole('checkbox', { name: '选择消息 生成任务 T-20261214-07 执行失败' }),
    )
    await user.click(screen.getByRole('button', { name: /批量标记已读/ }))
    await waitFor(() => {
      expect(markReadSpy).toHaveBeenCalledWith([101, 102])
    })

    // 全部标记已读（需经弹窗确认）
    await user.click(screen.getByRole('button', { name: /全部标记已读/ }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /全部标记已读/ }))
    await waitFor(() => {
      expect(markAllSpy).toHaveBeenCalledTimes(1)
    })
  })
})
