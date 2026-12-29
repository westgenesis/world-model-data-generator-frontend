import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Alert, Button, Input, Select } from 'antd'
import { Plus, RefreshCw, SlidersHorizontal } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ingestTaskListQueryOptions } from '@/api/ingestion'
import { projectOptionsQueryOptions } from '@/api/projects'
import { FilterBar, FilterField } from '@/components/FilterBar'
import { PageHeader } from '@/components/PageHeader'
import type { IngestSourceType, IngestTaskStatus } from '@/constants/enums'
import {
  IngestSourceType as IngestSourceTypeEnum,
  IngestTaskStatus as IngestTaskStatusEnum,
} from '@/constants/enums'
import { UserSelect } from '@/features/user-service/components/UserSelect'
import { useListParams } from '@/hooks/use-list-params'
import { useAppStore } from '@/stores/app-store'
import { CreateIngestTaskDrawer } from './components/CreateIngestTaskDrawer'
import { IngestTaskTable } from './components/IngestTaskTable'
import { formatIngestError } from './ingest-error'

/** 列表筛选条件（对应 GET /v1/ingest-tasks 查询参数） */
interface IngestTaskFilters {
  project_id?: number
  source_type?: IngestSourceType
  status?: IngestTaskStatus
  created_by?: number
  keyword: string
}

interface IngestTaskListContentProps {
  /** 顶栏默认项目 ID；切换顶栏项目时通过 key 重置初始筛选 */
  initialProjectId?: number
  /** 触发打开新建抽屉 */
  onOpenCreate: () => void
}

/**
 * 数据接入任务列表主体内容：多条件筛选、分页、受控轮询与操作表
 * @param props - 初始项目 ID 与新建抽屉回调
 */
const IngestTaskListContent = ({ initialProjectId }: IngestTaskListContentProps) => {
  const { filters, setFilter, submit, reset, params, getPagination } =
    useListParams<IngestTaskFilters>(
      { project_id: initialProjectId, keyword: '' },
      { manualSearch: true },
    )

  const { data: projects = [] } = useQuery(projectOptionsQueryOptions)

  const queryParams = useMemo(
    () => ({
      project_id: params.project_id,
      source_type: params.source_type,
      status: params.status,
      created_by: params.created_by,
      keyword: params.keyword.trim() || undefined,
      page: params.page,
      pageSize: params.pageSize,
    }),
    [params],
  )

  const listQuery = useQuery({
    ...ingestTaskListQueryOptions(queryParams),
    // 受控轮询：传输中每 5 秒，待处理/核验中每 10 秒；页面隐藏自动暂停
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? []
      if (items.some((item) => item.status === 'transferring')) return 5_000
      if (items.some((item) => item.status === 'pending' || item.status === 'verifying')) {
        return 10_000
      }
      return false
    },
    refetchIntervalInBackground: false,
  })

  return (
    <>
      <FilterBar onSearch={submit} onReset={reset}>
        <FilterField label="所属项目">
          <Select
            aria-label="所属项目"
            className="w-44"
            placeholder="全部可见项目"
            allowClear
            showSearch={{ optionFilterProp: 'label' }}
            value={filters.project_id}
            onChange={(value) => setFilter('project_id', value)}
            options={projects.map((project) => ({
              value: project.id,
              label: project.archived ? `${project.name}（已归档）` : project.name,
            }))}
          />
        </FilterField>

        <FilterField label="来源">
          <Select
            aria-label="来源"
            className="w-32"
            placeholder="全部"
            allowClear
            value={filters.source_type}
            onChange={(value) => setFilter('source_type', value)}
            options={IngestSourceTypeEnum.options}
          />
        </FilterField>

        <FilterField label="状态">
          <Select
            aria-label="状态"
            className="w-32"
            placeholder="全部"
            allowClear
            value={filters.status}
            onChange={(value) => setFilter('status', value)}
            options={IngestTaskStatusEnum.options}
          />
        </FilterField>

        <FilterField label="创建人">
          <UserSelect
            aria-label="创建人"
            className="w-44"
            placeholder="全部"
            allowClear
            value={filters.created_by}
            onChange={(value) => setFilter('created_by', value)}
          />
        </FilterField>

        <FilterField label="关键词">
          <Input
            className="w-56"
            placeholder="任务名称 / 任务编号 / ID"
            allowClear
            maxLength={128}
            value={filters.keyword}
            onChange={(event) => setFilter('keyword', event.target.value)}
            onPressEnter={submit}
          />
        </FilterField>

        <div className="ms-auto">
          <Button
            icon={<RefreshCw size={15} strokeWidth={1.75} />}
            loading={listQuery.isFetching}
            onClick={() => void listQuery.refetch()}
          >
            刷新
          </Button>
        </div>
      </FilterBar>

      {listQuery.isError && (
        <Alert
          type="error"
          showIcon
          className="mb-4"
          title={formatIngestError(listQuery.error, '接入任务列表加载失败')}
          action={
            <Button size="small" onClick={() => void listQuery.refetch()}>
              重试
            </Button>
          }
        />
      )}

      <IngestTaskTable
        data={listQuery.data?.items ?? []}
        loading={listQuery.isFetching}
        pagination={getPagination(listQuery.data?.total ?? 0)}
      />
    </>
  )
}

/** 数据接入任务列表页（接口：GET /v1/ingest-tasks） */
export const IngestTaskListPage = () => {
  const currentProjectId = useAppStore((s) => s.currentProjectId)
  const projectId = Number(currentProjectId) || undefined
  const [createOpen, setCreateOpen] = useState(false)

  return (
    <>
      <PageHeader
        title="数据接入"
        description="支持本地数据包分片直传与对象存储批量拉取，统一跟踪任务上传、核验与文件明细状态。"
        extra={
          <>
            <Link to="/dataset/ingestion/rules">
              <Button icon={<SlidersHorizontal size={16} strokeWidth={1.75} />}>
                接入规则配置
              </Button>
            </Link>
            <Button
              type="primary"
              icon={<Plus size={16} strokeWidth={1.75} />}
              onClick={() => setCreateOpen(true)}
            >
              新建接入任务
            </Button>
          </>
        }
      />

      <IngestTaskListContent
        key={projectId ?? 'all'}
        initialProjectId={projectId}
        onOpenCreate={() => setCreateOpen(true)}
      />

      <CreateIngestTaskDrawer
        open={createOpen}
        defaultProjectId={projectId}
        onClose={() => setCreateOpen(false)}
      />
    </>
  )
}
