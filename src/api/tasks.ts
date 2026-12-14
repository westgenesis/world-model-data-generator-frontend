import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import {
  GenTaskStatus,
  TaskCameraKey,
  TaskGeographicSetting,
  TaskPriority,
  TaskResolution,
  TaskRowStatus,
  TaskTimeOfDay,
  TaskType,
  TaskWeather,
} from '@/constants/enums'
import { getJson, sendJson } from '@/lib/http'
import type { PageParams } from './common'
import { envelope, pagedSchema } from './common'

/** 后端时间字段：不同接口时区格式不一致，仅用于展示格式化，不做严格校验 */
const dateTime = z.string()

/* --------------------------------- 数据模型 --------------------------------- */

/** 泛化配置行外观配置 schema（对应后端 TaskRowAppearance） */
export const taskRowAppearanceSchema = z.object({
  /** 时段（morning / noon / evening / night） */
  time_of_day: z.enum(TaskTimeOfDay.values),
  /** 天气（clear / rain / snow / fog） */
  weather: z.enum(TaskWeather.values),
  /** 天气强度（0~1） */
  intensity: z.number(),
  /** 地域场景（China / USA / Europe） */
  geographic_setting: z.enum(TaskGeographicSetting.values),
  /** 6 固定相机视角英文描述 */
  captions: z.record(z.string(), z.string()),
})

/** 泛化配置行外观配置 */
export type TaskRowAppearance = z.infer<typeof taskRowAppearanceSchema>

/** 任务列表行 / 详情头部 schema（对应后端 TaskRead） */
export const taskSchema = z.object({
  id: z.number().int(),
  project_id: z.number().int(),
  name: z.string(),
  task_type: z.enum(TaskType.values),
  status: z.enum(GenTaskStatus.values),
  /** 暂停标记（running 状态的子标记） */
  pause_flag: z.boolean(),
  /** 是否等待人工确认跳过 */
  awaiting_skip: z.boolean(),
  /** 风险标记 */
  risk_flag: z.boolean(),
  priority: z.enum(TaskPriority.values),
  scene_id: z.number().int().nullable(),
  seed_id: z.number().int().nullable(),
  plan_id: z.number().int().nullable(),
  dataset_id: z.number().int(),
  template_id: z.number().int().nullable(),
  description: z.string().nullable(),
  /** 执行进度（0–100） */
  progress: z.number().int(),
  /** 计划产出片段总数 */
  clip_total: z.number().int(),
  /** 已产出片段数 */
  clip_done: z.number().int(),
  /** 失败率 */
  fail_rate: z.number(),
  /** 失败原因 */
  fail_reason: z.string().nullable(),
  /** 创建者用户 ID */
  created_by: z.number().int().nullable(),
  created_at: dateTime,
  updated_at: dateTime,
  started_at: dateTime.nullable(),
  finished_at: dateTime.nullable(),
})

/** 生成任务 */
export type GenTask = z.infer<typeof taskSchema>

/** 任务配置行 schema（对应后端 TaskRowRead） */
export const taskRowSchema = z.object({
  id: z.number().int(),
  task_id: z.number().int(),
  seq: z.number().int(),
  scene_id: z.number().int(),
  /** 生成任务的环境参数字符串 */
  env_param: z.string().nullable(),
  /** 分辨率（如 480 / 720 / 1080） */
  resolution: z.string().nullable(),
  /** 泛化任务的外观结构化配置 */
  appearance: taskRowAppearanceSchema.nullable(),
  /** 是否生成点云 */
  generate_point_cloud: z.boolean().nullable(),
  /** 渲染请求标识 */
  request_id: z.string().nullable(),
  /** 计划生成片段数 */
  clip_count: z.number().int(),
  /** 产出片段 ID */
  clip_id: z.number().int().nullable(),
  status: z.enum(TaskRowStatus.values),
  created_at: dateTime,
})

/** 任务配置行 */
export type GenTaskRow = z.infer<typeof taskRowSchema>

/** 任务统计卡 schema（对应后端 TaskStats） */
export const taskStatsSchema = z.object({
  /** 全部任务数 */
  total: z.number().int(),
  /** 排队中任务数 */
  queued: z.number().int(),
  /** 排队中平均等待时长（秒） */
  queued_avg_wait_sec: z.number(),
  /** 运行中任务数 */
  running: z.number().int(),
  /** 已完成任务数 */
  completed: z.number().int(),
  /** 失败与已终止任务数 */
  failed_terminated: z.number().int(),
  /** 已归档任务数 */
  archived: z.number().int(),
})

