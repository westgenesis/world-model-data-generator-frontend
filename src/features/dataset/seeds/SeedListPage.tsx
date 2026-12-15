import { useQuery } from '@tanstack/react-query'
import { Button, Input, Select, Tabs } from 'antd'
import { Film, SlidersHorizontal, Tags, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { datasetListQueryOptions } from '@/api/datasets'
import type { SeedControl, SeedScene } from '@/api/seeds'
import { seedListQueryOptions, seedStatsQueryOptions } from '@/api/seeds'
import { FilterBar, FilterField } from '@/components/FilterBar'
import { PageHeader } from '@/components/PageHeader'
import type {
  SeedDataType,
  SeedModality,
  SeedSliceFilter,
  SeedStatus,
  SeedWeather,
} from '@/constants/enums'
import {
  SeedModality as SeedModalityEnum,
  SeedSliceFilter as SeedSliceFilterEnum,
  SeedStatus as SeedStatusEnum,
  SeedWeather as SeedWeatherEnum,
} from '@/constants/enums'
import { useListParams } from '@/hooks/use-list-params'
import { formatNumber } from '@/lib/format'
import { useAppStore } from '@/stores/app-store'
import { SeedBatchTagModal } from './components/SeedBatchTagModal'
import { SeedControlTable } from './components/SeedControlTable'
import { SeedDatasetFilterPanel } from './components/SeedDatasetFilterPanel'
import { SeedSceneTable } from './components/SeedSceneTable'
import { SeedStatsBar } from './components/SeedStatsBar'
import { getSeedDisplayName } from './seed-helpers'

/** 左侧数据集筛选面板一次拉取的数据集条数上限（后端单页上限） */
const DATASET_PANEL_SIZE = 200

/** 种子列表筛选栏条件 */
interface SeedFilters {
  status?: SeedStatus
  /** 多选模态（请求时以逗号拼接，后端按 AND 筛选） */
  modalities: SeedModality[]
  /** 天气标签筛选 */
  weather?: SeedWeather
  /** 切片筛选（字符串形式，提交时映射为 boolean） */
  hasSlice?: SeedSliceFilter
  /** 关键词（ID 精确 / source_ref 模糊 / tags 包含） */
  keyword: string
}

/** 批量 / 单条打标目标态 */
interface TagModalState {
  open: boolean
  seedIds: number[]
  targetLabel?: string
}

/**
 * 种子数据列表页（M4 重构：顶部六卡统计 + 左侧数据集筛选 + 右侧 scene/control 双 Tab + 批量打标签）
 */
export const SeedListPage = () => {
  const currentProjectId = useAppStore((s) => s.currentProjectId)
  /** 顶栏当前项目对应的数字 ID；未选择项目时为 undefined */
  const projectId = Number(currentProjectId) || undefined

  const [activeTab, setActiveTab] = useState<SeedDataType>('scene')
  const [selectedRowKeys, setSelectedRowKeys] = useState<number[]>([])
  const [tagModal, setTagModal] = useState<TagModalState>({ open: false, seedIds: [] })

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

  /* -------------------------------- 顶部统计 -------------------------------- */

  const { data: stats } = useQuery(
    seedStatsQueryOptions({ project_id: projectId, dataset_id: selectedDataset?.id }),
  )

  /* -------------------------------- 种子列表 -------------------------------- */

  const { filters, setFilter, submit, reset, resetPage, params, getPagination } =
    useListParams<SeedFilters>({ modalities: [], keyword: '' }, { manualSearch: true })

  const queryParams = useMemo(
    () => ({
      project_id: projectId,
      dataset_id: selectedDataset?.id,
      data_type: activeTab,
      status: params.status,
      modality:
        activeTab === 'scene' && params.modalities.length > 0
          ? params.modalities.join(',')
          : undefined,
      weather: params.weather,
      has_slice:
        activeTab === 'scene' && params.hasSlice !== undefined
          ? params.hasSlice === 'true'
          : undefined,
      keyword: params.keyword.trim() || undefined,
      page: params.page,
      pageSize: params.pageSize,
    }),
    [projectId, selectedDataset?.id, activeTab, params],
  )

  const { data: seedPage, isFetching } = useQuery(seedListQueryOptions(queryParams))

  const sceneRows = useMemo(
    () => (seedPage?.items ?? []).filter((item): item is SeedScene => item.data_type === 'scene'),
    [seedPage],
  )

  const controlRows = useMemo(
    () =>
      (seedPage?.items ?? []).filter((item): item is SeedControl => item.data_type === 'control'),
    [seedPage],
  )

  /** 切换左侧数据集筛选时立即回到第一页并清空勾选 */
  const handleSelectDataset = (datasetId: number | null) => {
    setSelection({ projectId, datasetId })
    setSelectedRowKeys([])
    resetPage()
  }

  /** 切换 scene / control Tab 时重置筛选与勾选，避免 scene 专有条件污染 control 查询 */
  const handleTabChange = (nextKey: string) => {
    const nextTab = nextKey as SeedDataType
    if (nextTab === activeTab) return
    setActiveTab(nextTab)
    setSelectedRowKeys([])
    reset()
  }

  /** 打开单条片段打标弹窗 */
  const handleTagSingle = (seed: SeedScene | SeedControl) => {
    setTagModal({
      open: true,
      seedIds: [seed.id],
      targetLabel: getSeedDisplayName(seed.name),
    })
  }

  /** 打开批量打标弹窗 */
  const handleOpenBatchTag = () => {
    if (selectedRowKeys.length === 0) return
    setTagModal({ open: true, seedIds: selectedRowKeys })
  }

  return (
    <>
      <PageHeader
        title="种子数据"
        description="数据处理产出的片段在此统一管理，作为生成与增强泛化任务的输入原料；种子数据包含逐帧多视角图像与点云帧，按 scene 与 control 两类组织。"
      />

      <SeedStatsBar projectId={projectId} datasetId={selectedDataset?.id} />

      <div className="grid items-start gap-4 lg:grid-cols-[288px_minmax(0,1fr)]">
        <SeedDatasetFilterPanel
          datasets={datasets}
          selectedId={selectedDataset?.id ?? null}
          loading={datasetsPending}
          onSelect={handleSelectDataset}
        />

        <div className="min-w-0">
          <Tabs
            activeKey={activeTab}
            onChange={handleTabChange}
            className="mb-1"
            items={[
              {
                key: 'scene',
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <Film size={15} strokeWidth={1.75} aria-hidden />
                    <span>scene 数据</span>
                    {stats && (
                      <span className="rounded bg-sunken px-1.5 py-0.5 text-xs text-fg-3 tabular-nums">
                        {formatNumber(stats.scene_count)}
                      </span>
                    )}
                  </span>
                ),
              },
              {
                key: 'control',
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <SlidersHorizontal size={15} strokeWidth={1.75} aria-hidden />
                    <span>control 数据</span>
                    {stats && (
                      <span className="rounded bg-sunken px-1.5 py-0.5 text-xs text-fg-3 tabular-nums">
                        {formatNumber(stats.control_count)}
                      </span>
                    )}
                  </span>
                ),
              },
            ]}
          />

          <FilterBar onSearch={submit} onReset={reset}>
            <FilterField label="关键词">
              <Input
                className="w-56"
                placeholder={
                  activeTab === 'scene' ? 'ID / 产物路径 / 标签' : 'ID / 来源片段 / 标签'
                }
                allowClear
                maxLength={64}
                value={filters.keyword}
                onChange={(event) => setFilter('keyword', event.target.value)}
                onPressEnter={submit}
              />
            </FilterField>

            <FilterField label="处理状态">
              <Select
                aria-label="处理状态"
                className="w-32"
                placeholder="全部"
                allowClear
                value={filters.status}
                onChange={(value) => setFilter('status', value)}
                options={SeedStatusEnum.options}
              />
            </FilterField>

            {activeTab === 'scene' && (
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
            )}

            <FilterField label="天气">
              <Select
                aria-label="天气"
                className="w-28"
                placeholder="全部"
                allowClear
                value={filters.weather}
                onChange={(value) => setFilter('weather', value)}
                options={SeedWeatherEnum.options}
              />
            </FilterField>

            {activeTab === 'scene' && (
              <FilterField label="切片">
                <Select
                  aria-label="切片"
                  className="w-32"
                  placeholder="全部"
                  allowClear
                  value={filters.hasSlice}
                  onChange={(value) => setFilter('hasSlice', value)}
                  options={SeedSliceFilterEnum.options}
                />
              </FilterField>
            )}
          </FilterBar>

          {selectedRowKeys.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary-soft/60 px-4 py-2.5">
              <span className="text-xs font-medium text-fg">
                已选择{' '}
                <strong className="text-primary tabular-nums">{selectedRowKeys.length}</strong>{' '}
                个片段
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="small"
                  type="primary"
                  icon={<Tags size={13} strokeWidth={1.75} aria-hidden />}
                  onClick={handleOpenBatchTag}
                >
                  批量打标签
                </Button>
                <Button
                  size="small"
                  icon={<X size={13} strokeWidth={1.75} aria-hidden />}
                  onClick={() => setSelectedRowKeys([])}
                >
                  取消选择
                </Button>
              </div>
            </div>
          )}

          {activeTab === 'scene' ? (
            <SeedSceneTable
              data={sceneRows}
              loading={isFetching}
              pagination={getPagination(seedPage?.total ?? 0)}
              datasetName={selectedDataset?.name}
              onClearDataset={() => handleSelectDataset(null)}
              selectedRowKeys={selectedRowKeys}
              onSelectChange={setSelectedRowKeys}
              onTagSingle={handleTagSingle}
            />
          ) : (
            <SeedControlTable
              data={controlRows}
              loading={isFetching}
              pagination={getPagination(seedPage?.total ?? 0)}
              datasetName={selectedDataset?.name}
              onClearDataset={() => handleSelectDataset(null)}
              selectedRowKeys={selectedRowKeys}
              onSelectChange={setSelectedRowKeys}
              onTagSingle={handleTagSingle}
            />
          )}
        </div>
      </div>

      <SeedBatchTagModal
        open={tagModal.open}
        seedIds={tagModal.seedIds}
        targetLabel={tagModal.targetLabel}
        onClose={() => setTagModal((prev) => ({ ...prev, open: false }))}
        onSuccess={() => {
          if (tagModal.seedIds.length > 1) setSelectedRowKeys([])
        }}
      />
    </>
  )
}
