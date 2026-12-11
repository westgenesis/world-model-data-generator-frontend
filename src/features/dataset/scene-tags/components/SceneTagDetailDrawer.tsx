import { useQuery } from '@tanstack/react-query'
import { Alert, App, Button, Drawer, Empty, Table } from 'antd'
import { Plus } from 'lucide-react'
import { useMemo } from 'react'
import type { LabelDeleteResult, TagLabel, TagSet } from '@/api/tag-sets'
import {
  TAG_SETS_QUERY_KEY,
  deleteTagLabel,
  tagLabelListQueryOptions,
  tagSetDetailQueryOptions,
} from '@/api/tag-sets'
import { EnumTag } from '@/components/EnumTag'
import { EnabledState, TagScope, TagWay } from '@/constants/enums'
import { useActionMutation } from '@/hooks/use-action-mutation'
import { useDrawerState } from '@/hooks/use-drawer-state'
import { EMPTY_TEXT, formatDateTime, formatNumber } from '@/lib/format'
import { getErrorMessage } from '@/lib/http'
import { TagLabelFormModal } from './TagLabelFormModal'

interface SceneTagDetailDrawerProps {
  /** 是否打开 */
  open: boolean
  /** 列表选中的标签集；为空时查询不执行 */
  tagSet?: TagSet
  onClose: () => void
}

/**
 * 标签集详情抽屉：展示标签集详情信息，并管理该标签集下的标签（列表、新增、编辑、删除）
 * @param props - 打开状态、标签集与关闭回调
 */
