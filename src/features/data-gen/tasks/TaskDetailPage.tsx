import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import type { TabsProps } from 'antd'
import { Button, Result, Skeleton, Tabs } from 'antd'
import { ArrowLeft, FileSliders, LayoutDashboard } from 'lucide-react'
import { useMemo } from 'react'
import { projectOptionsQueryOptions } from '@/api/projects'
import { taskDetailQueryOptions } from '@/api/tasks'
import { userOptionQueryOptions } from '@/api/users'
import { EMPTY_TEXT } from '@/lib/format'
import { isHttpStatus } from '@/lib/http'
import { TaskConfigSnapshotTab } from './components/TaskConfigSnapshotTab'
import { TaskDetailHeader } from './components/TaskDetailHeader'
import { TaskOverviewTab } from './components/TaskOverviewTab'

const routeApi = getRouteApi('/_app/data-gen/tasks/$taskId')

/** 创建者名称映射拉取条数上限 */
const USER_LOOKUP_LIMIT = 50

interface TaskDetailViewProps {
  /** 任务数字 ID（可能为 NaN 或非正整数，需做合法性校验） */
  taskId: number
}

/**
 * 任务详情视图（接口：GET /api/v1/tasks/{task_id}）
 * @param props - 任务 ID
 */
export const TaskDetailView = ({ taskId }: TaskDetailViewProps) => {
  const validId = Number.isInteger(taskId) && taskId > 0

  const {
    data: detail,
    isPending,
    error,
    refetch,
  } = useQuery({
    ...taskDetailQueryOptions(taskId),
    enabled: validId,
  })

  const { data: projects = [] } = useQuery(projectOptionsQueryOptions)
  const { data: userOptionPage } = useQuery(userOptionQueryOptions('', USER_LOOKUP_LIMIT))

  const projectName = useMemo(() => {
    if (!detail) return EMPTY_TEXT
    return (
      projects.find((project) => project.id === detail.task.project_id)?.name ??
      String(detail.task.project_id)
    )
  }, [detail, projects])

  const creatorName = useMemo(() => {
    const createdBy = detail?.task.created_by
    if (createdBy === null || createdBy === undefined) return EMPTY_TEXT
    return (
      userOptionPage?.items.find((user) => user.user_id === createdBy)?.full_name ??
      String(createdBy)
    )
  }, [detail, userOptionPage])

  if (!validId || (error && isHttpStatus(error, 404))) {
    return (
      <Result
        status="404"
        title="任务不存在"
        subTitle="该任务可能已被删除或链接有误"
        extra={
          <Link to="/data-gen/tasks">
            <Button type="primary">返回任务列表</Button>
          </Link>
        }
      />
    )
  }

  if (isPending) {
    return (
      <div className="w-full">
        <div className="mb-5">
          <Skeleton.Button active size="small" shape="round" className="!w-24" />
        </div>
        <div className="rounded-2xl border border-line bg-card p-6 shadow-card">
          <Skeleton active avatar={{ shape: 'square', size: 48 }} paragraph={{ rows: 4 }} />
        </div>
      </div>
    )
  }

  if (error || !detail) {
    return (
      <Result
        status="error"
        title="任务详情加载失败"
        subTitle="请稍后重试"
        extra={
          <div className="flex justify-center gap-2">
            <Button onClick={() => void refetch()}>重试</Button>
            <Link to="/data-gen/tasks">
              <Button type="primary">返回任务列表</Button>
            </Link>
          </div>
        }
      />
    )
  }

  const tabItems: TabsProps['items'] = [
    {
      key: 'overview',
      label: (
        <span className="inline-flex items-center gap-1.5">
          <LayoutDashboard size={15} strokeWidth={1.75} aria-hidden />
          概览与进度
        </span>
      ),
      children: (
        <TaskOverviewTab
          task={detail.task}
          projectName={projectName}
          creatorName={creatorName}
          configRowCount={detail.config_rows.length}
        />
      ),
    },
    {
      key: 'config',
      label: (
        <span className="inline-flex items-center gap-1.5">
          <FileSliders size={15} strokeWidth={1.75} aria-hidden />
          任务配置（快照）
        </span>
      ),
      children: (
        <TaskConfigSnapshotTab
          configRows={detail.config_rows}
          freezeSnapshot={detail.freeze_snapshot}
        />
      ),
    },
  ]

  return (
    <div className="w-full">
      <div className="mb-4">
        <Link to="/data-gen/tasks">
          <Button
            type="text"
            size="small"
            icon={<ArrowLeft size={15} strokeWidth={1.75} aria-hidden />}
            className="-ms-1.5"
          >
            返回任务列表
          </Button>
        </Link>
      </div>

      <TaskDetailHeader task={detail.task} projectName={projectName} creatorName={creatorName} />

      <Tabs className="mt-6" defaultActiveKey="overview" items={tabItems} />
    </div>
  )
}

/** 任务详情路由页（参数：taskId） */
export const TaskDetailPage = () => {
  const { taskId } = routeApi.useParams()
  return <TaskDetailView taskId={Number(taskId)} />
}
