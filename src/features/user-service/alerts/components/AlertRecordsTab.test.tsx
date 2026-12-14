import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import * as alertRecordsApi from '@/api/alert-records'
import {
  ALERTS_QUERY_KEY,
  alertNotificationItemSchema,
  alertRecordItemSchema,
  alertRecordListItemSchema,
} from '@/api/alerts'
import { envelope, pagedSchema } from '@/api/common'
import { projectOptionsQueryOptions } from '@/api/projects'
import {
  MOCK_ALERT_PROJECT_OPTIONS,
  MOCK_ALERT_RECORD_DETAIL,
  MOCK_ALERT_RECORD_NOTIFICATIONS,
  MOCK_ALERT_RECORDS_PAGE,
  MOCK_ALERT_STRATEGIES,
  MOCK_ALERT_TYPES,
} from '../test-fixtures'
import { AlertRecordsTab } from './AlertRecordsTab'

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
})

const createQueryClient = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  queryClient.setQueryData([...ALERTS_QUERY_KEY, 'types'], MOCK_ALERT_TYPES)
  queryClient.setQueryData([...ALERTS_QUERY_KEY, 'strategies', 'list', {}], MOCK_ALERT_STRATEGIES)
  queryClient.setQueryData(projectOptionsQueryOptions.queryKey, MOCK_ALERT_PROJECT_OPTIONS)
  queryClient.setQueryData(
    [
      ...ALERTS_QUERY_KEY,
      'records',
      'list',
      {
        level: undefined,
        status: undefined,
        handling: undefined,
        type_code: undefined,
        strategy_id: undefined,
        project_id: undefined,
        start: undefined,
        end: undefined,
        page: 1,
        pageSize: 20,
      },
    ],
    MOCK_ALERT_RECORDS_PAGE,
  )
  queryClient.setQueryData(
    [...ALERTS_QUERY_KEY, 'records', 'detail', 3001],
    MOCK_ALERT_RECORD_DETAIL,
  )
  queryClient.setQueryData(
    [...ALERTS_QUERY_KEY, 'records', 'notifications', 3001],
    MOCK_ALERT_RECORD_NOTIFICATIONS,
  )
  return queryClient
}

const renderRecordsTab = () => {
  const queryClient = createQueryClient()
  return render(
    <QueryClientProvider client={queryClient}>
      <App>
        <AlertRecordsTab />
      </App>
    </QueryClientProvider>,
  )
}

describe('AlertRecordsTab', () => {
  it('可解析告警记录列表、详情与投递明细响应结构', () => {
    expect(
      envelope(pagedSchema(alertRecordListItemSchema)).parse({
        data: MOCK_ALERT_RECORDS_PAGE,
        request_id: 'req-records',
      }),
    ).toEqual(MOCK_ALERT_RECORDS_PAGE)
    expect(
      envelope(alertRecordItemSchema).parse({
        data: MOCK_ALERT_RECORD_DETAIL,
        request_id: 'req-record-detail',
      }),
    ).toEqual(MOCK_ALERT_RECORD_DETAIL)
    expect(
      envelope(z.array(alertNotificationItemSchema)).parse({
        data: MOCK_ALERT_RECORD_NOTIFICATIONS,
        request_id: 'req-record-notifications',
      }),
    ).toEqual(MOCK_ALERT_RECORD_NOTIFICATIONS)
  })

  it('渲染触发记录列表，并在详情抽屉中展示详情与投递明细', async () => {
    const user = userEvent.setup()
    renderRecordsTab()

    const openRow = (await screen.findByText('存储空间使用率超过 90%')).closest('tr')
    const closedRow = screen.getByText('任务执行已终止').closest('tr')
    expect(openRow).not.toBeNull()
    expect(closedRow).not.toBeNull()

    // 待处置记录提供「详情」与「处置」，已关闭记录仅提供「详情」
    expect(within(openRow!).getByRole('button', { name: '详情' })).toBeInTheDocument()
    expect(within(openRow!).getByRole('button', { name: '处置' })).toBeInTheDocument()
    expect(within(closedRow!).getByRole('button', { name: '详情' })).toBeInTheDocument()
    expect(within(closedRow!).queryByRole('button', { name: '处置' })).not.toBeInTheDocument()

    // 打开详情抽屉，校验详情字段与投递明细
    await user.click(within(openRow!).getByRole('button', { name: '详情' }))

    expect(await screen.findByText('告警记录详情')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /刷新/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /处置告警/ })).not.toBeInTheDocument()
    expect(
      screen.getByText(
        '对象存储集群 A 当前已用容量 92.4%，已持续超过阈值 90%，请尽快扩容或清理历史归档。',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('fp:system.storage_high:storage:1')).toBeInTheDocument()
    expect(screen.getByText(/"usage_percent": 92.4/)).toBeInTheDocument()

    // 校验投递明细区域
    expect(screen.getByText('投递明细')).toBeInTheDocument()
    expect(screen.getByText('已发送 1')).toBeInTheDocument()
    expect(screen.getByText('失败 1')).toBeInTheDocument()
    expect(screen.getByText('站内信 5501')).toBeInTheDocument()
    expect(screen.getByText('SMTP connection timeout')).toBeInTheDocument()
  })

  it('支持在列表操作列处置告警记录（支持填写备注或留空）', async () => {
    const handleSpy = vi.spyOn(alertRecordsApi, 'handleAlertRecord').mockResolvedValue({
      ...MOCK_ALERT_RECORD_DETAIL,
      handling: 'closed',
      handling_label: '已关闭',
      handler_name: '管理员',
      handling_note: '已完成历史归档清理并扩容存储',
      handled_at: '2026-12-14T02:00:00Z',
    })

    const user = userEvent.setup()
    renderRecordsTab()

    const openRow = (await screen.findByText('存储空间使用率超过 90%')).closest('tr')
    await user.click(within(openRow!).getByRole('button', { name: '处置' }))

    const modalTitle = await screen.findByText('处置告警 · 3001')
    const modal = modalTitle.closest('[role="dialog"]') as HTMLElement
    expect(modal).not.toBeNull()
    expect(within(modal).getByRole('radio', { name: /^确认/ })).toBeChecked()

    await user.click(within(modal).getByRole('radio', { name: /关闭/ }))
    await user.type(within(modal).getByLabelText('处置备注'), '已完成历史归档清理并扩容存储')
    await user.click(within(modal).getByRole('button', { name: '提交处置' }))

    await waitFor(() => {
      expect(handleSpy).toHaveBeenCalledWith(3001, {
        action: 'close',
        note: '已完成历史归档清理并扩容存储',
      })
    })
  })
})
