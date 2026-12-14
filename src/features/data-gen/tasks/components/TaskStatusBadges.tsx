import { Tag } from 'antd'
import type { GenTask } from '@/api/tasks'
import { EnumTag } from '@/components/EnumTag'
import { GenTaskStatus } from '@/constants/enums'

interface TaskStatusBadgesProps {
  /** 任务状态与辅助标记 */
  task: Pick<GenTask, 'status' | 'pause_flag' | 'risk_flag' | 'awaiting_skip'>
}

/**
 * 任务状态与辅助标记标签组：展示主状态，以及暂停、高风险、待确认跳过等子标记
 * @param props - 任务状态信息
 */
export const TaskStatusBadges = ({ task }: TaskStatusBadgesProps) => (
  <span className="inline-flex flex-wrap items-center gap-1">
    <EnumTag enumDef={GenTaskStatus} value={task.status} />
    {task.pause_flag && (
      <Tag color="warning" className="me-0">
        已暂停
      </Tag>
    )}
    {task.risk_flag && (
      <Tag color="error" className="me-0">
        高风险
      </Tag>
    )}
    {task.awaiting_skip && (
      <Tag color="warning" className="me-0">
        待确认跳过
      </Tag>
    )}
  </span>
)
