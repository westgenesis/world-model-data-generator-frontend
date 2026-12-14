import dayjs from 'dayjs'
import type { GenTask } from '@/api/tasks'
import { EMPTY_TEXT } from '@/lib/format'

/**
 * 格式化排队平均等待时长（秒 → 可读中文时长）
 * @param seconds - 等待时长（秒）
 * @returns 如 `12 分钟`、`1 小时 20 分`、`45 秒`；无效值返回占位符
 */
export const formatWaitDuration = (seconds: number | null | undefined): string => {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return EMPTY_TEXT
  }
  const totalSec = Math.round(seconds)
  if (totalSec < 60) return `${totalSec} 秒`
  const totalMin = Math.round(totalSec / 60)
  if (totalMin < 60) return `${totalMin} 分钟`
  const hours = Math.floor(totalMin / 60)
  const minutes = totalMin % 60
  return minutes > 0 ? `${hours} 小时 ${minutes} 分` : `${hours} 小时`
}

/**
 * 计算起止时间之间的耗时描述
 * @param startedAt - 开始时间 ISO 字符串
 * @param finishedAt - 完成时间 ISO 字符串
 * @returns 如 `18 分钟`、`2 小时 10 分`；缺少起止时间或无效时返回占位符
 */
export const formatElapsedDuration = (
  startedAt: string | null | undefined,
  finishedAt: string | null | undefined,
): string => {
  if (!startedAt || !finishedAt) return EMPTY_TEXT
  const diffSec = dayjs(finishedAt).diff(dayjs(startedAt), 'second')
  if (!Number.isFinite(diffSec) || diffSec < 0) return EMPTY_TEXT
  return formatWaitDuration(diffSec)
}

/**
 * 将后端失败率统一转换为 0–100 的百分比数值
 * @param rate - 后端返回的 fail_rate（兼容 0–1 小数比例或 0–100 百分数）
 * @returns 0–100 之间的百分比数值
 */
export const toFailRatePercent = (rate: number): number => {
  if (!Number.isFinite(rate) || rate <= 0) return 0
  return rate > 1 ? Math.min(100, rate) : Math.min(100, rate * 100)
}

/**
 * 格式化任务数据来源文案
 * @param task - 生成任务对象
 * @returns 如 `场景 101`、`种子 202`；无关联来源时返回占位符
 */
export const formatTaskSource = (
  task: Pick<GenTask, 'task_type' | 'scene_id' | 'seed_id'>,
): string => {
  if (task.task_type === 'generation' && task.scene_id !== null) {
    return `场景 ${task.scene_id}`
  }
  if (task.task_type === 'generalization' && task.seed_id !== null) {
    return `种子 ${task.seed_id}`
  }
  if (task.scene_id !== null) return `场景 ${task.scene_id}`
  if (task.seed_id !== null) return `种子 ${task.seed_id}`
  return EMPTY_TEXT
}
