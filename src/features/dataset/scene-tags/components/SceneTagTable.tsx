import type { TablePaginationConfig } from 'antd'
import { Button, Table } from 'antd'
import type { TagSet } from '@/api/tag-sets'
import { EnumTag } from '@/components/EnumTag'
import { EnabledState, TagScope, TagWay } from '@/constants/enums'
import { EMPTY_TEXT, formatDateTime, formatNumber } from '@/lib/format'

interface SceneTagTableProps {
  tagSets: TagSet[]
  loading: boolean
  pagination: TablePaginationConfig
  /** 查看标签集详情与标签管理 */
  onDetail: (tagSet: TagSet) => void
  /** 编辑标签集 */
  onEdit: (tagSet: TagSet) => void
  /** 切换启用 / 停用 */
  onToggleStatus: (tagSet: TagSet) => void
  /** 删除标签集 */
  onDelete: (tagSet: TagSet) => void
}

/**
 * 标签集列表表格：展示平台级公用的标签集，支持详情、编辑、启停与删除
 * @param props - 数据、分页与行操作回调
 */
export const SceneTagTable = ({
  tagSets,
  loading,
  pagination,
  onDetail,
  onEdit,
  onToggleStatus,
  onDelete,
}: SceneTagTableProps) => (
  <div className="overflow-hidden rounded-xl border border-line bg-card shadow-card">
    <Table<TagSet>
      rowKey="id"
      dataSource={tagSets}
      loading={loading}
      pagination={{ ...pagination, className: 'px-4' }}
      scroll={{ x: 1180 }}
      columns={[
        {
          title: '标签集名称',
          dataIndex: 'name',
          fixed: 'left',
          width: 170,
          render: (name: string, tagSet) => (
            <button
              type="button"
              onClick={() => onDetail(tagSet)}
              className="cursor-pointer text-start font-medium text-fg transition-colors hover:text-primary focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {name}
            </button>
          ),
        },
        {
          title: '用途说明',
          dataIndex: 'description',
          ellipsis: true,
          render: (description: string | null) => (
            <span className="text-fg-2">{description || EMPTY_TEXT}</span>
          ),
        },
        {
          title: '打标方式',
          dataIndex: 'tag_way',
          width: 168,
          render: (tagWay: TagWay) => <EnumTag enumDef={TagWay} value={tagWay} />,
        },
        {
          title: '适用范围',
          dataIndex: 'scope',
          width: 184,
          render: (scope: TagScope) => <EnumTag enumDef={TagScope} value={scope} />,
        },
        {
          title: '标签数',
          dataIndex: 'label_count',
          width: 88,
          align: 'end',
          render: (count: number) => (
            <span className="text-fg-2 tabular-nums">{formatNumber(count)}</span>
          ),
        },
        {
          title: '命中片段数',
          dataIndex: 'hit_count',
          width: 108,
          align: 'end',
          render: (count: number) => (
            <span className="text-fg-2 tabular-nums">{formatNumber(count)}</span>
          ),
        },
        {
          title: '状态',
          dataIndex: 'state',
          width: 92,
          render: (state: EnabledState) => <EnumTag enumDef={EnabledState} value={state} />,
        },
        {
          title: '更新时间',
          dataIndex: 'updated_at',
          width: 160,
          render: (time: string) => (
            <span className="text-fg-2 tabular-nums">{formatDateTime(time)}</span>
          ),
        },
        {
          title: '操作',
          key: 'actions',
          width: 212,
          fixed: 'end',
          render: (_, tagSet) => {
            const toggleText = tagSet.state === 'enabled' ? '停用' : '启用'
            return (
              <div className="-ms-2 flex flex-wrap">
                <Button
                  type="link"
                  size="small"
                  aria-label={`详情 ${tagSet.name}`}
                  onClick={() => onDetail(tagSet)}
                >
                  详情
                </Button>
                <Button
                  type="link"
                  size="small"
                  aria-label={`编辑 ${tagSet.name}`}
                  onClick={() => onEdit(tagSet)}
                >
                  编辑
                </Button>
                <Button
                  type="link"
                  size="small"
                  danger={tagSet.state === 'enabled'}
                  aria-label={`${toggleText} ${tagSet.name}`}
                  onClick={() => onToggleStatus(tagSet)}
                >
                  {toggleText}
                </Button>
                <Button
                  type="link"
                  size="small"
                  danger
                  aria-label={`删除 ${tagSet.name}`}
                  onClick={() => onDelete(tagSet)}
                >
                  删除
                </Button>
              </div>
            )
          },
        },
      ]}
    />
  </div>
)
