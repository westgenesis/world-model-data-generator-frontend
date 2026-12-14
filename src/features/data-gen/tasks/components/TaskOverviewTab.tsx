import { Descriptions } from 'antd'
import { Activity, AlertTriangle, CheckCircle2, Layers } from 'lucide-react'
import type { GenTask } from '@/api/tasks'
import { EnumTag } from '@/components/EnumTag'
import { SectionCard } from '@/components/SectionCard'
import { StatGrid } from '@/components/StatCard'
import { TaskPriority, TaskType } from '@/constants/enums'
import type { Tone } from '@/lib/enum'
import { EMPTY_TEXT, formatDateTime, formatNumber } from '@/lib/format'
import { formatElapsedDuration, formatTaskSource, toFailRatePercent } from '../task-format'

/** 统计卡片图标尺寸 */
const ICON_SIZE = 16

interface TaskOverviewTabProps {
  /** 任务主体信息 */
  task: GenTask
  /** 所属项目名称 */
  projectName: string
  /** 创建者展示名 */
  creatorName: string
  /** 配置行条数 */
  configRowCount: number
}

/**
 * 根据任务状态映射进度卡片色调
 * @param status - 任务状态
 */
const statusProgressTone = (status: GenTask['status']): Tone => {
  if (status === 'completed') return 'success'
  if (status === 'failed') return 'danger'
  if (status === 'queued') return 'warning'
  if (status === 'running') return 'info'
  return 'default'
}

/**
 * 获取进度条填充语义色
 * @param status - 任务状态
 */
const progressBarClass = (status: GenTask['status']): string => {
  if (status === 'completed') return 'bg-success'
  if (status === 'failed') return 'bg-danger'
  if (status === 'queued') return 'bg-warning'
  if (status === 'running') return 'bg-primary'
  return 'bg-fg-3'
}

/**
 * 任务详情「概览与进度」页签：展示核心进度指标、产出进度条与基础关联信息
 * @param props - 任务详情、名称映射与配置行计数
 */
export const TaskOverviewTab = ({
  task,
  projectName,
  creatorName,
  configRowCount,
}: TaskOverviewTabProps) => {
  const clampedProgress = Math.min(100, Math.max(0, task.progress))
  const failRatePercent = toFailRatePercent(task.fail_rate)

  return (
    <div className="space-y-4">
      <StatGrid
        items={[
          {
            key: 'progress',
            label: '执行进度',
            value: clampedProgress,
            unit: '%',
            tone: statusProgressTone(task.status),
            ratio: clampedProgress / 100,
            icon: <Activity size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
          },
          {
            key: 'clip_total',
            label: '计划产出',
            value: task.clip_total,
            unit: '片段',
            tone: 'default',
            sub: `配置行共 ${formatNumber(configRowCount)} 行`,
            icon: <Layers size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
          },
          {
            key: 'clip_done',
            label: '已产出片段',
            value: task.clip_done,
            unit: '片段',
            tone: 'success',
            ratio: task.clip_total > 0 ? task.clip_done / task.clip_total : undefined,
            icon: <CheckCircle2 size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
          },
          {
            key: 'fail_rate',
            label: '失败率',
            value: failRatePercent,
            fractionDigits: 1,
            unit: '%',
            tone: failRatePercent > 0 ? 'danger' : 'default',
            sub: failRatePercent > 0 ? '存在失败片段或执行异常' : '当前无失败记录',
            icon: <AlertTriangle size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
          },
        ]}
      />

      <SectionCard
        title="产出进度"
        sub={
          task.started_at
            ? `开始于 ${formatDateTime(task.started_at)}${task.finished_at ? ` · 结束于 ${formatDateTime(task.finished_at)}` : ''}`
            : '尚未开始执行'
        }
      >
        <div className="flex items-center gap-3">
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-sunken">
            <div
              className={`h-full rounded-full transition-[width] duration-500 ${progressBarClass(task.status)}`}
              style={{ width: `${clampedProgress}%` }}
            />
          </div>
          <span className="text-sm font-semibold text-fg tabular-nums">{clampedProgress}%</span>
          <span className="text-xs text-fg-3 tabular-nums">
            （{formatNumber(task.clip_done)} / {formatNumber(task.clip_total)} 片段）
          </span>
        </div>
      </SectionCard>

      <SectionCard title="基本信息与关联资源">
        <Descriptions
          column={{ xs: 1, sm: 2, lg: 3 }}
          size="small"
          items={[
            {
              key: 'id',
              label: '任务 ID',
              children: <span className="font-mono tabular-nums">{task.id}</span>,
            },
            {
              key: 'project',
              label: '所属项目',
              children: projectName,
            },
            {
              key: 'task_type',
              label: '任务类型',
              children: <EnumTag enumDef={TaskType} value={task.task_type} />,
            },
            {
              key: 'priority',
              label: '优先级',
              children: <EnumTag enumDef={TaskPriority} value={task.priority} />,
            },
            {
              key: 'source',
              label: '数据来源',
              children: <span className="tabular-nums">{formatTaskSource(task)}</span>,
            },
            {
              key: 'dataset_id',
              label: '目标数据集 ID',
              children: <span className="font-mono tabular-nums">{task.dataset_id}</span>,
            },
            {
              key: 'plan_id',
              label: '流程方案 ID',
              children: (
                <span className="font-mono tabular-nums">{task.plan_id ?? EMPTY_TEXT}</span>
              ),
            },
            {
              key: 'template_id',
              label: '任务模板 ID',
              children: (
                <span className="font-mono tabular-nums">{task.template_id ?? EMPTY_TEXT}</span>
              ),
            },
            {
              key: 'created_by',
              label: '创建者',
              children: creatorName,
            },
            {
              key: 'created_at',
              label: '创建时间',
              children: <span className="tabular-nums">{formatDateTime(task.created_at)}</span>,
            },
            {
              key: 'updated_at',
              label: '更新时间',
              children: <span className="tabular-nums">{formatDateTime(task.updated_at)}</span>,
            },
            {
              key: 'elapsed',
              label: '执行耗时',
              children: (
                <span className="tabular-nums">
                  {formatElapsedDuration(task.started_at, task.finished_at)}
                </span>
              ),
            },
          ]}
        />
      </SectionCard>
    </div>
  )
}
