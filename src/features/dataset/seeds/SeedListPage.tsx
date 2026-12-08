import { useQuery } from '@tanstack/react-query'
import { Input, Select } from 'antd'
import { useMemo, useState } from 'react'
import { datasetListQueryOptions } from '@/api/datasets'
import { seedListQueryOptions } from '@/api/seeds'
import { FilterBar, FilterField } from '@/components/FilterBar'
import { PageHeader } from '@/components/PageHeader'
import type { SeedModality, SeedStatus } from '@/constants/enums'
import { SeedModality as SeedModalityEnum, SeedStatus as SeedStatusEnum } from '@/constants/enums'
import { useListParams } from '@/hooks/use-list-params'
import { useAppStore } from '@/stores/app-store'
import { SeedDatasetFilterPanel } from './components/SeedDatasetFilterPanel'
import { SeedTable } from './components/SeedTable'

/** 左侧数据集筛选面板一次拉取的数据集条数上限（后端单页上限） */
const DATASET_PANEL_SIZE = 200

/** 种子列表筛选栏条件 */
interface SeedFilters {
  status?: SeedStatus
  /** 多选模态（请求时以逗号拼接，后端按 AND 筛选） */
  modalities: SeedModality[]
  /** 关键词（ID 精确 / source_ref 模糊 / tags 包含） */
  keyword: string
}

/** 种子数据列表页（接口：GET /api/v1/seeds，参考 docs/原型/M4数据集管理_原型.html） */
export const SeedListPage = () => {
  const currentProjectId = useAppStore((s) => s.currentProjectId)
  /** 顶栏当前项目对应的数字 ID；未选择项目时为 undefined */
  const projectId = Number(currentProjectId) || undefined

  /* ------------------------------ 数据集筛选面板 ------------------------------ */

  const { data: datasetPage, isPending: datasetsPending } = useQuery(
    datasetListQueryOptions({
      page: 1,
      pageSize: DATASET_PANEL_SIZE,
      project_id: projectId,
      type: 'seed',
    }),
  )
  const datasets = useMemo(() => datasetPage?.items ?? [], [datasetPage])

  /** 左侧选中的数据集 ID（按当前项目作用域保存，切换项目时自动复位为全部片段） */
  const [selection, setSelection] = useState<{
    projectId: number | undefined
    datasetId: number | null
  }>({ projectId, datasetId: null })

  const selectedDatasetId = selection.projectId === projectId ? selection.datasetId : null

  const selectedDataset = useMemo(
    () => datasets.find((dataset) => dataset.id === selectedDatasetId) ?? null,
    [datasets, selectedDatasetId],
  )

  /* -------------------------------- 种子列表 -------------------------------- */

  const { filters, setFilter, submit, reset, resetPage, params, getPagination } =
    useListParams<SeedFilters>({ modalities: [], keyword: '' }, { manualSearch: true })

  const queryParams = useMemo(
    () => ({
      project_id: projectId,
      dataset_id: selectedDataset?.id,
      status: params.status,
      modality: params.modalities.length > 0 ? params.modalities.join(',') : undefined,
      keyword: params.keyword.trim() || undefined,
      page: params.page,
      pageSize: params.pageSize,
    }),
    [projectId, selectedDataset?.id, params],
  )

  const { data: seedPage, isFetching } = useQuery(seedListQueryOptions(queryParams))

  /** 切换左侧数据集筛选时立即回到第一页 */
  const handleSelectDataset = (datasetId: number | null) => {
    setSelection({ projectId, datasetId })
    resetPage()
  }

  return (
    <>
      <PageHeader
        title="种子数据"
        description="数据处理产出的种子片段在此统一查看，作为生成任务的输入原料；可从左侧按数据集筛选。"
      />

      <div className="grid items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <SeedDatasetFilterPanel
          datasets={datasets}
          selectedId={selectedDataset?.id ?? null}
          loading={datasetsPending}
          onSelect={handleSelectDataset}
        />

        <div className="min-w-0">
          <FilterBar onSearch={submit} onReset={reset}>
            <FilterField label="状态">
              <Select
                aria-label="状态"
                className="w-32"
                placeholder="全部"
                allowClear
                value={filters.status}
                onChange={(value) => setFilter('status', value)}
                options={SeedStatusEnum.options}
              />
            </FilterField>
            <FilterField label="模态">
              <Select
                aria-label="模态"
                mode="multiple"
                maxTagCount="responsive"
                className="min-w-44"
                placeholder="全部"
                allowClear
                value={filters.modalities}
                onChange={(value) => setFilter('modalities', value)}
                options={SeedModalityEnum.options}
              />
            </FilterField>
            <FilterField label="关键词">
              <Input
                className="w-60"
                placeholder="ID / 产物路径 / 标签"
                allowClear
                maxLength={64}
                value={filters.keyword}
                onChange={(event) => setFilter('keyword', event.target.value)}
                onPressEnter={submit}
              />
            </FilterField>
          </FilterBar>

          <SeedTable
            data={seedPage?.items ?? []}
            loading={isFetching}
            pagination={getPagination(seedPage?.total ?? 0)}
            datasetName={selectedDataset?.name}
            onClearDataset={() => handleSelectDataset(null)}
          />
        </div>
      </div>
    </>
  )
}
