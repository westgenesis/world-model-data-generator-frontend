import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CurrentUser, MyPermissions } from '@/api/auth'
import type { IngestRuleResponse } from '@/api/ingest-rules'
import type { Project } from '@/api/projects'
import * as httpLib from '@/lib/http'
import { useAppStore } from '@/stores/app-store'
import { IngestRulePage } from './IngestRulePage'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}))

const MOCK_PROJECT_DETAIL: Project = {
  id: 12,
  code: 'PRJ-0012',
  name: '城市道路数据项目',
  description: null,
  status: 'active',
  owner_id: 99,
  owner_name: '项目负责人',
  visibility: 'member',
  storage_ref_tb: null,
  gpu_ref_hours: null,
  member_count: 3,
  created_at: '2026-12-01T00:00:00+08:00',
  updated_at: '2026-12-01T00:00:00+08:00',
}

const MOCK_USER: CurrentUser = {
  user_id: 7,
  username: 'member1',
  full_name: '普通成员',
  email: null,
  phone: null,
  department: null,
  role: null,
  status: 'active',
  must_change_password: false,
  last_login_at: null,
  created_at: '2026-12-01T00:00:00+08:00',
}

const MOCK_RULE_RES: IngestRuleResponse = {
  rule: {
    project_id: 12,
    package_max_bytes: 1024 ** 3,
    file_max_bytes: 100 * 1024 ** 2,
    allowed_formats: ['pcd', 'mp4', 'zip'],
    name_charset: 'alnum_dot_hyphen_underscore',
    name_max_length: 64,
    verify_integrity: true,
    verify_dir_structure: true,
    rule_version: 3,
    updated_by: 1,
    updated_at: '2026-12-29T09:00:00+08:00',
  },
  defaults: {
    package_max_bytes: 8 * 1024 ** 4,
    file_max_bytes: 512 * 1024 ** 3,
    allowed_formats: ['mp4', 'avi', 'pcd', 'ply', 'csv', 'xlsx', 'json', 'zip'],
    name_charset: 'alnum_dot_hyphen_underscore',
    name_max_length: 128,
    verify_integrity: true,
    verify_dir_structure: true,
  },
}

const renderRulePage = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <App>
        <IngestRulePage />
      </App>
    </QueryClientProvider>,
  )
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

describe('IngestRulePage', () => {
  let mockPerms: MyPermissions

  beforeEach(() => {
    vi.restoreAllMocks()
    useAppStore.setState({ currentProjectId: '12' })
    mockPerms = {
      is_super_admin: true,
      role: null,
      permissions: [],
    }

    vi.spyOn(httpLib, 'getJson').mockImplementation(async (url) => {
      if (url === 'v1/projects/12') return MOCK_PROJECT_DETAIL as never
      if (url === 'v1/projects/12/ingest-rule') return MOCK_RULE_RES as never
      if (url === 'v1/users/me') return MOCK_USER as never
      if (url === 'v1/users/me/permissions') return mockPerms as never
      throw new Error(`Unexpected GET ${url}`)
    })
  })

  it('超级管理员可恢复默认并全量提交 7 字段与 rule_version 保存规则', async () => {
    const user = userEvent.setup()
    const sendSpy = vi.spyOn(httpLib, 'sendJson').mockResolvedValue({
      ...MOCK_RULE_RES.rule,
      ...MOCK_RULE_RES.defaults,
      rule_version: 4,
    } as never)

    renderRulePage()

    expect(await screen.findByText('文件与容量限制')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /恢复默认/ }))
    await user.click(screen.getByRole('button', { name: /保存规则/ }))

    await waitFor(() => {
      expect(sendSpy).toHaveBeenCalledWith(
        'put',
        'v1/projects/12/ingest-rule',
        expect.objectContaining({
          package_max_bytes: 8 * 1024 ** 4,
          file_max_bytes: 512 * 1024 ** 3,
          name_max_length: 128,
          rule_version: 3,
        }),
        expect.anything(),
      )
    })
  })

  it('普通项目成员只读查看规则，不显示恢复默认与保存规则按钮', async () => {
    mockPerms = {
      is_super_admin: false,
      role: null,
      permissions: [],
    }

    renderRulePage()

    expect(await screen.findByText(/当前为只读模式/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /保存规则/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /恢复默认/ })).not.toBeInTheDocument()
  })

  it('项目未配置自定义规则（rule 为 null）时展示平台默认参考且不报错', async () => {
    vi.spyOn(httpLib, 'getJson').mockImplementation(async (url) => {
      if (url === 'v1/projects/12') return MOCK_PROJECT_DETAIL as never
      if (url === 'v1/projects/12/ingest-rule') {
        return { rule: null, defaults: MOCK_RULE_RES.defaults } as never
      }
      if (url === 'v1/users/me') return MOCK_USER as never
      if (url === 'v1/users/me/permissions') return mockPerms as never
      throw new Error(`Unexpected GET ${url}`)
    })

    renderRulePage()

    expect(await screen.findByText(/当前项目尚未配置自定义接入规则/)).toBeInTheDocument()
    expect(screen.getByText('文件与容量限制')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /保存规则/ })).not.toBeInTheDocument()
  })
})
