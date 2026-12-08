import { useQuery } from '@tanstack/react-query'
import { App, Button, Select } from 'antd'
import { Plus } from 'lucide-react'
import { useMemo } from 'react'
import type { TagSet, TagSetListParams } from '@/api/tag-sets'
import {
  TAG_SETS_QUERY_KEY,
  deleteTagSet,
  setTagSetState,
  tagSetListQueryOptions,
} from '@/api/tag-sets'
import { FilterBar, FilterField } from '@/components/FilterBar'
import { PageHeader } from '@/components/PageHeader'
import { EnabledState } from '@/constants/enums'
import { useActionMutation } from '@/hooks/use-action-mutation'
import { useDrawerState } from '@/hooks/use-drawer-state'
import { useListParams } from '@/hooks/use-list-params'
import { SceneTagFormDrawer } from './components/SceneTagFormDrawer'
import { SceneTagSeedModal } from './components/SceneTagSeedModal'
import { SceneTagTable } from './components/SceneTagTable'

/** 场景标签管理页面（接口：/v1/cls/tag-sets，平台级公用，不关联数据集） */
export const SceneTagsPage = () => {
  const { modal } = App.useApp()
  const { filters, setFilter, reset, params, getPagination } = useListParams<TagSetListParams>({})
  const { data, isFetching } = useQuery(tagSetListQueryOptions(params))
  const tagSets = useMemo(() => data?.items ?? [], [data])

  const formDrawer = useDrawerState<TagSet>()
  const seedModal = useDrawerState<TagSet>()

  const toggleStatus = useActionMutation({
    mutationFn: (tagSet: TagSet) =>
      setTagSetState(tagSet.id, tagSet.state === 'enabled' ? 'disabled' : 'enabled'),
    successMessage: (_, tagSet) =>
      tagSet.state === 'enabled' ? '场景标签已停用' : '场景标签已启用',
    invalidateKeys: [TAG_SETS_QUERY_KEY],
  })

  const remove = useActionMutation({
    mutationFn: (tagSet: TagSet) => deleteTagSet(tagSet.id),
    successMessage: '场景标签已删除',
    invalidateKeys: [TAG_SETS_QUERY_KEY],
  })

  const confirmRemove = (tagSet: TagSet) => {
    modal.confirm({
      title: `删除场景标签「${tagSet.name}」？`,
      content: '删除后不可恢复；若该场景标签已被片段引用，将只能停用不能删除。',
      okText: '删除',
      okButtonProps: { danger: true },
      onOk: () => remove.mutateAsync(tagSet),
    })
  }

  return (
    <>
      <PageHeader
        title="场景标签"
        description="维护平台级公用的场景标签体系，不归属特定数据分类，供种子数据与合成数据统一打标与筛选。"
        extra={
          <Button
            type="primary"
            icon={<Plus size={16} strokeWidth={1.75} />}
            onClick={() => formDrawer.show()}
          >
            新增场景标签
          </Button>
        }
      />

      <FilterBar onReset={reset}>
        <FilterField label="状态">
          <Select
            className="w-36"
            placeholder="全部"
            allowClear
            value={filters.state}
            onChange={(value) => setFilter('state', value)}
            options={EnabledState.options}
          />
        </FilterField>
      </FilterBar>

      <SceneTagTable
        tagSets={tagSets}
        loading={isFetching}
        pagination={getPagination(data?.total)}
        onEdit={formDrawer.show}
        onToggleStatus={toggleStatus.mutate}
        onDelete={confirmRemove}
        onShowSeeds={seedModal.show}
      />

      <SceneTagFormDrawer
        open={formDrawer.open}
        tagSet={formDrawer.record}
        onClose={formDrawer.close}
      />
      <SceneTagSeedModal
        open={seedModal.open}
        tagSet={seedModal.record}
        onClose={seedModal.close}
      />
    </>
  )
}