/** 任务统计卡 */
export type GenTaskStats = z.infer<typeof taskStatsSchema>

/** 任务详情 schema（对应后端 TaskDetail） */
export const taskDetailSchema = z.object({
  task: taskSchema,
  config_rows: z.array(taskRowSchema),
  /** 提交时冻结的只读配置快照 */
  freeze_snapshot: z.record(z.string(), z.unknown()),
})

/** 任务详情 */
export type GenTaskDetail = z.infer<typeof taskDetailSchema>

/** 新建任务响应 schema（对应后端 TaskCreated） */
export const taskCreatedSchema = z.object({
  task_id: z.number().int(),
  status: z.enum(GenTaskStatus.values),
})

/** 新建任务响应 */
export type TaskCreated = z.infer<typeof taskCreatedSchema>

/* --------------------------------- 表单 / 请求 --------------------------------- */

/** 新建任务基础信息表单 schema（第 2 步基础信息，供 zodRule 复用） */
export const taskBasicInfoSchema = z.object({
  name: z
    .string('请输入任务名称')
    .trim()
    .min(1, '请输入任务名称')
    .max(64, '任务名称不超过 64 个字符'),
  project_id: z.number('请选择所属项目').int().positive('请选择所属项目'),
  priority: z.enum(TaskPriority.values, '请选择任务优先级'),
  dataset_id: z.number('请选择目标数据集').int().positive('请选择目标数据集'),
  description: z.string().max(255, '任务描述不超过 255 个字符'),
})

/** 新建任务基础信息表单值 */
export type TaskBasicInfoValues = z.infer<typeof taskBasicInfoSchema>

/** 生成单路相机英文描述必填校验 schema */
const cameraCaptionSchema = (key: TaskCameraKey) => {
  const label = TaskCameraKey.getLabel(key)
  return z.string(`请输入「${label}」视角英文描述`).trim().min(1, `请输入「${label}」视角英文描述`)
}

/** 6 路固定相机视角英文描述表单 schema（每路必填、无默认值） */
export const taskRowCaptionsFormSchema = z.object({
  camera_front_wide_120fov: cameraCaptionSchema('camera_front_wide_120fov'),
  camera_cross_left_120fov: cameraCaptionSchema('camera_cross_left_120fov'),
  camera_cross_right_120fov: cameraCaptionSchema('camera_cross_right_120fov'),
  camera_rear_left_70fov: cameraCaptionSchema('camera_rear_left_70fov'),
  camera_rear_tele_30fov: cameraCaptionSchema('camera_rear_tele_30fov'),
  camera_rear_right_70fov: cameraCaptionSchema('camera_rear_right_70fov'),
})

/** 6 路固定相机视角描述对象 */
export type TaskRowCaptions = z.infer<typeof taskRowCaptionsFormSchema>

/** 新建泛化配置行外观表单 schema（4 项环境参数 + 6 路固定相机英文描述，全必填） */
export const taskRowAppearanceFormSchema = z.object({
  time_of_day: z.enum(TaskTimeOfDay.values, '请选择时段'),
  weather: z.enum(TaskWeather.values, '请选择天气'),
  intensity: z.number('请输入天气强度').min(0, '天气强度不能小于 0').max(1, '天气强度不能大于 1'),
  geographic_setting: z.enum(TaskGeographicSetting.values, '请选择地域场景'),
  captions: taskRowCaptionsFormSchema,
})

/** 新建泛化配置行 schema（对应后端 TaskRowCreate，v1 clip_count 固定为 1） */
export const taskRowCreateSchema = z.object({
  resolution: z.enum(TaskResolution.values, '请选择分辨率'),
  appearance: taskRowAppearanceFormSchema,
  generate_point_cloud: z.boolean(),
  clip_count: z.number().int().min(1).max(1),
})

/** 新建泛化配置行请求体 */
export type TaskRowCreateInput = z.infer<typeof taskRowCreateSchema>

/** 新建增强泛化任务表单值（贯穿 4 步向导） */
export interface GeneralizationTaskFormValues extends TaskBasicInfoValues {
  task_type: 'generalization'
  seed_id: number
  config_rows: TaskRowCreateInput[]
}

/** 新建任务请求体（对应后端 POST /api/v1/tasks 的 TaskCreate） */
export interface TaskCreateInput {
  name: string
  project_id: number
  task_type: TaskType
  priority: TaskPriority
  dataset_id: number
  scene_id: number | null
  description: string | null
  seed_id: number | null
  config_rows: TaskRowCreateInput[] | null
}

