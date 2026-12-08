import { useQuery } from '@tanstack/react-query'
import type { TabsProps } from 'antd'
import { Button, Input, Select, Tabs } from 'antd'
import { Plus, Sprout, WandSparkles } from 'lucide-react'
import type { ReactNode } from 'react'
import { useMemo, useState } from 'react'
import type { Dataset } from '@/api/datasets'
import { DATASETS_QUERY_KEY, updateDataset } from '@/api/datasets'
import { projectOptionsQueryOptions } from '@/api/projects'
import { FilterBar, FilterField } from '@/components/FilterBar'
import { PageHeader } from '@/components/PageHeader'
import type { DatasetType, EnabledState } from '@/constants/enums'
import { EnabledState as EnabledStateEnum } from '@/constants/enums'
import { useActionMutation } from '@/hooks/use-action-mutation'
import { useDrawerState } from '@/hooks/use-drawer-state'
import { useAppStore } from '@/stores/app-store'
import { DatasetFormDrawer } from './components/DatasetFormDrawer'
import { DatasetGroupTable } from './components/DatasetGroupTable'

/** 数据分类列表筛选条件 */
interface DatasetFilters {
  state?: EnabledState
  keyword: string
}

const INITIAL_FILTERS: DatasetFilters = { keyword: '' }

/**
 * 渲染带类型强调色图标的页签标题，明显区分种子数据集与合成数据集
 * @param icon - 类型图标
 * @param chipClass - 图标底色样式
 * @param label - 页签名称
 */
const renderTabLabel = (icon: ReactNode, chipClass: string, label: string) => (
  <span className="inline-flex items-center gap-2">
    <span
      aria-hidden
      className={`inline-flex size-5 shrink-0 items-center justify-center rounded ${chipClass}`}
    >
      {icon}
    </span>
    <span className="font-medium">{label}</span>
  </span>
)

/** 页签配置：固定为种子数据集与合成数据集两支 */
const TAB_ITEMS: NonNullable<TabsProps['items']> = [
  {
    key: 'seed' satisfies DatasetType,
    label: renderTabLabel(
      <Sprout size={13} strokeWidth={2} />,
      'bg-primary-soft text-primary',
      '种子数据集',
    ),
  },
  {
    key: 'synthetic' satisfies DatasetType,
    label: renderTabLabel(
      <WandSparkles size={13} strokeWidth={2} />,
      'bg-purple-soft text-purple',
      '合成数据集',
    ),
  },
]

/** 数据分类页面：通过页签切换种子数据集与合成数据集，以表格展示（接口：/v1/datasets） */
export const DataCategoriesPage = () => {
  const currentProjectId = useAppStore((s) => s.currentProjectId)
  /** 顶栏当前项目对应的数字 ID；未选择项目时为 undefined */
  const projectId = Number(currentProjectId) || undefined

  const { data: projects = [] } = useQuery(projectOptionsQueryOptions)
  const projectNameMap = useMemo(
    () => new Map(projects.map((project) => [project.id, project.name])),
    [projects],
  )

  const [activeType, setActiveType] = useState<DatasetType>('seed')
  const [filters, setFilters] = useState<DatasetFilters>(INITIAL_FILTERS)
  const [applied, setApplied] = useState<DatasetFilters>(INITIAL_FILTERS)

  const handleSearch = () => setApplied(filters)
  const handleReset = () => {
    setFilters(INITIAL_FILTERS)
    setApplied(INITIAL_FILTERS)
  }

  const datasetDrawer = useDrawerState<Dataset>()

  const toggleDataset = useActionMutation({
    mutationFn: (dataset: Dataset) =>
      updateDataset(dataset.id, {
        state: dataset.state === 'enabled' ? 'disabled' : 'enabled',
      }),
    successMessage: (_, dataset) => (dataset.state === 'enabled' ? '数据集已停用' : '数据集已启用'),
    invalidateKeys: [DATASETS_QUERY_KEY],
  })

  return (
    <>
      <PageHeader
        title="数据分类"
        description="按种子数据集与合成数据集分类维护当前项目下的数据集，支持新建、编辑与启停管理。"
        extra={
          <Button
            type="primary"
            icon={<Plus size={16} strokeWidth={1.75} />}
            onClick={() => datasetDrawer.show()}
          >
            {activeType === 'seed' ? '新建种子数据集' : '新建合成数据集'}
          </Button>
        }
      />

      <Tabs
        activeKey={activeType}
        onChange={(key) => setActiveType(key as DatasetType)}
        items={TAB_ITEMS}
      />

      <FilterBar onSearch={handleSearch} onReset={handleReset}>
        <FilterField label="状态">
          <Select
            className="w-32"
            placeholder="全部"
            allowClear
            value={filters.state}
            onChange={(value) => setFilters((prev) => ({ ...prev, state: value }))}
            options={EnabledStateEnum.options}
          />
        </FilterField>
        <FilterField label="关键词">
          <Input
            className="w-56"
            placeholder="数据集名称"
            allowClear
            maxLength={64}
            value={filters.keyword}
            onChange={(event) => setFilters((prev) => ({ ...prev, keyword: event.target.value }))}
            onPressEnter={handleSearch}
          />
        </FilterField>
      </FilterBar>

      <DatasetGroupTable
        type={activeType}
        projectId={projectId}
        state={applied.state}
        keyword={applied.keyword}
        projectNameMap={projectNameMap}
        onEdit={datasetDrawer.show}
        onToggleStatus={toggleDataset.mutate}
      />

      <DatasetFormDrawer
        open={datasetDrawer.open}
        dataset={datasetDrawer.record}
        defaultType={activeType}
        onClose={datasetDrawer.close}
      />
    </>
  )
}
