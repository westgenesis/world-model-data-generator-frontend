import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Alert, App, Button, Input, Select } from 'antd'
import { Plus, RefreshCw, SlidersHorizontal } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { IngestTaskSummary } from '@/api/ingestion'
import {
  INGEST_TASKS_QUERY_KEY,
  ingestTaskListQueryOptions,
  retryIngestTask,
} from '@/api/ingestion'
import { projectOptionsQueryOptions } from '@/api/projects'
import { FilterBar, FilterField } from '@/components/FilterBar'
import { PageHeader } from '@/components/PageHeader'
import type { IngestSourceType, IngestTaskStatus, IngestVerifyStatus } from '@/constants/enums'
import {
  IngestSourceType as IngestSourceTypeEnum,
  IngestTaskStatus as IngestTaskStatusEnum,
  IngestVerifyStatus as IngestVerifyStatusEnum,
} from '@/constants/enums'
import { PERMISSION } from '@/constants/permissions'
import { UserSelect } from '@/features/user-service/components/UserSelect'
import { useListParams } from '@/hooks/use-list-params'
import { usePermissions } from '@/hooks/use-permissions'
import { parseApiError } from '@/lib/http'
import { useAppStore } from '@/stores/app-store'
import { useIngestUploadStore } from '@/stores/ingest-upload-store'
import { CreateIngestTaskDrawer } from './components/CreateIngestTaskDrawer'
import { DeleteIngestTaskModal } from './components/DeleteIngestTaskModal'
import { IngestTaskStatsBar } from './components/IngestTaskStatsBar'
import { IngestTaskTable } from './components/IngestTaskTable'
import { formatIngestError } from './ingest-error'

/** 列表筛选条件（对应 GET /v1/ingest-tasks 查询参数） */
interface IngestTaskFilters {
  project_id?: number
  source_type?: IngestSourceType
  status?: IngestTaskStatus
  check_status?: IngestVerifyStatus
  created_by?: number
  keyword: string
}

/** 列表处于非终态需要轮询的任务状态集合 */
const ACTIVE_POLL_STATUSES = new Set<IngestTaskStatus>([
  'pending',
  'pending_upload',
  'transferring',
  'verifying',
])

interface IngestTaskListContentProps {
  /** 顶栏默认项目 ID；切换顶栏项目时通过 key 重置初始筛选 */
  initialProjectId?: number
  /** 当前用户是否具备创建/删除任务权限 */
  canMutateTask: boolean
}

/**
 * 数据接入任务列表主体内容：统计指标、多条件筛选、分页、受控轮询、重试检测与删除操作
 * @param props - 初始项目 ID 与权限标识
 */
const IngestTaskListContent = ({ initialProjectId, canMutateTask }: IngestTaskListContentProps) => {
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const dismissSession = useIngestUploadStore((s) => s.dismissSession)

  const [retryingId, setRetryingId] = useState<number | null>(null)
  const [deletingTask, setDeletingTask] = useState<IngestTaskSummary | null>(null)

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
      check_status: params.check_status,
      created_by: params.created_by,
      keyword: params.keyword.trim() || undefined,
      page: params.page,
      pageSize: params.pageSize,
    }),
    [params],
  )

  const listQuery = useQuery({
    ...ingestTaskListQueryOptions(queryParams),
    // 受控轮询：存在 pending / pending_upload / transferring / verifying 等非终态时每 5 秒刷新；页面隐藏暂停
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? []
      return items.some((item) => ACTIVE_POLL_STATUSES.has(item.status)) ? 5_000 : false
    },
    refetchIntervalInBackground: false,
  })

  const retryMutation = useMutation({
    mutationFn: async (task: IngestTaskSummary) => {
      setRetryingId(task.id)
      try {
        return await retryIngestTask(task.id)
      } finally {
        setRetryingId(null)
      }
    },
    onSuccess: async (updated) => {
      dismissSession(updated.id)
      message.success(
        updated.source_type === 'local_upload'
          ? '已重新排队核验，任务状态已更新为核验中'
          : '已重新排队发现并核验对象，任务状态已更新为待处理',
      )
      await queryClient.invalidateQueries({ queryKey: INGEST_TASKS_QUERY_KEY })
    },
    onError: (error) => {
      const parsed = parseApiError(error)
      message.error(formatIngestError(error, '重试检测失败'))
      if (parsed.status === 409 || parsed.status === 404) {
        void queryClient.invalidateQueries({ queryKey: INGEST_TASKS_QUERY_KEY })
      }
    },
  })

  const handleManualRefresh = () => {
    void listQuery.refetch()
    void queryClient.invalidateQueries({
      queryKey: [...INGEST_TASKS_QUERY_KEY, 'statistics'],
    })
  }

  return (
    <>
      <IngestTaskStatsBar projectId={queryParams.project_id} />

      <FilterBar
        onSearch={submit}
        onReset={reset}
        extra={
          <Button
            icon={<RefreshCw size={15} strokeWidth={1.75} aria-hidden />}
            loading={listQuery.isFetching}
            onClick={handleManualRefresh}
          >
            刷新
          </Button>
        }
      >
        <FilterField label="所属项目">
          <Select
            aria-label="所属项目"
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
            placeholder="全部"
            allowClear
            value={filters.status}
            onChange={(value) => setFilter('status', value)}
            options={IngestTaskStatusEnum.options}
          />
        </FilterField>

        <FilterField label="核验结果">
          <Select
            aria-label="核验结果"
            placeholder="全部"
            allowClear
            value={filters.check_status}
            onChange={(value) => setFilter('check_status', value)}
            options={IngestVerifyStatusEnum.options}
          />
        </FilterField>

        <FilterField label="创建人">
          <UserSelect
            aria-label="创建人"
            placeholder="全部"
            allowClear
            value={filters.created_by}
            onChange={(value) => setFilter('created_by', value)}
          />
        </FilterField>

        <FilterField label="关键词">
          <Input
            placeholder="任务名称 / 编号 / ID / 桶或路径"
            allowClear
            maxLength={128}
            value={filters.keyword}
            onChange={(event) => setFilter('keyword', event.target.value)}
            onPressEnter={submit}
          />
        </FilterField>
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
        canDelete={canMutateTask}
        retryingId={retryingId}
        onRetry={(task) => retryMutation.mutate(task)}
        onDelete={setDeletingTask}
      />

      <DeleteIngestTaskModal task={deletingTask} onClose={() => setDeletingTask(null)} />
    </>
  )
}

/** 数据接入任务列表页（接口：GET /v1/ingest-tasks、GET /v1/ingest-tasks/statistics） */
export const IngestTaskListPage = () => {
  const currentProjectId = useAppStore((s) => s.currentProjectId)
  const projectId = Number(currentProjectId) || undefined
  const [createOpen, setCreateOpen] = useState(false)
  const { has } = usePermissions()
  const canMutateTask = has(PERMISSION.ingestTaskCreate)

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
            {canMutateTask && (
              <Button
                type="primary"
                icon={<Plus size={16} strokeWidth={1.75} />}
                onClick={() => setCreateOpen(true)}
              >
                新建接入任务
              </Button>
            )}
          </>
        }
      />

      <IngestTaskListContent
        key={projectId ?? 'all'}
        initialProjectId={projectId}
        canMutateTask={canMutateTask}
      />

      <CreateIngestTaskDrawer
        open={createOpen}
        defaultProjectId={projectId}
        onClose={() => setCreateOpen(false)}
      />
    </>
  )
}