/**
 * 增强泛化表单值 → POST /api/v1/tasks 请求体
 * @param values - 4 步向导汇总的表单值
 * @returns 符合后端 TaskCreate 契约的请求体
 */
export const toGeneralizationTaskCreateInput = (
  values: GeneralizationTaskFormValues,
): TaskCreateInput => ({
  name: values.name.trim(),
  project_id: values.project_id,
  task_type: 'generalization',
  priority: values.priority,
  dataset_id: values.dataset_id,
  scene_id: null,
  description: values.description.trim() || null,
  seed_id: values.seed_id,
  config_rows: values.config_rows.map((row) => ({
    resolution: row.resolution,
    generate_point_cloud: row.generate_point_cloud,
    // v1 固定为 1，隐藏字段由前端自动填充
    clip_count: 1,
    appearance: {
      time_of_day: row.appearance.time_of_day,
      weather: row.appearance.weather,
      intensity: Number(row.appearance.intensity.toFixed(2)),
      geographic_setting: row.appearance.geographic_setting,
      captions: {
        camera_front_wide_120fov: row.appearance.captions.camera_front_wide_120fov.trim(),
        camera_cross_left_120fov: row.appearance.captions.camera_cross_left_120fov.trim(),
        camera_cross_right_120fov: row.appearance.captions.camera_cross_right_120fov.trim(),
        camera_rear_left_70fov: row.appearance.captions.camera_rear_left_70fov.trim(),
        camera_rear_tele_30fov: row.appearance.captions.camera_rear_tele_30fov.trim(),
        camera_rear_right_70fov: row.appearance.captions.camera_rear_right_70fov.trim(),
      },
    },
  })),
})

/* --------------------------------- 查询 --------------------------------- */

/** 生成任务模块 queryKey */
export const TASKS_QUERY_KEY = ['tasks'] as const

/** 任务列表查询参数（对应 GET /api/v1/tasks） */
export interface TaskListParams extends PageParams {
  /** 按所属项目筛选 */
  project_id?: number
  /** 按任务状态筛选 */
  status?: GenTaskStatus
  /** 按任务类型筛选 */
  task_type?: TaskType
  /** 按优先级筛选 */
  priority?: TaskPriority
  /** 按创建者用户 ID 筛选 */
  created_by?: number
  /** 关键词（任务名称模糊 / ID 精确） */
  keyword?: string
}

/**
 * 生成任务分页列表查询配置
 * @param params - 分页与项目、状态、类型、优先级、创建者、关键词筛选参数
 */
export const taskListQueryOptions = (params: TaskListParams) =>
  queryOptions({
    queryKey: [...TASKS_QUERY_KEY, 'list', params],
    queryFn: () =>
      getJson('v1/tasks', envelope(pagedSchema(taskSchema)), {
        project_id: params.project_id,
        status: params.status,
        task_type: params.task_type,
        priority: params.priority,
        created_by: params.created_by,
        keyword: params.keyword,
        page: params.page,
        size: params.pageSize,
      }),
    placeholderData: keepPreviousData,
  })

/**
 * 任务统计卡查询配置（对应 GET /api/v1/tasks/stats）
 * @param projectId - 可选所属项目 ID
 */
export const taskStatsQueryOptions = (projectId?: number) =>
  queryOptions({
    queryKey: [...TASKS_QUERY_KEY, 'stats', projectId],
    queryFn: () =>
      getJson('v1/tasks/stats', envelope(taskStatsSchema), {
        project_id: projectId,
      }),
  })

/**
 * 任务详情查询配置（对应 GET /api/v1/tasks/{task_id}）
 * @param taskId - 任务 ID
 */
export const taskDetailQueryOptions = (taskId: number) =>
  queryOptions({
    queryKey: [...TASKS_QUERY_KEY, 'detail', taskId],
    queryFn: () => getJson(`v1/tasks/${taskId}`, envelope(taskDetailSchema)),
  })

/* --------------------------------- 写操作 --------------------------------- */

/**
 * 新建数据生成 / 泛化任务（创建即提交进入 queued 状态）
 * @param input - 符合后端 TaskCreate 契约的请求体
 * @returns 新建任务的 ID 与初始状态
 */
export const createTask = (input: TaskCreateInput): Promise<TaskCreated> =>
  sendJson('post', 'v1/tasks', input, envelope(taskCreatedSchema))
