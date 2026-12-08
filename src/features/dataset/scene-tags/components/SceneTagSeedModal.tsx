import { useQuery } from '@tanstack/react-query'
import { Modal, Table } from 'antd'
import { useMemo, useState } from 'react'
import type { TagSet } from '@/api/tag-sets'
import { tagSeedListQueryOptions } from '@/api/tag-sets'
import { EnumTag } from '@/components/EnumTag'
import { TagSource } from '@/constants/enums'
import { useListParams } from '@/hooks/use-list-params'
import { EMPTY_TEXT, formatDateTime } from '@/lib/format'

interface SceneTagSeedModalProps {
  /** 是否打开 */
  open: boolean
  /** 要查看关联数据的场景标签；为空时查询不执行 */
  tagSet?: TagSet
  onClose: () => void
}

/**
 * 场景标签关联数据弹窗：分页展示命中该场景标签的片段
 * @param props - 打开状态、场景标签与关闭回调
 */
export const SceneTagSeedModal = ({ open, tagSet, onClose }: SceneTagSeedModalProps) => {
  const list = useListParams({})
  const [prevTagSetId, setPrevTagSetId] = useState(tagSet?.id)
  if (prevTagSetId !== tagSet?.id) {
    setPrevTagSetId(tagSet?.id)
    list.reset()
  }

  const enabled = open && Boolean(tagSet)

  const { data, isPending, isFetching } = useQuery({
    ...tagSeedListQueryOptions(tagSet?.id ?? 0, list.params),
    enabled,
  })

  const rows = useMemo(() => data?.items ?? [], [data])
  const total = data?.total ?? 0

  return (
    <Modal
      open={enabled}
      title={tagSet ? `关联数据 · ${tagSet.name}` : '关联数据'}
      onCancel={onClose}
      footer={null}
      width={760}
    >
      <div className="overflow-hidden rounded-lg border border-line">
        <Table
          rowKey="seed_id"
          dataSource={rows}
          loading={isPending || isFetching}
          pagination={list.getPagination(total)}
          size="small"
          columns={[
            {
              title: '片段 ID',
              dataIndex: 'seed_id',
              width: 100,
              render: (seedId: number) => <span className="tabular-nums">#{seedId}</span>,
            },
            {
              title: '标签值',
              dataIndex: 'value',
              render: (value: string) => (
                <span className="font-medium text-fg">{value || EMPTY_TEXT}</span>
              ),
            },
            {
              title: '打标来源',
              dataIndex: 'source',
              width: 110,
              render: (source: TagSource) => <EnumTag enumDef={TagSource} value={source} />,
            },
            {
              title: '来源说明',
              dataIndex: 'source_label',
              render: (label: string) => <span className="text-fg-2">{label || EMPTY_TEXT}</span>,
            },
            {
              title: '打标时间',
              dataIndex: 'created_at',
              width: 160,
              render: (time: string) => formatDateTime(time),
            },
          ]}
        />
      </div>
    </Modal>
  )
}
