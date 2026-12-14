import { useQuery } from '@tanstack/react-query'
import { Alert, Button, DatePicker, Select } from 'antd'
import type { Dayjs } from 'dayjs'
import { useMemo } from 'react'
import type { AlertRecordListItem, AlertRecordListParams } from '@/api/alerts'
import {
  alertRecordListQueryOptions,
  alertStrategyListQueryOptions,
  alertTypesQueryOptions,
} from '@/api/alerts'
import { projectOptionsQueryOptions } from '@/api/projects'
import { FilterBar, FilterField } from '@/components/FilterBar'
import type { AlertHandling, AlertLevel, AlertRecordStatus } from '@/constants/enums'
import {
  AlertHandling as AlertHandlingEnum,
  AlertLevel as AlertLevelEnum,
  AlertRecordStatus as AlertRecordStatusEnum,
} from '@/constants/enums'
import { ProjectSelect } from '@/features/user-service/components/ProjectSelect'
import { useDrawerState } from '@/hooks/use-drawer-state'
import { useListParams } from '@/hooks/use-list-params'
import { getErrorMessage } from '@/lib/http'
import { AlertRecordDetailDrawer } from './AlertRecordDetailDrawer'
import { AlertRecordHandleModal } from './AlertRecordHandleModal'
import { AlertRecordTable } from './AlertRecordTable'

/** 触发记录筛选栏表单态 */
interface RecordFilters {
  level?: AlertLevel
  status?: AlertRecordStatus
  handling?: AlertHandling
  type_code?: string
  strategy_id?: number
  project_id?: number
  period: [Dayjs | null, Dayjs | null] | null
}

/** 筛选条件初始值 */
const createInitialFilters = (): RecordFilters => ({
  period: null,
})

/** 触发记录页签（查询列表、查看详情与投递明细、人工处置） */
export const AlertRecordsTab = () => {
  const { filters, setFilter, submit, reset, params, getPagination } = useListParams<RecordFilters>(
    createInitialFilters(),
    { manualSearch: true },
  )

  const listParams: AlertRecordListParams = useMemo(
    () => ({
      level: params.level,
      status: params.status,
      handling: params.handling,
      type_code: params.type_code,
      strategy_id: params.strategy_id,
      project_id: params.project_id,
      start: params.period?.[0]?.toISOString(),
      end: params.period?.[1]?.toISOString(),
      page: params.page,
      pageSize: params.pageSize,
    }),
    [params],
  )

  const recordsQuery = useQuery(alertRecordListQueryOptions(listParams))
  const { data: alertTypes = [] } = useQuery(alertTypesQueryOptions)
  const { data: strategies = [] } = useQuery(alertStrategyListQueryOptions({}))
  const { data: projects = [] } = useQuery(projectOptionsQueryOptions)

  const detailDrawer = useDrawerState<AlertRecordListItem>()
  const handleModal = useDrawerState<AlertRecordListItem>()

  const typeNameMap = useMemo(
    () => new Map<string, string>(alertTypes.map((item) => [item.code, item.name])),
    [alertTypes],
  )

  const projectNameMap = useMemo(
    () => new Map<number, string>(projects.map((project) => [project.id, project.name])),
    [projects],
  )

  const typeOptions = useMemo(
    () =>
      alertTypes.map((item) => ({
        value: item.code,
        label: `${item.name}（${item.module}）`,
      })),
    [alertTypes],
  )

  const strategyOptions = useMemo(
    () =>
      strategies.map((item) => ({
        value: item.strategy_id,
        label: item.name,
      })),
    [strategies],
  )

  const total = recordsQuery.data?.total ?? 0
  const records = recordsQuery.data?.items ?? []

  return (
    <>
      <FilterBar onSearch={submit} onReset={reset}>
        <FilterField label="级别">
          <Select
            className="w-28"
            placeholder="全部"
            allowClear
            value={filters.level}
            onChange={(value) => setFilter('level', value)}
            options={AlertLevelEnum.options}
          />
        </FilterField>
        <FilterField label="触发状态">
          <Select
            className="w-28"
            placeholder="全部"
            allowClear
            value={filters.status}
            onChange={(value) => setFilter('status', value)}
            options={AlertRecordStatusEnum.options}
          />
        </FilterField>
        <FilterField label="处置状态">
          <Select
            className="w-28"
            placeholder="全部"
            allowClear
            value={filters.handling}
            onChange={(value) => setFilter('handling', value)}
            options={AlertHandlingEnum.options}
          />
        </FilterField>
        <FilterField label="告警类型">
          <Select
            className="w-48"
            placeholder="全部"
            allowClear
            showSearch={{ optionFilterProp: 'label' }}
            value={filters.type_code}
            onChange={(value) => setFilter('type_code', value)}
            options={typeOptions}
          />
        </FilterField>
        <FilterField label="所属策略">
          <Select
            className="w-48"
            placeholder="全部"
            allowClear
            showSearch={{ optionFilterProp: 'label' }}
            value={filters.strategy_id}
            onChange={(value) => setFilter('strategy_id', value)}
            options={strategyOptions}
          />
        </FilterField>
        <FilterField label="所属项目">
          <ProjectSelect
            className="w-44"
            placeholder="全部"
            allowClear
            value={filters.project_id}
            onChange={(value) => setFilter('project_id', value)}
          />
        </FilterField>
        <FilterField label="触发时间">
          <DatePicker.RangePicker
            className="w-88"
            showTime={{ format: 'HH:mm' }}
            format="YYYY-MM-DD HH:mm"
            allowClear
            value={filters.period}
            onChange={(value) => setFilter('period', value)}
          />
        </FilterField>
      </FilterBar>

      {recordsQuery.isError && (
        <Alert
          type="error"
          showIcon
          className="mb-4"
          title={getErrorMessage(recordsQuery.error, '告警触发记录加载失败')}
          action={
            <Button
              size="small"
              htmlType="button"
              loading={recordsQuery.isFetching}
              onClick={() => void recordsQuery.refetch()}
            >
              重试
            </Button>
          }
        />
      )}

      <AlertRecordTable
        data={records}
        loading={recordsQuery.isFetching}
        pagination={getPagination(total)}
        typeNameMap={typeNameMap}
        onDetail={detailDrawer.show}
        onHandle={handleModal.show}
      />

      <AlertRecordDetailDrawer
        open={detailDrawer.open}
        record={detailDrawer.record}
        typeNameMap={typeNameMap}
        projectNameMap={projectNameMap}
        onClose={detailDrawer.close}
      />

      <AlertRecordHandleModal
        open={handleModal.open}
        record={handleModal.record}
        onClose={handleModal.close}
      />
    </>
  )
}