export const SceneTagDetailDrawer = ({ open, tagSet, onClose }: SceneTagDetailDrawerProps) => {
  const { modal } = App.useApp()
  const labelModal = useDrawerState<TagLabel>()

  const tagSetId = tagSet?.id ?? 0
  const enabled = open && Boolean(tagSet)

  const detailQuery = useQuery({
    ...tagSetDetailQueryOptions(tagSetId),
    enabled,
  })

  const labelsQuery = useQuery({
    ...tagLabelListQueryOptions(tagSetId),
    enabled,
  })

  const currentTagSet = detailQuery.data ?? tagSet
  const labels = useMemo(() => labelsQuery.data ?? [], [labelsQuery.data])

  const removeLabel = useActionMutation<TagLabel, LabelDeleteResult>({
    mutationFn: (label) => deleteTagLabel(tagSetId, label.id),
    successMessage: (result) =>
      result.removed > 0
        ? `标签已删除，已从 ${formatNumber(result.removed)} 个片段移除`
        : '标签已删除',
    invalidateKeys: [TAG_SETS_QUERY_KEY],
  })

  const confirmRemoveLabel = (label: TagLabel) => {
    modal.confirm({
      title: `删除标签「${label.name}」？`,
      content: (
        <div className="space-y-2 text-[13px] text-fg-2">
          <p>
            所属标签集：<span className="font-medium text-fg">{currentTagSet?.name}</span>，当前命中{' '}
            <span className="font-medium text-fg tabular-nums">
              {formatNumber(label.hit_count)}
            </span>{' '}
            个片段。
          </p>
          <p>删除后将连带从已打标的片段上移除该标签，片段本身及其数据集归属不变。</p>
        </div>
      ),
      okText: '确认删除',
      okButtonProps: { danger: true },
      onOk: () => removeLabel.mutateAsync(label),
    })
  }

  return (
    <>
      <Drawer
        open={enabled}
        size={820}
        onClose={onClose}
        destroyOnHidden
        title={currentTagSet ? `标签集详情 · ${currentTagSet.name}` : '标签集详情'}
      >
        <div className="space-y-5">
          {detailQuery.isError && (
            <Alert
              type="error"
              showIcon
              title={getErrorMessage(detailQuery.error, '标签集详情加载失败')}
              action={
                <Button
                  size="small"
                  loading={detailQuery.isFetching}
                  onClick={() => void detailQuery.refetch()}
                >
                  重试
                </Button>
              }
            />
          )}

          {currentTagSet && (
            <section className="rounded-xl border border-line bg-sunken/50 p-4">
              <h2 className="mb-3 text-[14px] font-semibold text-fg">基本信息</h2>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-[13px] sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-fg-3">标签集名称</dt>
                  <dd className="mt-0.5 font-medium text-fg">{currentTagSet.name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-fg-3">状态</dt>
                  <dd className="mt-0.5">
                    <EnumTag enumDef={EnabledState} value={currentTagSet.state} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-fg-3">打标方式</dt>
                  <dd className="mt-0.5">
                    <EnumTag enumDef={TagWay} value={currentTagSet.tag_way} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-fg-3">适用范围</dt>
                  <dd className="mt-0.5">
                    <EnumTag enumDef={TagScope} value={currentTagSet.scope} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-fg-3">标签数</dt>
                  <dd className="mt-0.5 font-medium text-fg tabular-nums">
                    {formatNumber(currentTagSet.label_count)} 个
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-fg-3">命中片段数</dt>
                  <dd className="mt-0.5 font-medium text-fg tabular-nums">
                    {formatNumber(currentTagSet.hit_count)}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-fg-3">用途说明</dt>
                  <dd className="mt-0.5 break-words whitespace-pre-wrap text-fg-2">
                    {currentTagSet.description || EMPTY_TEXT}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-fg-3">创建时间</dt>
                  <dd className="mt-0.5 text-fg-2 tabular-nums">
                    {formatDateTime(currentTagSet.created_at)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-fg-3">更新时间</dt>
                  <dd className="mt-0.5 text-fg-2 tabular-nums">
                    {formatDateTime(currentTagSet.updated_at)}
                  </dd>
                </div>
              </dl>
            </section>
          )}

          <section className="overflow-hidden rounded-xl border border-line bg-card">
            <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
              <div className="flex items-baseline gap-2">
                <h2 className="text-[14px] font-semibold text-fg">标签列表</h2>
                <span className="text-xs text-fg-3">
                  平行、不分层级 · 共{' '}
                  <span className="font-medium text-fg-2 tabular-nums">{labels.length}</span> 个
                </span>
              </div>
              <div className="ms-auto">
                <Button
                  type="primary"
                  size="small"
                  icon={<Plus size={14} strokeWidth={1.75} aria-hidden />}
                  onClick={() => labelModal.show()}
                >
                  新增标签
                </Button>
              </div>
            </div>

            {labelsQuery.isError ? (
              <div className="p-4">
                <Alert
                  type="error"
                  showIcon
                  title={getErrorMessage(labelsQuery.error, '标签列表加载失败')}
                  action={
                    <Button
                      size="small"
                      loading={labelsQuery.isFetching}
                      onClick={() => void labelsQuery.refetch()}
                    >
                      重试
                    </Button>
                  }
                />
              </div>
            ) : (
              <Table<TagLabel>
                rowKey="id"
                dataSource={labels}
                loading={labelsQuery.isPending || labelsQuery.isFetching}
                size="small"
                locale={{
                  emptyText: (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description="该标签集下暂无标签，点击右上角「新增标签」添加"
                    />
                  ),
                }}
                pagination={{
                  hideOnSinglePage: true,
                  pageSize: 20,
                  showTotal: (total) => `共 ${total} 条`,
                  className: 'px-4',
                }}
                columns={[
                  {
                    title: '标签名称',
                    dataIndex: 'name',
                    width: 160,
                    render: (name: string) => <span className="font-medium text-fg">{name}</span>,
                  },
                  {
                    title: '说明',
                    dataIndex: 'description',
                    ellipsis: true,
                    render: (description: string | null) => (
                      <span className="text-fg-2">{description || EMPTY_TEXT}</span>
                    ),
                  },
                  {
                    title: '命中量',
                    dataIndex: 'hit_count',
                    width: 96,
                    align: 'end',
                    render: (count: number) => (
                      <span className="text-fg-2 tabular-nums">{formatNumber(count)}</span>
                    ),
                  },
                  {
                    title: '更新时间',
                    dataIndex: 'updated_at',
                    width: 156,
                    render: (time: string) => (
                      <span className="text-fg-2 tabular-nums">{formatDateTime(time)}</span>
                    ),
                  },
                  {
                    title: '操作',
                    key: 'actions',
                    width: 112,
                    render: (_, label) => (
                      <div className="-ms-2 flex">
                        <Button
                          type="link"
                          size="small"
                          aria-label={`编辑 ${label.name}`}
                          onClick={() => labelModal.show(label)}
                        >
                          编辑
                        </Button>
                        <Button
                          type="link"
                          size="small"
                          danger
                          aria-label={`删除 ${label.name}`}
                          onClick={() => confirmRemoveLabel(label)}
                        >
                          删除
                        </Button>
                      </div>
                    ),
                  },
                ]}
              />
            )}
          </section>
        </div>
      </Drawer>

      {currentTagSet && (
        <TagLabelFormModal
          open={labelModal.open}
          tagSetId={currentTagSet.id}
          tagSetName={currentTagSet.name}
          label={labelModal.record}
          onClose={labelModal.close}
        />
      )}
    </>
  )
}
