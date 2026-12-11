import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as TagSetsApi from '@/api/tag-sets'
import type {
  LabelDeleteResult,
  TagLabel,
  TagLabelCreateInput,
  TagLabelUpdateInput,
  TagSet,
  TagSetCreateInput,
  TagSetListParams,
  TagSetUpdateInput,
} from '@/api/tag-sets'
import type { PageParams } from '@/api/common'
import type { EnabledState } from '@/constants/enums'
import { SceneTagsPage } from './SceneTagsPage'

const INITIAL_TAG_SETS: TagSet[] = [
  {
    id: 1,
    name: '天气',
    description: '描述采集片段的天气环境条件',
    tag_way: 'auto_rule_manual',
    scope: 'global',
    tag_source: null,
    state: 'enabled',
    hit_count: 5070,
    label_count: 2,
    created_by: 1,
    created_at: '2026-12-09T10:00:00Z',
    updated_at: '2026-12-09T12:00:00Z',
  },
  {
    id: 2,
    name: '道路类型',
    description: '区分城市、高速与园区道路',
    tag_way: 'manual_only',
    scope: 'seeds_only',
    tag_source: null,
    state: 'disabled',
    hit_count: 486,
    label_count: 1,
    created_by: 1,
    created_at: '2026-12-09T09:00:00Z',
    updated_at: '2026-12-09T11:00:00Z',
  },
]

const INITIAL_LABELS: TagLabel[] = [
  {
    id: 101,
    tag_set_id: 1,
    name: '雨天',
    description: '降水强度达到雨天区间',
    state: 'enabled',
    hit_count: 3180,
    created_by: 1,
    created_at: '2026-12-09T10:05:00Z',
    updated_at: '2026-12-09T12:00:00Z',
  },
  {
    id: 102,
    tag_set_id: 1,
    name: '大雨',
    description: '降水强度达到暴雨区间',
    state: 'enabled',
    hit_count: 866,
    created_by: 1,
    created_at: '2026-12-09T10:06:00Z',
    updated_at: '2026-12-09T12:01:00Z',
  },
]

let mockTagSets: TagSet[] = []
let mockLabelsBySet: Record<number, TagLabel[]> = {}

const createTagSetMock = vi.fn<(input: TagSetCreateInput) => Promise<TagSet>>()
const updateTagSetMock = vi.fn<(id: number, input: TagSetUpdateInput) => Promise<TagSet>>()
const deleteTagSetMock = vi.fn<(id: number) => Promise<void>>()
const setTagSetStateMock = vi.fn<(id: number, state: EnabledState) => Promise<TagSet>>()
const createTagLabelMock =
  vi.fn<(tagSetId: number, input: TagLabelCreateInput) => Promise<TagLabel>>()
const updateTagLabelMock =
  vi.fn<(tagSetId: number, labelId: number, input: TagLabelUpdateInput) => Promise<TagLabel>>()
const deleteTagLabelMock =
  vi.fn<(tagSetId: number, labelId: number) => Promise<LabelDeleteResult>>()

vi.mock('@/api/tag-sets', async (importOriginal) => {
  const actual = await importOriginal<typeof TagSetsApi>()
  return {
    ...actual,
    tagSetListQueryOptions: (params: TagSetListParams & PageParams) => ({
      queryKey: [...actual.TAG_SETS_QUERY_KEY, 'list', params],
      queryFn: async () => {
        const items = params.state
          ? mockTagSets.filter((item) => item.state === params.state)
          : mockTagSets
        return { items, total: items.length, page: params.page, size: params.pageSize }
      },
    }),
    tagSetDetailQueryOptions: (tagSetId: number) => ({
      queryKey: [...actual.TAG_SETS_QUERY_KEY, 'detail', tagSetId],
      queryFn: async () => {
        const found = mockTagSets.find((item) => item.id === tagSetId)
        if (!found) throw new Error('标签集不存在')
        return found
      },
    }),
    tagLabelListQueryOptions: (tagSetId: number) => ({
      queryKey: [...actual.TAG_SETS_QUERY_KEY, 'labels', tagSetId],
      queryFn: async () => mockLabelsBySet[tagSetId] ?? [],
    }),
    createTagSet: (input: TagSetCreateInput) => createTagSetMock(input),
    updateTagSet: (id: number, input: TagSetUpdateInput) => updateTagSetMock(id, input),
    deleteTagSet: (id: number) => deleteTagSetMock(id),
    setTagSetState: (id: number, state: EnabledState) => setTagSetStateMock(id, state),
    createTagLabel: (tagSetId: number, input: TagLabelCreateInput) =>
      createTagLabelMock(tagSetId, input),
    updateTagLabel: (tagSetId: number, labelId: number, input: TagLabelUpdateInput) =>
      updateTagLabelMock(tagSetId, labelId, input),
    deleteTagLabel: (tagSetId: number, labelId: number) => deleteTagLabelMock(tagSetId, labelId),
  }
})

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

