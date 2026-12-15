import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Empty, Input, Modal, Select, Table, Tabs, Tag } from 'antd'
import { Film, RotateCcw, Search, SlidersHorizontal } from 'lucide-react'
import { useMemo, useState } from 'react'
import { datasetListQueryOptions } from '@/api/datasets'
import type { Seed, SeedListItem } from '@/api/seeds'
import { seedListQueryOptions } from '@/api/seeds'
import { EnumTag } from '@/components/EnumTag'
import type {
  SeedDataType,
  SeedModality,
  SeedSliceFilter,
  SeedStatus,
  SeedWeather,
} from '@/constants/enums'
import {
  SeedDataType as SeedDataTypeEnum,
  SeedModality as SeedModalityEnum,
  SeedSliceFilter as SeedSliceFilterEnum,
  SeedStatus as SeedStatusEnum,
  SeedWeather as SeedWeatherEnum,
} from '@/constants/enums'
import { useListParams } from '@/hooks/use-list-params'
import { SeedPickerDatasetSidebar } from './SeedPickerDatasetSidebar'
import { SEED_PICKER_CONTROL_COLUMNS, SEED_PICKER_SCENE_COLUMNS } from './seed-picker-columns'

/** 弹窗内左侧数据集筛选拉取条数上限 */
const DATASET_FETCH_SIZE = 200
/** 弹窗表格每页默认条数 */
const MODAL_PAGE_SIZE = 10

/** 弹窗内种子筛选表单条件 */
interface PickerFilters {
  status?: SeedStatus
  modalities: SeedModality[]
  weather?: SeedWeather
  hasSlice?: SeedSliceFilter
  keyword: string
}

export interface SeedPickerModalProps {
  /** 弹窗标题 */
  title?: string
  /** 单选或多选模式 */
  mode: 'single' | 'multiple'
  /** 限定项目 ID */
  projectId?: number
  /** 默认 / 限定的种子形态（scene / control） */
  dataTypeFilter?: SeedDataType
  /** 是否锁定数据形态（锁定后不可切换 Tab） */
  lockDataTypeFilter?: boolean
  /** 默认 / 限定的种子状态 */
  statusFilter?: SeedStatus
  /** 是否锁定状态筛选（锁定后展示只读提示，不可切换） */
  lockStatusFilter?: boolean
  /** 多选模式下的最大可选条数 */
  maxCount?: number
  /** 初始已选种子 ID 列表 */
  selectedIds: number[]
  /** 已知的种子对象缓存（用于跨页确认时保留完整对象） */
  knownSeeds: Map<number, Seed>
  /** 确认选择回调 */
  onConfirm: (ids: number[], seeds: Seed[]) => void
  /** 关闭弹窗回调 */
  onCancel: () => void
}

/**
 * 种子数据选择弹窗：左侧按种子数据集筛选，右侧支持 scene/control 双 Tab（可按需锁定）、
 * 状态 / 模态 / 天气 / 切片 / 关键词查询及单选 / 多选
 * @param props - 弹窗模式、筛选约束、已选状态与回调
 */
