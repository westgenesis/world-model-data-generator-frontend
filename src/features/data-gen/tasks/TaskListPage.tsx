import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Alert, Button, Input, Select } from 'antd'
import { Plus } from 'lucide-react'
import { useMemo } from 'react'
import { projectOptionsQueryOptions } from '@/api/projects'
import { taskListQueryOptions } from '@/api/tasks'
import { userOptionQueryOptions } from '@/api/users'
import { FilterBar, FilterField } from '@/components/FilterBar'
import { PageHeader } from '@/components/PageHeader'
import type { GenTaskStatus, TaskPriority, TaskType } from '@/constants/enums'
import {
  GenTaskStatus as GenTaskStatusEnum,
  TaskPriority as TaskPriorityEnum,
  TaskType as TaskTypeEnum,
} from '@/constants/enums'
import { UserSelect } from '@/features/user-service/components/UserSelect'
import { useListParams } from '@/hooks/use-list-params'
import { useAppStore } from '@/stores/app-store'
import { TaskStatsBar } from './components/TaskStatsBar'
import { TaskTable } from './components/TaskTable'

/** 任务列表筛选栏条件（对应 GET /api/v1/tasks 查询参数） */
interface TaskFilters {
  status?: GenTaskStatus
  task_type?: TaskType
  priority?: TaskPriority
  created_by?: number
  keyword: string
}

/** 创建者名称映射拉取条数上限（后端 /v1/users/options 上限为 50） */
const USER_LOOKUP_LIMIT = 50

interface TaskListContentProps {
  /** 当前项目 ID；为空时查询全部可见任务 */
  projectId?: number
}

/**
 * 任务列表主体内容：按项目作用域隔离分页与筛选状态，切换项目时自动重置
 * @param props - 当前项目 ID
 */
const TaskListContent = ({ projectId }: TaskListContentProps) => {
  const { filters, setFilter, submit, reset, params, getPagination } = useListParams<TaskFilters>(
    { keyword: '' },
    { manualSearch: true },
  )

  const queryParams = useMemo(
    () => ({
      project_id: projectId,
      status: params.status,
      task_type: params.task_type,
      priority: params.priority,
      created_by: params.created_by,
      keyword: params.keyword.trim() || undefined,
      page: params.page,
      pageSize: params.pageSize,
    }),
    [projectId, params],
  )

  const listQuery = useQuery(taskListQueryOptions(queryParams))
  const { data: projects = [] } = useQuery(projectOptionsQueryOptions)
  const { data: userOptionPage } = useQuery(userOptionQueryOptions('', USER_LOOKUP_LIMIT))

  const projectNameMap = useMemo(
    () => new Map(projects.map((project) => [project.id, project.name])),
    [projects],
  )

  const userNameMap = useMemo(
    () => new Map((userOptionPage?.items ?? []).map((user) => [user.user_id, user.full_name])),
    [userOptionPage],
  )

  return (
    <>
      <TaskStatsBar projectId={projectId} />

      <FilterBar onSearch={submit} onReset={reset}>
        <FilterField label="状态">
          <Select
            aria-label="状态"
            className="w-32"
            placeholder="全部"
            allowClear
            value={filters.status}
            onChange={(value) => setFilter('status', value)}
            options={GenTaskStatusEnum.options}
          />
        </FilterField>
        <FilterField label="任务类型">
          <Select
            aria-label="任务类型"
            className="w-28"
            placeholder="全部"
            allowClear
            value={filters.task_type}
            onChange={(value) => setFilter('task_type', value)}
            options={TaskTypeEnum.options}
          />
        </FilterField>
        <FilterField label="优先级">
          <Select
            aria-label="优先级"
            className="w-28"
            placeholder="全部"
            allowClear
            value={filters.priority}
            onChange={(value) => setFilter('priority', value)}
            options={TaskPriorityEnum.options}
          />
        </FilterField>
        <FilterField label="创建者">
          <UserSelect
            aria-label="创建者"
            className="w-48"
            placeholder="全部"
            allowClear
            value={filters.created_by}
            onChange={(value) => setFilter('created_by', value)}
          />
        </FilterField>
        <FilterField label="关键词">
          <Input
            className="w-56"
            placeholder="任务名称 / ID"
            allowClear
            maxLength={64}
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
          title="任务列表加载失败"
          action={
            <Button size="small" onClick={() => void listQuery.refetch()}>
              重试
            </Button>
          }
        />
      )}

      <TaskTable
        data={listQuery.data?.items ?? []}
        loading={listQuery.isFetching}
        pagination={getPagination(listQuery.data?.total ?? 0)}
        projectNameMap={projectNameMap}
        userNameMap={userNameMap}
      />
    </>
  )
}

/** 任务管理列表页（接口：GET /api/v1/tasks、GET /api/v1/tasks/stats） */
export const TaskListPage = () => {
  const currentProjectId = useAppStore((s) => s.currentProjectId)
  /** 顶栏当前项目对应的数字 ID；未选择项目时为 undefined */
  const projectId = Number(currentProjectId) || undefined

  return (
    <>
      <PageHeader
        title="任务管理"
        description="按当前项目查看与跟踪数据生成、泛化任务的执行状态与产出进度。"
        extra={
          <Link to="/data-gen/tasks/new">
            <Button type="primary" icon={<Plus size={16} strokeWidth={1.75} />}>
              新建任务
            </Button>
          </Link>
        }
      />

      <TaskListContent key={projectId ?? 'all'} projectId={projectId} />
    </>
  )
}
