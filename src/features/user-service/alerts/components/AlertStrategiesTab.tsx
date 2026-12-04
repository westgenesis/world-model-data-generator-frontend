import { useQuery } from '@tanstack/react-query'
import { Alert, App, Button, Input, Select } from 'antd'
import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { AlertStrategyListParams, AlertStrategySummary } from '@/api/alerts'
import {
  ALERTS_QUERY_KEY,
  alertStrategyListQueryOptions,
  deleteAlertStrategy,
  updateAlertStrategy,
} from '@/api/alerts'
import { projectsQueryOptions } from '@/api/projects'
import { FilterBar, FilterField } from '@/components/FilterBar'
import type { AlertScope, AlertStrategyStatus } from '@/constants/enums'
import {
  AlertScope as AlertScopeEnum,
  AlertStrategyStatus as AlertStrategyStatusEnum,
} from '@/constants/enums'
import { useActionMutation } from '@/hooks/use-action-mutation'
import { useDrawerState } from '@/hooks/use-drawer-state'
import { getErrorMessage } from '@/lib/http'
import { AlertStrategyFormDrawer } from './AlertStrategyFormDrawer'
import { AlertStrategyTable } from './AlertStrategyTable'

/** 策略形态筛选项 */
type TemplateFilter = 'template' | 'runtime'

/** 策略筛选栏表单态 */
interface StrategyFilters {
  scope?: AlertScope
  templateFilter?: TemplateFilter
  project_id?: number
  status?: AlertStrategyStatus
  keyword: string
}

const INITIAL_FILTERS: StrategyFilters = {
  keyword: '',
}

const TEMPLATE_FILTER_OPTIONS: { value: TemplateFilter; label: string }[] = [
  { value: 'runtime', label: '运行时策略' },
  { value: 'template', label: '项目模板' },
]

/**
 * 将前端筛选态转换为 GET /api/v1/alerts/strategies 查询参数
 * @param filters - 筛选栏状态
 */
const toQueryParams = (filters: StrategyFilters): AlertStrategyListParams => ({
  scope: filters.scope,
  is_template:
    filters.templateFilter === undefined ? undefined : filters.templateFilter === 'template',
  project_id: filters.project_id,
  enabled: filters.status === undefined ? undefined : filters.status === 'enabled',
  keyword: filters.keyword.trim() || undefined,
})

/** 告警策略管理页签（查询 / 新增 / 修改 / 删除） */
export const AlertStrategiesTab = () => {
  const { modal } = App.useApp()
  const [filters, setFilters] = useState<StrategyFilters>(INITIAL_FILTERS)
  const [appliedFilters, setAppliedFilters] = useState<StrategyFilters>(INITIAL_FILTERS)
  const drawer = useDrawerState<AlertStrategySummary>()

  const queryParams = useMemo(() => toQueryParams(appliedFilters), [appliedFilters])
  const strategiesQuery = useQuery(alertStrategyListQueryOptions(queryParams))
  const { data: projects = [] } = useQuery(projectsQueryOptions)

  const strategies = useMemo(() => strategiesQuery.data ?? [], [strategiesQuery.data])

  const projectOptions = useMemo(
    () => projects.map((project) => ({ value: project.id, label: project.name })),
    [projects],
  )
  const projectNameMap = useMemo(
    () => new Map<number, string>(projects.map((project) => [project.id, project.name])),
    [projects],
  )

  const setFilter = <K extends keyof StrategyFilters>(key: K, value: StrategyFilters[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
  }

  const handleSearch = () => {
    setAppliedFilters(filters)
  }

  const handleReset = () => {
    setFilters(INITIAL_FILTERS)
    setAppliedFilters(INITIAL_FILTERS)
  }

  const toggleEnabled = useActionMutation({
    mutationFn: (strategy: AlertStrategySummary) =>
      updateAlertStrategy(strategy.strategy_id, { enabled: !strategy.enabled }),
    successMessage: (_, strategy) => (strategy.enabled ? '告警策略已停用' : '告警策略已启用'),
    invalidateKeys: [ALERTS_QUERY_KEY],
  })

  const removeStrategy = useActionMutation({
    mutationFn: (strategy: AlertStrategySummary) => deleteAlertStrategy(strategy.strategy_id),
    successMessage: '告警策略已删除',
    invalidateKeys: [ALERTS_QUERY_KEY],
  })

  const confirmDelete = (strategy: AlertStrategySummary) => {
    modal.confirm({
      title: `删除告警策略「${strategy.name}」？`,
      content: '删除后不可恢复；已触发的历史告警记录仍会保留当时的策略名称快照。',
      okText: '删除',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: () => removeStrategy.mutateAsync(strategy),
    })
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-sm text-fg-2">
          共 <span className="font-medium text-fg tabular-nums">{strategies.length}</span>{' '}
          条告警策略
        </span>
        <div className="ms-auto flex flex-wrap items-center gap-2">
          <Button
            type="primary"
            htmlType="button"
            icon={<Plus size={16} strokeWidth={1.75} aria-hidden />}
            onClick={() => drawer.show()}
          >
            新增告警策略
          </Button>
        </div>
      </div>

      <FilterBar onSearch={handleSearch} onReset={handleReset}>
        <FilterField label="生效范围">
          <Select
            className="w-32"
            placeholder="全部"
            allowClear
            value={filters.scope}
            onChange={(value) => setFilter('scope', value)}
            options={AlertScopeEnum.options}
          />
        </FilterField>
        <FilterField label="策略形态">
          <Select
            className="w-36"
            placeholder="全部"
            allowClear
            value={filters.templateFilter}
            onChange={(value) => setFilter('templateFilter', value)}
            options={TEMPLATE_FILTER_OPTIONS}
          />
        </FilterField>
        <FilterField label="所属项目">
          <Select
            className="w-44"
            placeholder="全部"
            allowClear
            showSearch={{ optionFilterProp: 'label' }}
            value={filters.project_id}
            onChange={(value) => setFilter('project_id', value)}
            options={projectOptions}
          />
        </FilterField>
        <FilterField label="状态">
          <Select
            className="w-28"
            placeholder="全部"
            allowClear
            value={filters.status}
            onChange={(value) => setFilter('status', value)}
            options={AlertStrategyStatusEnum.options}
          />
        </FilterField>
        <FilterField label="关键词">
          <Input
            className="w-52"
            placeholder="策略名称 / 编码"
            allowClear
            maxLength={64}
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            value={filters.keyword}
            onChange={(e) => setFilter('keyword', e.target.value)}
            onPressEnter={(e) => {
              if (!e.nativeEvent.isComposing) handleSearch()
            }}
          />
        </FilterField>
      </FilterBar>

      {strategiesQuery.isError && (
        <Alert
          type="error"
          showIcon
          className="mb-4"
          title={getErrorMessage(strategiesQuery.error, '告警策略列表加载失败')}
          action={
            <Button
              size="small"
              htmlType="button"
              loading={strategiesQuery.isFetching}
              onClick={() => void strategiesQuery.refetch()}
            >
              重试
            </Button>
          }
        />
      )}

      <AlertStrategyTable
        data={strategies}
        loading={strategiesQuery.isFetching}
        projectNameMap={projectNameMap}
        onEdit={drawer.show}
        onToggleEnabled={toggleEnabled.mutate}
        onDelete={confirmDelete}
      />

      <AlertStrategyFormDrawer open={drawer.open} strategy={drawer.record} onClose={drawer.close} />
    </>
  )
}
