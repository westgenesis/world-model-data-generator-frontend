import { Alert, Tag } from 'antd'
import { Calendar, Clock, FolderKanban, Sparkles, User, WandSparkles } from 'lucide-react'
import type { GenTask } from '@/api/tasks'
import { EnumTag } from '@/components/EnumTag'
import { TaskPriority, TaskType } from '@/constants/enums'
import { EMPTY_TEXT, formatDateTime } from '@/lib/format'
import { formatTaskSource } from '../task-format'
import { TaskStatusBadges } from './TaskStatusBadges'

interface TaskDetailHeaderProps {
  /** 任务基本信息 */
  task: GenTask
  /** 所属项目名称 */
  projectName: string
  /** 创建者展示名 */
  creatorName: string
}

/**
 * 任务详情顶部头部卡片：展示标题、状态标记、类型、优先级、核心元信息及失败原因
 * @param props - 任务信息、所属项目名与创建者名称
 */
export const TaskDetailHeader = ({ task, projectName, creatorName }: TaskDetailHeaderProps) => {
  const isGeneralization = task.task_type === 'generalization'

  return (
    <header className="animate-fade-up rounded-2xl border border-line bg-card p-5 shadow-card motion-reduce:animate-none sm:p-6">
      <div className="flex flex-wrap items-start gap-4">
        <span
          aria-hidden
          className={`flex size-12 shrink-0 items-center justify-center rounded-xl ${
            isGeneralization ? 'bg-purple-soft text-purple' : 'bg-primary-soft text-primary'
          }`}
        >
          {isGeneralization ? (
            <WandSparkles size={22} strokeWidth={1.75} />
          ) : (
            <Sparkles size={22} strokeWidth={1.75} />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-[22px] leading-8 font-semibold tracking-tight text-fg">
              {task.name}
            </h1>
            <TaskStatusBadges task={task} />
            <EnumTag enumDef={TaskType} value={task.task_type} />
            <Tag className="me-0">优先级 {TaskPriority.getLabel(task.priority)}</Tag>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-fg-3">
            <span className="inline-flex items-center rounded-md bg-sunken px-2 py-0.5 font-mono text-xs text-fg-2 tabular-nums">
              {task.id}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <FolderKanban size={14} strokeWidth={1.75} aria-hidden />
              {projectName}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <User size={14} strokeWidth={1.75} aria-hidden />
              {creatorName}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Calendar size={14} strokeWidth={1.75} aria-hidden />
              创建于 {formatDateTime(task.created_at)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock size={14} strokeWidth={1.75} aria-hidden />
              数据来源 {formatTaskSource(task)}
            </span>
            {task.started_at && (
              <span className="inline-flex items-center gap-1.5">
                开始于 {formatDateTime(task.started_at)}
              </span>
            )}
            {task.finished_at && (
              <span className="inline-flex items-center gap-1.5">
                结束于 {formatDateTime(task.finished_at)}
              </span>
            )}
          </div>

          {task.description && (
            <p className="mt-3 max-w-3xl text-[13px] leading-relaxed break-words whitespace-pre-wrap text-fg-2">
              {task.description || EMPTY_TEXT}
            </p>
          )}
        </div>
      </div>

      {task.fail_reason && (
        <Alert
          type="error"
          showIcon
          className="mt-4"
          title="任务失败原因"
          description={task.fail_reason}
        />
      )}
    </header>
  )
}
