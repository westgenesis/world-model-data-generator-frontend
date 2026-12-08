import type { AlertStrategyItem, AlertStrategySummary, AlertTypeInfo } from '@/api/alerts'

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

/** `/api/v1/alerts/statistics` 测试响应样例 */
export const MOCK_ALERT_STATISTICS_RESPONSE = {
  data: {
    strategies: 8,
    enabled_strategies: 6,
    total: 120,
    today: 15,
    firing: 4,
    resolved: 116,
    open: 7,
    urgent: 2,
    important: 9,
    notice: 109,
  },
  request_id: 'req-alert-stats-001',
}

/** `/api/v1/projects/options` 测试样例 */
export const MOCK_ALERT_PROJECT_OPTIONS = [
  { id: 12, name: '自动驾驶雨雾场景合成', archived: false },
  { id: 18, name: '夜间高速场景归档项目', archived: true },
]

/** `/api/v1/alerts/strategies` 测试列表样例 */
export const MOCK_ALERT_STRATEGIES: AlertStrategySummary[] = [
  {
    strategy_id: 101,
    name: '平台安全基线策略',
    description: '监控系统存储空间与运行水位',
    scope: 'platform',
    scope_label: '平台级',
    project_id: null,
    project_name: null,
    channel_settings: {
      inapp: { enabled: true, windows: [] },
      email: {
        enabled: true,
        windows: [{ weekdays: [1, 2, 3, 4, 5], start: '09:00', end: '18:00' }],
      },
    },
    receiver_ids: [1, 2],
    version: 3,
    enabled: true,
    created_by: 1,
    created_at: '2026-12-01T08:00:00Z',
    updated_at: '2026-12-02T10:30:00Z',
  },
  {
    strategy_id: 102,
    name: '自动驾驶项目告警策略',
    description: null,
    scope: 'project',
    scope_label: '项目级',
    project_id: 12,
    project_name: '自动驾驶雨雾场景合成',
    channel_settings: {
      inapp: { enabled: true, windows: [] },
      email: { enabled: false, windows: [] },
    },
    receiver_ids: [10],
    version: 1,
    enabled: false,
    created_by: 1,
    created_at: '2026-12-01T09:00:00Z',
    updated_at: '2026-12-01T09:00:00Z',
  },
]

/** `/api/v1/alerts/strategies/101` 测试详情样例 */
export const MOCK_ALERT_STRATEGY_DETAIL: AlertStrategyItem = {
  ...MOCK_ALERT_STRATEGIES[0],
  rules: [
    {
      rule_id: 501,
      type_code: 'system.storage_high',
      level: 'important',
      level_label: '重要',
      params: { operator: '>=', threshold: 85 },
      channel_settings: null,
      receiver_ids: null,
      mandatory: false,
      cooldown_minutes: 15,
      enabled: true,
    },
  ],
}
