import { Link } from '@tanstack/react-router'
import type { TablePaginationConfig, TableProps } from 'antd'
import { Button, Table, Tag, Tooltip } from 'antd'
import type { GenTask } from '@/api/tasks'
import { EnumTag } from '@/components/EnumTag'
import { TaskPriority, TaskType } from '@/constants/enums'
import { EMPTY_TEXT, formatDateTime, formatNumber } from '@/lib/format'
import { formatTaskSource } from '../task-format'
import { TaskStatusBadges } from './TaskStatusBadges'

interface TaskTableProps {
  /** 任务列表数据 */
  data: GenTask[]
  /** 是否加载中 */
  loading: boolean
  /** 分页配置 */
  pagination: TablePaginationConfig
  /** 项目 ID → 项目名称映射 */
  projectNameMap: ReadonlyMap<number, string>
  /** 用户 ID → 用户姓名映射 */
  userNameMap: ReadonlyMap<number, string>
}

/**
 * 获取进度条填充色语义类名
 * @param status - 任务状态
 */
const progressBarTone = (status: GenTask['status']): string => {
  if (status === 'completed') return 'bg-success'
  if (status === 'failed') return 'bg-danger'
  if (status === 'queued') return 'bg-warning'
  if (status === 'terminated' || status === 'archived') return 'bg-fg-3'
  return 'bg-primary'
}

/**
 * 渲染任务进度单元格：失败且有失败原因时展示原因，其余状态展示进度条与片段计数
 * @param task - 生成任务
 */
const renderProgressCell = (task: GenTask) => {
  const clampedProgress = Math.min(100, Math.max(0, task.progress))

  if (task.status === 'failed' && task.fail_reason) {
    return (
      <div className="flex min-w-0 flex-col gap-0.5">
        <Tooltip title={task.fail_reason}>
          <span className="max-w-44 truncate text-xs text-danger">{task.fail_reason}</span>
        </Tooltip>
        <span className="text-xs text-fg-3 tabular-nums">
          {formatNumber(task.clip_done)} / {formatNumber(task.clip_total)} 片段
        </span>
      </div>
    )
  }

  return (
    <div className="flex min-w-32 flex-col gap-1">
      <div className="flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${progressBarTone(task.status)}`}
            style={{ width: `${clampedProgress}%` }}
          />
        </div>
        <span className="w-9 text-right text-xs font-medium text-fg-2 tabular-nums">
          {clampedProgress}%
        </span>
      </div>
      <span className="text-xs text-fg-3 tabular-nums">
        {formatNumber(task.clip_done)} / {formatNumber(task.clip_total)} 片段
      </span>
    </div>
  )
}

/**
 * 生成任务列表表格（列对应后端 TaskRead）
 * @param props - 列表数据、分页与名称映射
 */
export const TaskTable = ({
  data,
  loading,
  pagination,
  projectNameMap,
  userNameMap,
}: TaskTableProps) => {
  const columns: TableProps<GenTask>['columns'] = [
    {
      title: '任务名称 / ID',
      dataIndex: 'name',
      fixed: 'left',
      width: 240,
      render: (_, task) => (
        <div className="flex min-w-0 flex-col">
          <Tooltip title={task.name}>
            <Link
              to="/data-gen/tasks/$taskId"
              params={{ taskId: String(task.id) }}
              className="truncate font-medium text-fg hover:text-primary"
            >
              {task.name}
            </Link>
          </Tooltip>
          <span className="font-mono text-xs text-fg-3 tabular-nums">{task.id}</span>
          {task.description && (
            <Tooltip title={task.description}>
              <span className="truncate text-xs text-fg-3">{task.description}</span>
            </Tooltip>
          )}
        </div>
      ),
    },
    {
      title: '所属项目',
      dataIndex: 'project_id',
      width: 150,
      render: (projectId: number) => {
        const label = projectNameMap.get(projectId) ?? String(projectId)
        return (
          <Tooltip title={label}>
            <Tag className="me-0 max-w-36 truncate">{label}</Tag>
          </Tooltip>
        )
      },
    },
    {
      title: '任务类型',
      dataIndex: 'task_type',
      width: 96,
      render: (taskType: GenTask['task_type']) => <EnumTag enumDef={TaskType} value={taskType} />,
    },
    {
      title: '数据来源 / 目标',
      key: 'source_target',
      width: 160,
      render: (_, task) => (
        <div className="flex flex-col gap-0.5 text-xs">
          <span className="text-fg tabular-nums">{formatTaskSource(task)}</span>
          <span className="text-fg-3 tabular-nums">目标数据集 {task.dataset_id}</span>
        </div>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 140,
      render: (_, task) => <TaskStatusBadges task={task} />,
    },
    {
      title: '进度',
      dataIndex: 'progress',
      width: 185,
      render: (_, task) => renderProgressCell(task),
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      width: 88,
      render: (priority: GenTask['priority']) => (
        <EnumTag enumDef={TaskPriority} value={priority} />
      ),
    },
    {
      title: '创建者',
      dataIndex: 'created_by',
      width: 110,
      render: (createdBy: number | null) => {
        if (createdBy === null) return <span className="text-fg-3">{EMPTY_TEXT}</span>
        return (
          <span className="text-fg-2 tabular-nums">
            {userNameMap.get(createdBy) ?? String(createdBy)}
          </span>
        )
      },
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      width: 148,
      render: (value: string) => (
        <span className="whitespace-nowrap text-fg-2 tabular-nums">{formatDateTime(value)}</span>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 88,
      fixed: 'end',
      render: (_, task) => (
        <div className="-ms-2 flex">
          <Link to="/data-gen/tasks/$taskId" params={{ taskId: String(task.id) }}>
            <Button type="link" size="small">
              详情
            </Button>
          </Link>
        </div>
      ),
    },
  ]

  return (
    <div
      role="region"
      aria-label="任务列表"
      className="overflow-hidden rounded-xl border border-line bg-card shadow-card"
    >
      <Table<GenTask>
        rowKey="id"
        columns={columns}
        dataSource={data}
        loading={loading}
        pagination={{ ...pagination, className: 'px-4' }}
        scroll={{ x: 1390 }}
      />
    </div>
  )
}