beforeEach(() => {
  mockTagSets = INITIAL_TAG_SETS.map((item) => ({ ...item }))
  mockLabelsBySet = {
    1: INITIAL_LABELS.map((item) => ({ ...item })),
    2: [],
  }
  createTagSetMock.mockReset()
  updateTagSetMock.mockReset()
  deleteTagSetMock.mockReset()
  setTagSetStateMock.mockReset()
  createTagLabelMock.mockReset()
  updateTagLabelMock.mockReset()
  deleteTagLabelMock.mockReset()
})

const renderPage = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <App>
        <SceneTagsPage />
      </App>
    </QueryClientProvider>,
  )
}

describe('SceneTagsPage', () => {
  it('展示标签集列表，并支持新建、编辑、启用/停用与删除标签集', async () => {
    const user = userEvent.setup()

    createTagSetMock.mockImplementation(async (input) => {
      const created: TagSet = {
        id: 3,
        name: input.name,
        description: input.description,
        tag_way: input.tag_way,
        scope: input.scope,
        tag_source: null,
        state: 'enabled',
        hit_count: 0,
        label_count: 0,
        created_by: 1,
        created_at: '2026-12-10T08:00:00Z',
        updated_at: '2026-12-10T08:00:00Z',
      }
      mockTagSets = [...mockTagSets, created]
      return created
    })

    updateTagSetMock.mockImplementation(async (id, input) => {
      mockTagSets = mockTagSets.map((item) =>
        item.id === id
          ? {
              ...item,
              name: input.name ?? item.name,
              description:
                input.description === '' ? null : (input.description ?? item.description),
              tag_way: input.tag_way ?? item.tag_way,
              scope: input.scope ?? item.scope,
            }
          : item,
      )
      return mockTagSets.find((item) => item.id === id)!
    })

    setTagSetStateMock.mockImplementation(async (id, state) => {
      mockTagSets = mockTagSets.map((item) => (item.id === id ? { ...item, state } : item))
      return mockTagSets.find((item) => item.id === id)!
    })

    deleteTagSetMock.mockImplementation(async (id) => {
      mockTagSets = mockTagSets.filter((item) => item.id !== id)
    })

    renderPage()

    // 列表展示标签集信息及四项操作
    expect(await screen.findByText('天气')).toBeInTheDocument()
    expect(screen.getByText('道路类型')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '详情 天气' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '编辑 天气' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '停用 天气' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '删除 天气' })).toBeInTheDocument()

    // 新建标签集
    await user.click(screen.getByRole('button', { name: /新建标签集/ }))
    const createDrawer = await screen.findByRole('dialog')
    await user.type(within(createDrawer).getByLabelText('标签集名称'), '时段')
    await user.type(within(createDrawer).getByLabelText('用途说明'), '区分白天夜间与黄昏')
    await user.click(within(createDrawer).getByRole('radio', { name: '仅自动规则' }))
    await user.click(within(createDrawer).getByRole('radio', { name: '仅合成数据' }))
    await user.click(within(createDrawer).getByRole('button', { name: '创 建' }))

    await waitFor(() => {
      expect(createTagSetMock).toHaveBeenCalledWith({
        name: '时段',
        description: '区分白天夜间与黄昏',
        tag_way: 'auto_rule_only',
        scope: 'synthetic_only',
      })
    })
    expect(await screen.findByText('时段')).toBeInTheDocument()

    // 编辑标签集并清空用途说明（空串传给后端清空）
    await user.click(screen.getByRole('button', { name: '编辑 天气' }))
    const editDrawer = await screen.findByRole('dialog')
    const descInput = within(editDrawer).getByLabelText('用途说明')
    await user.clear(descInput)
    await user.click(within(editDrawer).getByRole('button', { name: '保 存' }))

    await waitFor(() => {
      expect(updateTagSetMock).toHaveBeenCalledWith(1, {
        name: '天气',
        description: '',
        tag_way: 'auto_rule_manual',
        scope: 'global',
      })
    })

    // 停用「天气」与启用「道路类型」
    await user.click(screen.getByRole('button', { name: '停用 天气' }))
    await waitFor(() => {
      expect(setTagSetStateMock).toHaveBeenCalledWith(1, 'disabled')
    })

    await user.click(screen.getByRole('button', { name: '启用 道路类型' }))
    await waitFor(() => {
      expect(setTagSetStateMock).toHaveBeenCalledWith(2, 'enabled')
    })

    // 删除标签集
    await user.click(screen.getByRole('button', { name: '删除 道路类型' }))
    const confirmDialog = await screen.findByRole('dialog')
    await user.click(within(confirmDialog).getByRole('button', { name: '确认删除' }))

    await waitFor(() => {
      expect(deleteTagSetMock).toHaveBeenCalledWith(2)
    })
  })

  it('打开标签集详情后展示基本信息与标签列表，并支持新增、编辑与删除标签', async () => {
    const user = userEvent.setup()

    createTagLabelMock.mockImplementation(async (tagSetId, input) => {
      const created: TagLabel = {
        id: 103,
        tag_set_id: tagSetId,
        name: input.name,
        description: input.description,
        state: 'enabled',
        hit_count: 0,
        created_by: 1,
        created_at: '2026-12-10T10:00:00Z',
        updated_at: '2026-12-10T10:00:00Z',
      }
      mockLabelsBySet[tagSetId] = [...(mockLabelsBySet[tagSetId] ?? []), created]
      mockTagSets = mockTagSets.map((item) =>
        item.id === tagSetId ? { ...item, label_count: mockLabelsBySet[tagSetId].length } : item,
      )
      return created
    })

    updateTagLabelMock.mockImplementation(async (tagSetId, labelId, input) => {
      mockLabelsBySet[tagSetId] = (mockLabelsBySet[tagSetId] ?? []).map((label) =>
        label.id === labelId
          ? {
              ...label,
              name: input.name ?? label.name,
              description:
                input.description === '' ? null : (input.description ?? label.description),
            }
          : label,
      )
      return mockLabelsBySet[tagSetId].find((label) => label.id === labelId)!
    })

    deleteTagLabelMock.mockImplementation(async (tagSetId, labelId) => {
      mockLabelsBySet[tagSetId] = (mockLabelsBySet[tagSetId] ?? []).filter(
        (label) => label.id !== labelId,
      )
      mockTagSets = mockTagSets.map((item) =>
        item.id === tagSetId ? { ...item, label_count: mockLabelsBySet[tagSetId].length } : item,
      )
      return { label_id: labelId, removed: 866 }
    })

    renderPage()

    expect(await screen.findByText('天气')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '详情 天气' }))

    const detailDrawer = await screen.findByRole('dialog')
    expect(within(detailDrawer).getByText('标签集详情 · 天气')).toBeInTheDocument()
    expect(within(detailDrawer).getByText('描述采集片段的天气环境条件')).toBeInTheDocument()
    expect(await within(detailDrawer).findByText('雨天')).toBeInTheDocument()
    expect(within(detailDrawer).getByText('大雨')).toBeInTheDocument()

    // 新增标签
    await user.click(within(detailDrawer).getByRole('button', { name: /新增标签/ }))
    const dialogsAfterAdd = await screen.findAllByRole('dialog')
    const addModal = dialogsAfterAdd[dialogsAfterAdd.length - 1]
    await user.type(within(addModal).getByLabelText('标签名称'), '中雨')
    await user.type(within(addModal).getByLabelText('说明'), '降水强度处于中雨区间')
    await user.click(within(addModal).getByRole('button', { name: '新 增' }))

    await waitFor(() => {
      expect(createTagLabelMock).toHaveBeenCalledWith(1, {
        name: '中雨',
        description: '降水强度处于中雨区间',
      })
    })
    expect(await within(detailDrawer).findByText('中雨')).toBeInTheDocument()

    // 编辑标签
    await user.click(within(detailDrawer).getByRole('button', { name: '编辑 雨天' }))
    const dialogsAfterEdit = await screen.findAllByRole('dialog')
    const editModal = dialogsAfterEdit[dialogsAfterEdit.length - 1]
    const labelNameInput = within(editModal).getByLabelText('标签名称')
    await user.clear(labelNameInput)
    await user.type(labelNameInput, '小雨')
    await user.click(within(editModal).getByRole('button', { name: '保 存' }))

    await waitFor(() => {
      expect(updateTagLabelMock).toHaveBeenCalledWith(1, 101, {
        name: '小雨',
        description: '降水强度达到雨天区间',
      })
    })
    expect(await within(detailDrawer).findByText('小雨')).toBeInTheDocument()

    // 删除标签
    await user.click(within(detailDrawer).getByRole('button', { name: '删除 大雨' }))
    const dialogsAfterDelete = await screen.findAllByRole('dialog')
    const confirmModal = dialogsAfterDelete[dialogsAfterDelete.length - 1]
    await user.click(within(confirmModal).getByRole('button', { name: '确认删除' }))

    await waitFor(() => {
      expect(deleteTagLabelMock).toHaveBeenCalledWith(1, 102)
    })
    await waitFor(() => {
      expect(within(detailDrawer).queryByText('大雨')).not.toBeInTheDocument()
    })
  })
})
