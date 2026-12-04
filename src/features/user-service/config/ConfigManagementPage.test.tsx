import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { envelope } from '@/api/common'
import type * as SettingsApi from '@/api/settings'
import type { SettingItem, SettingUpdate } from '@/api/settings'
import { SETTINGS_QUERY_KEY, settingItemSchema } from '@/api/settings'
import { ConfigManagementPage } from './ConfigManagementPage'
import { buildGroupFormValues, groupSettings, serializeGroupFormValues } from './setting-meta'

const MOCK_RESPONSE = {
  data: [
    {
      key: 'security.password.min_length',
      display: '密码最小长度',
      group: 'account_security',
      group_name: '账号安全',
      value: '10',
    },
    {
      key: 'security.password.expire_days',
      display: '密码有效期（天）',
      group: 'account_security',
      group_name: '账号安全',
      value: '90',
    },
    {
      key: 'security.login.max_failures',
      display: '登录失败次数上限',
      group: 'account_security',
      group_name: '账号安全',
      value: '5',
    },
    {
      key: 'security.login.lock_minutes',
      display: '登录锁定分钟数',
      group: 'account_security',
      group_name: '账号安全',
      value: '30',
    },
    {
      key: 'security.session.timeout_minutes',
      display: '登录会话超时（分钟）',
      group: 'account_security',
      group_name: '账号安全',
      value: '30',
    },
    {
      key: 'security.session.refresh_expire_days',
      display: '登录会话续期有效期（天）',
      group: 'account_security',
      group_name: '账号安全',
      value: '7',
    },
    {
      key: 'security.data.download_link_expire_days',
      display: '导出链接有效期（天）',
      group: 'data_security',
      group_name: '数据安全',
      value: '7',
    },
    {
      key: 'security.data.watermark',
      display: '导出数据水印',
      group: 'data_security',
      group_name: '数据安全',
      value: 'true',
    },
    {
      key: 'security.data.download_link_restriction',
      display: '下载链接访问限制',
      group: 'data_security',
      group_name: '数据安全',
      value: 'true',
    },
    {
      key: 'security.data.storage_encryption',
      display: '存储加密',
      group: 'data_security',
      group_name: '数据安全',
      value: 'true',
    },
    {
      key: 'task.max_concurrency',
      display: '任务最大并发数',
      group: 'task',
      group_name: '任务',
      value: '512',
    },
    {
      key: 'task.max_nodes',
      display: '单任务最大节点数',
      group: 'task',
      group_name: '任务',
      value: '16',
    },
    {
      key: 'quality.pass_score',
      display: '质检合格阈值（分）',
      group: 'quality',
      group_name: '质量',
      value: '60',
    },
    {
      key: 'storage.endpoint',
      display: '对象存储接入点',
      group: 'storage',
      group_name: '存储',
      value: '',
    },
    {
      key: 'audit.retention_days',
      display: '审计日志存储时间（天）',
      group: 'audit',
      group_name: '审计日志',
      value: '180',
    },
  ],
  request_id: '710974206cbf488e885612638b89feb0',
}

const updateSettingsMock = vi.fn<(items: SettingUpdate[]) => Promise<SettingItem[]>>()

vi.mock('@/api/settings', async (importOriginal) => {
  const actual = await importOriginal<typeof SettingsApi>()
  return {
    ...actual,
    updateSettings: (items: SettingUpdate[]) => updateSettingsMock(items),
  }
})

vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({
    has: () => true,
    hasAny: () => true,
    isSuperAdmin: true,
    isPending: false,
  }),
}))

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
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

/**
 * 渲染统一配置管理页面并预置后端配置缓存
 * @param items - 预置配置项
 */
const renderConfigPage = (items: SettingItem[] = MOCK_RESPONSE.data) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  queryClient.setQueryData([...SETTINGS_QUERY_KEY, 'list'], items)
  return render(
    <QueryClientProvider client={queryClient}>
      <App>
        <ConfigManagementPage />
      </App>
    </QueryClientProvider>,
  )
}

describe('setting-meta', () => {
  it('可完整解析后端返回的配置报文并按声明顺序聚合 6 个分组', () => {
    const parsed = envelope(z.array(settingItemSchema)).parse(MOCK_RESPONSE)
    const groups = groupSettings(parsed)

    expect(groups.map((g) => [g.group, g.groupName, g.items.length])).toEqual([
      ['account_security', '账号安全', 6],
      ['data_security', '数据安全', 4],
      ['task', '任务', 2],
      ['quality', '质量', 1],
      ['storage', '存储', 1],
      ['audit', '审计日志', 1],
    ])
  })

  it('正确解析与序列化数值、布尔与可空文本配置项', () => {
    const groups = groupSettings(MOCK_RESPONSE.data)
    const dataSec = groups.find((g) => g.group === 'data_security')!
    const values = buildGroupFormValues(dataSec.items)

    expect(values).toEqual({
      'security.data.download_link_expire_days': 7,
      'security.data.watermark': true,
      'security.data.download_link_restriction': true,
      'security.data.storage_encryption': true,
    })

    expect(
      serializeGroupFormValues(dataSec.items, {
        ...values,
        'security.data.watermark': false,
      }),
    ).toEqual([
      { key: 'security.data.download_link_expire_days', value: '7' },
      { key: 'security.data.watermark', value: 'false' },
      { key: 'security.data.download_link_restriction', value: 'true' },
      { key: 'security.data.storage_encryption', value: 'true' },
    ])
  })
})

describe('ConfigManagementPage', () => {
  it('按后端 group_name 渲染全部 6 个配置 Tab 并支持切换与保存', async () => {
    const user = userEvent.setup()
    updateSettingsMock.mockImplementation(async (updates) => {
      const map = new Map(updates.map((u) => [u.key, u.value]))
      return MOCK_RESPONSE.data.map((item) =>
        map.has(item.key) ? { ...item, value: map.get(item.key)! } : item,
      )
    })

    renderConfigPage()

    for (const label of ['账号安全', '数据安全', '任务', '质量', '存储', '审计日志']) {
      expect(screen.getByRole('tab', { name: label })).toBeInTheDocument()
    }

    await user.click(screen.getByRole('tab', { name: '数据安全' }))
    expect(await screen.findByText('数据安全策略')).toBeInTheDocument()
    const watermarkSwitch = screen.getByRole('switch', { name: '导出数据水印' })
    expect(watermarkSwitch).toHaveAttribute('aria-checked', 'true')

    await user.click(watermarkSwitch)
    await user.click(screen.getByRole('button', { name: '保 存' }))

    await waitFor(() => {
      expect(updateSettingsMock).toHaveBeenCalledWith([
        { key: 'security.data.download_link_expire_days', value: '7' },
        { key: 'security.data.watermark', value: 'false' },
        { key: 'security.data.download_link_restriction', value: 'true' },
        { key: 'security.data.storage_encryption', value: 'true' },
      ])
    })

    await user.click(screen.getByRole('tab', { name: '存储' }))
    const endpointInput = await screen.findByLabelText('对象存储接入点')
    expect(endpointInput).toHaveAttribute('autocorrect', 'off')
    await user.type(endpointInput, '  https://obs.wmgen.cn  ')
    await user.click(screen.getByRole('button', { name: '保 存' }))

    await waitFor(() => {
      expect(updateSettingsMock).toHaveBeenLastCalledWith([
        { key: 'storage.endpoint', value: 'https://obs.wmgen.cn' },
      ])
    })
  })
})