export const SeedPickerModal = ({
  title,
  mode,
  projectId,
  dataTypeFilter = 'scene',
  lockDataTypeFilter = false,
  statusFilter,
  lockStatusFilter = false,
  maxCount,
  selectedIds,
  knownSeeds,
  onConfirm,
  onCancel,
}: SeedPickerModalProps) => {
  const [activeTab, setActiveTab] = useState<SeedDataType>(dataTypeFilter)
  const [draftIds, setDraftIds] = useState<number[]>(() => selectedIds)
  const [seedCache, setSeedCache] = useState<Map<number, Seed>>(() => new Map(knownSeeds))
  const [selectedDatasetId, setSelectedDatasetId] = useState<number | null>(null)
  const [datasetKeyword, setDatasetKeyword] = useState('')

  const effectiveDataType: SeedDataType = lockDataTypeFilter ? dataTypeFilter : activeTab

  const { filters, setFilter, submit, reset, resetPage, params, getPagination } =
    useListParams<PickerFilters>(
      {
        status: statusFilter,
        modalities: [],
        keyword: '',
      },
      { manualSearch: true, pageSize: MODAL_PAGE_SIZE },
    )

  const effectiveStatus = lockStatusFilter ? statusFilter : params.status

  /* ------------------------------ 数据集列表查询 ------------------------------ */

  const { data: datasetPage, isPending: datasetsPending } = useQuery(
    datasetListQueryOptions({
      page: 1,
      pageSize: DATASET_FETCH_SIZE,
      project_id: projectId,
      type: 'seed',
    }),
  )

  const filteredDatasets = useMemo(() => {
    const items = datasetPage?.items ?? []
    const trimmed = datasetKeyword.trim().toLowerCase()
    if (!trimmed) return items
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(trimmed) ||
        (item.description ?? '').toLowerCase().includes(trimmed),
    )
  }, [datasetPage, datasetKeyword])

  /* ------------------------------- 种子列表查询 ------------------------------- */

  const queryParams = useMemo(
    () => ({
      project_id: projectId,
      dataset_id: selectedDatasetId ?? undefined,
      data_type: effectiveDataType,
      status: effectiveStatus,
      modality:
        effectiveDataType === 'scene' && params.modalities.length > 0
          ? params.modalities.join(',')
          : undefined,
      weather: params.weather,
      has_slice:
        effectiveDataType === 'scene' && params.hasSlice !== undefined
          ? params.hasSlice === 'true'
          : undefined,
      keyword: params.keyword.trim() || undefined,
      page: params.page,
      pageSize: params.pageSize,
    }),
    [projectId, selectedDatasetId, effectiveDataType, effectiveStatus, params],
  )

  const {
    data: seedPage,
    isFetching,
    isError,
    refetch,
  } = useQuery(seedListQueryOptions(queryParams))

  const rows = useMemo<SeedListItem[]>(
    () => (seedPage?.items ?? []).filter((item) => item.data_type === effectiveDataType),
    [seedPage, effectiveDataType],
  )

  /** 合并当前页与已有缓存的种子映射 */
  const mergedSeedMap = useMemo(() => {
    const next = new Map(seedCache)
    for (const seed of rows) {
      next.set(seed.id, seed)
    }
    return next
  }, [seedCache, rows])

  /** 更新草稿选中集合并同步缓存当前命中的种子对象 */
  const updateDraftSelection = (nextIds: number[], touchedRows: Seed[] = []) => {
    const clampedIds =
      mode === 'multiple' && maxCount !== undefined ? nextIds.slice(0, maxCount) : nextIds
    setDraftIds(clampedIds)
    if (touchedRows.length > 0) {
      setSeedCache((prev) => {
        const next = new Map(prev)
        for (const seed of touchedRows) next.set(seed.id, seed)
        return next
      })
    }
  }

  /** 切换单条记录的选中状态（供点击整行便捷操作） */
  const handleToggleRow = (record: SeedListItem) => {
    if (mode === 'single') {
      updateDraftSelection([record.id], [record])
      return
    }
    const exists = draftIds.includes(record.id)
    if (exists) {
      updateDraftSelection(draftIds.filter((id) => id !== record.id))
      return
    }
    if (maxCount !== undefined && draftIds.length >= maxCount) return
    updateDraftSelection([...draftIds, record.id], [record])
  }

  /** 切换左侧数据集筛选 */
  const handleSelectDataset = (datasetId: number | null) => {
    setSelectedDatasetId(datasetId)
    resetPage()
  }

  /** 切换 scene / control Tab */
  const handleTabChange = (nextKey: string) => {
    if (lockDataTypeFilter) return
    const nextTab = nextKey as SeedDataType
    if (nextTab === activeTab) return
    setActiveTab(nextTab)
    reset()
    if (lockStatusFilter && statusFilter) {
      setFilter('status', statusFilter)
    }
  }

  /** 确认提交当前草稿选择 */
  const handleConfirm = () => {
    const selectedSeeds = draftIds
      .map((id) => mergedSeedMap.get(id))
      .filter((item): item is Seed => item !== undefined)
    onConfirm(draftIds, selectedSeeds)
  }

  const isMaxReached = mode === 'multiple' && maxCount !== undefined && draftIds.length >= maxCount
  const resolvedTitle = title ?? (mode === 'single' ? '选择种子数据' : '选择种子数据（可多选）')

  return (
    <Modal
      open
      title={resolvedTitle}
      width={1120}
      destroyOnHidden
      onCancel={onCancel}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-fg-2">
            <span>
              已选 <strong className="text-fg tabular-nums">{draftIds.length}</strong> 条
              {mode === 'multiple' && maxCount !== undefined ? ` / 最多 ${maxCount} 条` : ''}
            </span>
            {draftIds.length > 0 && (
              <Button type="link" size="small" onClick={() => setDraftIds([])}>
                清空已选
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={onCancel}>取消</Button>
            <Button type="primary" disabled={draftIds.length === 0} onClick={handleConfirm}>
              确定选择
            </Button>
          </div>
        </div>
      }
    >
      <div className="grid gap-4 pt-2 lg:grid-cols-[236px_minmax(0,1fr)]">
        {/* 左侧：按种子数据集筛选 */}
        <SeedPickerDatasetSidebar
          datasets={filteredDatasets}
          loading={datasetsPending}
          selectedDatasetId={selectedDatasetId}
          keyword={datasetKeyword}
          onKeywordChange={setDatasetKeyword}
          onSelect={handleSelectDataset}
        />

        {/* 右侧：scene/control Tab + 筛选栏 + 种子表格 */}
        <div className="flex min-w-0 flex-col gap-3">
          {lockDataTypeFilter ? (
            <div className="flex items-center justify-between border-b border-line pb-2">
              <div className="flex items-center gap-2">
                <EnumTag enumDef={SeedDataTypeEnum} value={effectiveDataType} />
                <span className="text-xs text-fg-3">
                  当前业务场景已限定仅选择 {SeedDataTypeEnum.getLabel(effectiveDataType)}
                </span>
              </div>
            </div>
          ) : (
            <Tabs
              size="small"
              activeKey={effectiveDataType}
              onChange={handleTabChange}
              className="[&_.ant-tabs-nav]:!mb-0"
              items={[
                {
                  key: 'scene',
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <Film size={14} strokeWidth={1.75} aria-hidden />
                      scene 数据
                    </span>
                  ),
                },
                {
                  key: 'control',
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <SlidersHorizontal size={14} strokeWidth={1.75} aria-hidden />
                      control 数据
                    </span>
                  ),
                },
              ]}
            />
          )}

          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-sunken/40 p-2.5">
            {lockStatusFilter && statusFilter ? (
              <Tag color="success" className="me-0">
                仅显示{SeedStatusEnum.getLabel(statusFilter)}种子
              </Tag>
            ) : (
              <Select
                aria-label="种子状态筛选"
                size="small"
                className="w-28"
                placeholder="全部状态"
                allowClear
                value={filters.status}
                onChange={(value) => setFilter('status', value)}
                options={SeedStatusEnum.options}
              />
            )}

            {effectiveDataType === 'scene' && (
              <Select
                aria-label="模态筛选"
                size="small"
                mode="multiple"
                maxTagCount="responsive"
                className="min-w-36"
                placeholder="按模态筛选"
                allowClear
                value={filters.modalities}
                onChange={(value) => setFilter('modalities', value)}
                options={SeedModalityEnum.options}
              />
            )}

            <Select
              aria-label="天气筛选"
              size="small"
              className="w-24"
              placeholder="天气"
              allowClear
              value={filters.weather}
              onChange={(value) => setFilter('weather', value)}
              options={SeedWeatherEnum.options}
            />

            {effectiveDataType === 'scene' && (
              <Select
                aria-label="切片筛选"
                size="small"
                className="w-28"
                placeholder="切片"
                allowClear
                value={filters.hasSlice}
                onChange={(value) => setFilter('hasSlice', value)}
                options={SeedSliceFilterEnum.options}
              />
            )}

            <Input
              aria-label="关键词搜索"
              size="small"
              className="min-w-40 flex-1"
              placeholder={
                effectiveDataType === 'scene'
                  ? '搜索种子 ID / 路径 / 标签'
                  : '搜索种子 ID / 来源片段 / 标签'
              }
              allowClear
              maxLength={64}
              value={filters.keyword}
              onChange={(event) => setFilter('keyword', event.target.value)}
              onPressEnter={submit}
            />

            <div className="flex items-center gap-1.5">
              <Button
                size="small"
                type="primary"
                icon={<Search size={13} strokeWidth={1.75} />}
                onClick={submit}
              >
                查询
              </Button>
              <Button
                size="small"
                icon={<RotateCcw size={13} strokeWidth={1.75} />}
                onClick={() => {
                  reset()
                  if (lockStatusFilter && statusFilter) {
                    setFilter('status', statusFilter)
                  }
                }}
              >
                重置
              </Button>
            </div>
          </div>

          {isError && (
            <Alert
              type="error"
              showIcon
              title="种子列表加载失败"
              action={
                <Button size="small" onClick={() => void refetch()}>
                  重试
                </Button>
              }
            />
          )}

          <Table<SeedListItem>
            rowKey="id"
            size="small"
            columns={
              effectiveDataType === 'scene'
                ? SEED_PICKER_SCENE_COLUMNS
                : SEED_PICKER_CONTROL_COLUMNS
            }
            dataSource={rows}
            loading={isFetching}
            pagination={{
              ...getPagination(seedPage?.total ?? 0),
              size: 'small',
              pageSizeOptions: [10, 20, 50],
            }}
            scroll={{ x: 820, y: 340 }}
            locale={{ emptyText: <Empty description="暂无符合条件的种子数据" /> }}
            rowSelection={{
              type: mode === 'single' ? 'radio' : 'checkbox',
              selectedRowKeys: draftIds,
              preserveSelectedRowKeys: true,
              getCheckboxProps: (record) => ({
                disabled: isMaxReached && !draftIds.includes(record.id),
              }),
              onChange: (keys, selectedRows) => {
                updateDraftSelection(
                  keys.map((key) => Number(key)),
                  selectedRows.filter((row): row is SeedListItem => Boolean(row)),
                )
              },
            }}
            onRow={(record) => ({
              onClick: () => handleToggleRow(record),
              className: 'cursor-pointer',
            })}
          />
        </div>
      </div>
    </Modal>
  )
}
