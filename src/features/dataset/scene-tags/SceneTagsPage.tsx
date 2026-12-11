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
import { formatNumber } from '@/lib/format'
import { SceneTagDetailDrawer } from './components/SceneTagDetailDrawer'
import { SceneTagFormDrawer } from './components/SceneTagFormDrawer'
import { SceneTagTable } from './components/SceneTagTable'

/** 场景标签管理页面：维护全局标签集列表，并在详情中管理集内标签（接口：/v1/cls/tag-sets） */
export const SceneTagsPage = () => {
  const { modal } = App.useApp()
  const { filters, setFilter, reset, params, getPagination } = useListParams<TagSetListParams>({})
  const { data, isFetching } = useQuery(tagSetListQueryOptions(params))
  const tagSets = useMemo(() => data?.items ?? [], [data])

  const formDrawer = useDrawerState<TagSet>()
  const detailDrawer = useDrawerState<TagSet>()

  const toggleStatus = useActionMutation({
    mutationFn: (tagSet: TagSet) =>
      setTagSetState(tagSet.id, tagSet.state === 'enabled' ? 'disabled' : 'enabled'),
    successMessage: (_, tagSet) => (tagSet.state === 'enabled' ? '标签集已停用' : '标签集已启用'),
    invalidateKeys: [TAG_SETS_QUERY_KEY],
  })

  const remove = useActionMutation({
    mutationFn: (tagSet: TagSet) => deleteTagSet(tagSet.id),
    successMessage: '标签集已删除',
    invalidateKeys: [TAG_SETS_QUERY_KEY],
    onSuccess: (_, tagSet) => {
      if (detailDrawer.record?.id === tagSet.id) {
        detailDrawer.close()
      }
    },
  })

  const confirmRemove = (tagSet: TagSet) => {
    modal.confirm({
      title: `删除标签集「${tagSet.name}」？`,
      content: (
        <div className="space-y-2 text-[13px] text-fg-2">
          <p>
            当前包含{' '}
            <span className="font-medium text-fg tabular-nums">
              {formatNumber(tagSet.label_count)}
            </span>{' '}
            个标签，累计命中{' '}
            <span className="font-medium text-fg tabular-nums">
              {formatNumber(tagSet.hit_count)}
            </span>{' '}
            个片段。
          </p>
          <p>
            删除后不可恢复；若该标签集已被片段引用，将只能停用不能删除。标签集不归属任何数据集，删除不改变片段归属。
          </p>
        </div>
      ),
      okText: '确认删除',
      okButtonProps: { danger: true },
      onOk: () => remove.mutateAsync(tagSet),
    })
  }

  return (
    <>
      <PageHeader
        title="场景标签"
        description="维护全局标签集与其下的场景标签；标签集不归属特定数据集，标签作为平行属性打在片段上用于筛选查询。"
        extra={
          <Button
            type="primary"
            icon={<Plus size={16} strokeWidth={1.75} aria-hidden />}
            onClick={() => formDrawer.show()}
          >
            新建标签集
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
        onDetail={detailDrawer.show}
        onEdit={formDrawer.show}
        onToggleStatus={toggleStatus.mutate}
        onDelete={confirmRemove}
      />

      <SceneTagFormDrawer
        open={formDrawer.open}
        tagSet={formDrawer.record}
        onClose={formDrawer.close}
      />

      <SceneTagDetailDrawer
        open={detailDrawer.open}
        tagSet={detailDrawer.record}
        onClose={detailDrawer.close}
      />
    </>
  )
}
