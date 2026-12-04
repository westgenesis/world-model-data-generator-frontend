import type { AlertTypeInfo } from '@/api/alerts'

/** `/api/v1/alerts/types` 标准测试样例数据 */
export const MOCK_ALERT_TYPES: AlertTypeInfo[] = [
  {
    code: 'task.state_changed',
    name: '任务状态变更',
    module: 'task',
    category: 'task_notice',
    scope: 'project',
    default_channels: ['inapp', 'email'],
    default_params: { states: ['completed', 'failed', 'terminated'] },
    param_schema: {
      states: {
        type: 'array',
        label: '触发状态',
        description: '选择需要产生告警的任务状态',
        items: {
          type: 'string',
          options: [
            { value: 'completed', label: '已完成', description: '任务所有节点执行成功' },
            { value: 'failed', label: '失败', description: '任务执行失败并终止' },
            { value: 'terminated', label: '已终止', description: '任务被人工或系统终止' },
          ],
        },
      },
    },
    state_levels: { completed: 'notice', failed: 'urgent', terminated: 'important' },
  },
  {
    code: 'qc.status_changed',
    name: '数据质检状态变更',
    module: 'qc',
    category: 'quality_review',
    scope: 'project',
    default_channels: ['inapp', 'email'],
    default_params: { states: ['inspection_completed', 'review_assigned', 'truth_check_failed'] },
    param_schema: {
      states: {
        type: 'array',
        label: '触发状态',
        description: '选择需要产生告警的质检状态',
        items: {
          type: 'string',
          options: [
            { value: 'inspection_completed', label: '质检完成', description: '自动质检流程已完成' },
            { value: 'review_assigned', label: '复核待办', description: '质检结果进入人工复核' },
            { value: 'truth_check_failed', label: '真值检查不通过', description: '真值校验未通过' },
          ],
        },
      },
    },
    state_levels: {
      inspection_completed: 'notice',
      review_assigned: 'important',
      truth_check_failed: 'urgent',
    },
  },
  {
    code: 'system.storage_high',
    name: '系统存储空间不足',
    module: 'system',
    category: 'operation_alert',
    scope: 'platform',
    default_channels: ['inapp', 'email'],
    default_params: { operator: '>', threshold: 90 },
    param_schema: {
      operator: {
        type: 'string',
        label: '比较方式',
        description: '当前使用率与阈值的关系',
        options: [
          { value: '>', label: '大于', description: '当前值大于阈值时触发' },
          { value: '>=', label: '大于等于', description: '当前值大于等于阈值时触发' },
          { value: '<', label: '小于', description: '当前值小于阈值时触发' },
          { value: '<=', label: '小于等于', description: '当前值小于等于阈值时触发' },
          { value: '==', label: '等于', description: '当前值等于阈值时触发' },
        ],
      },
      threshold: {
        type: 'number',
        label: '告警阈值',
        description: '已用存储空间百分比超过该值时触发，单位 %',
      },
    },
    state_levels: {},
  },
]
