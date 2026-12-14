import { useQuery } from '@tanstack/react-query'
import { Button, Table } from 'antd'
import { Sprout, WandSparkles } from 'lucide-react'
import type { ReactNode } from 'react'
import { useMemo, useState } from 'react'
import type { Dataset } from '@/api/datasets'
import { datasetListQueryOptions } from '@/api/datasets'
import { EnumTag } from '@/components/EnumTag'
import type { DatasetType } from '@/constants/enums'
import { EnabledState } from '@/constants/enums'
import { EMPTY_TEXT, formatBytes, formatDateTime, formatNumber } from '@/lib/format'

/** 默认每页条数 */
const PAGE_SIZE = 20

interface DatasetGroupTableProps {
  /** 数据集类型：决定标题、视觉强调色与查询条件 */
  type: DatasetType
  /** 顶栏当前所属项目 ID */
  projectId?: number
  /** 状态筛选 */
  state?: EnabledState
  /** 关键词筛选 */
  keyword?: string
  /** 项目 ID → 项目名称映射 */
  projectNameMap: ReadonlyMap<number, string>
  /** 编辑数据集 */
  onEdit: (dataset: Dataset) => void
  /** 切换启用 / 停用 */
  onToggleStatus: (dataset: Dataset) => void
}

/** 不同数据集类型的视觉与文案配置：通过顶部色条、头栏浅底、图标徽章与行首色点明显区分 */
const TYPE_META: Record<
  DatasetType,
  {
    title: string
    subtitle: string
    icon: ReactNode
    cardAccent: string
    headerBg: string
    iconChip: string
    countBadge: string
    dot: string
  }
> = {
  seed: {
    title: '种子数据集',
    subtitle: '真实采集与接入的原始种子数据分类',
    icon: <Sprout size={18} strokeWidth={1.75} />,
    cardAccent: 'border-t-2 border-t-primary',
    headerBg: 'bg-primary-soft/45',
    iconChip: 'bg-primary-soft text-primary ring-1 ring-primary/20',
    countBadge: 'border-primary/25 bg-card text-primary',
    dot: 'bg-primary',
  },
  synthetic: {
    title: '合成数据集',
    subtitle: '通过场景泛化与生成任务产出的合成数据分类',
    icon: <WandSparkles size={18} strokeWidth={1.75} />,
    cardAccent: 'border-t-2 border-t-purple',
    headerBg: 'bg-purple-soft/45',
    iconChip: 'bg-purple-soft text-purple ring-1 ring-purple/20',
    countBadge: 'border-purple/25 bg-card text-purple',
    dot: 'bg-purple',
  },
}

/**
 * 单类型数据集表格卡片：按当前页签对应的数据集类型拉取分页数据并展示专属视觉标识
 * @param props - 数据集类型、筛选条件与操作回调
 */
export const DatasetGroupTable = ({
  type,
  projectId,
  state,
  keyword,
  projectNameMap,
  onEdit,
  onToggleStatus,
}: DatasetGroupTableProps) => {
  const meta = TYPE_META[type]
  const [pagination, setPagination] = useState({ page: 1, pageSize: PAGE_SIZE })

  /** 筛选条件、类型或所属项目变化时回到第一页 */
  const filterKey = `${type}|${projectId ?? ''}|${state ?? ''}|${keyword ?? ''}`
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey)
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey)
    setPagination((prev) => ({ ...prev, page: 1 }))
  }

  const { data, isFetching } = useQuery(
    datasetListQueryOptions({
      project_id: projectId,
      type,
      state,
      keyword: keyword?.trim() || undefined,
      page: pagination.page,
      pageSize: pagination.pageSize,
    }),
  )

  const items = useMemo(() => data?.items ?? [], [data])
  const total = data?.total ?? 0

  return (
    <section
      className={`overflow-hidden rounded-xl border border-line bg-card shadow-card ${meta.cardAccent}`}
    >
      <div
        className={`flex flex-wrap items-center gap-3 border-b border-line px-5 py-3.5 ${meta.headerBg}`}
      >
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${meta.iconChip}`}
        >
          {meta.icon}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] leading-5 font-semibold text-fg">{meta.title}</h2>
            <span
              className={`rounded-full border px-2 py-0.5 text-xs font-medium tabular-nums ${meta.countBadge}`}
            >
              共 {total} 个
            </span>
          </div>
          <p className="mt-0.5 text-xs text-fg-2">{meta.subtitle}</p>
        </div>
      </div>

      <Table<Dataset>
        rowKey="id"
        dataSource={items}
        loading={isFetching}
        scroll={{ x: 980 }}
        pagination={{
          current: pagination.page,
          pageSize: pagination.pageSize,
          total,
          showSizeChanger: true,
          showTotal: (count) => `共 ${count} 条`,
          className: 'px-4',
          onChange: (page, pageSize) =>
            setPagination({ page: pageSize === pagination.pageSize ? page : 1, pageSize }),
        }}
        columns={[
          {
            title: '数据集名称',
            dataIndex: 'name',
            fixed: 'left',
            width: 210,
            render: (name: string) => (
              <div className="flex items-center gap-2">
                <i aria-hidden className={`size-2 shrink-0 rounded-full ${meta.dot}`} />
                <span className="truncate font-medium text-fg">{name}</span>
              </div>
            ),
          },
          {
            title: '描述',
            dataIndex: 'description',
            ellipsis: true,
            render: (description: string | null) => (
              <span className="text-fg-2">{description || EMPTY_TEXT}</span>
            ),
          },
          {
            title: '所属项目',
            dataIndex: 'project_id',
            width: 150,
            ellipsis: true,
            render: (id: number) => (
              <span className="text-fg-2">{projectNameMap.get(id) ?? String(id)}</span>
            ),
          },
          {
            title: '片段数',
            dataIndex: 'member_count',
            width: 100,
            render: (count: number | null | undefined) => (
              <span className="text-fg-2 tabular-nums">{formatNumber(count)}</span>
            ),
          },
          {
            title: '数据大小',
            dataIndex: 'size_bytes',
            width: 110,
            render: (bytes: number) => (
              <span className="text-fg-2 tabular-nums">{formatBytes(bytes)}</span>
            ),
          },
          {
            title: '状态',
            dataIndex: 'state',
            width: 96,
            render: (itemState: EnabledState) => (
              <EnumTag enumDef={EnabledState} value={itemState} />
            ),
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
            width: 120,
            fixed: 'end',
            render: (_, dataset) => (
              <div className="-ms-2 flex items-center">
                <Button type="link" size="small" onClick={() => onEdit(dataset)}>
                  编辑
                </Button>
                <Button
                  type="link"
                  size="small"
                  danger={dataset.state === 'enabled'}
                  onClick={() => onToggleStatus(dataset)}
                >
                  {dataset.state === 'enabled' ? '停用' : '启用'}
                </Button>
              </div>
            ),
          },
        ]}
      />
    </section>
  )
}
