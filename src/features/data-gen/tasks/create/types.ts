import type { Seed } from '@/api/seeds'
import type { TaskRowCaptions, TaskRowCreateInput } from '@/api/tasks'
import type { TaskPriority, TaskType } from '@/constants/enums'
import { TaskCameraKey } from '@/constants/enums'

/** 新建任务向导步骤索引（0~3 对应 4 步） */
export type TaskCreateStep = 0 | 1 | 2 | 3

/** 带前端唯一键的泛化配置行草稿 */
export interface DraftConfigRow extends TaskRowCreateInput {
  /** 前端列表渲染稳定键 */
  key: string
}

/** 新建任务 4 步向导的聚合草稿状态 */
export interface TaskCreateDraft {
  task_type: TaskType
  name: string
  project_id: number | undefined
  priority: TaskPriority
  dataset_id: number | undefined
  description: string
  seed_id: number | null
  selectedSeed: Seed | null
  config_rows: DraftConfigRow[]
}

/** 递增序号，保证每条新建配置行具备唯一 key */
let rowKeyCounter = 1

/**
 * 创建空的 6 路固定相机视角描述对象（无默认值，需由用户逐项输入）
 * @returns 6 个固定相机键对应的空字符串映射
 */
export const createEmptyCaptions = (): TaskRowCaptions => ({
  camera_front_wide_120fov: '',
  camera_cross_left_120fov: '',
  camera_cross_right_120fov: '',
  camera_rear_left_70fov: '',
  camera_rear_tele_30fov: '',
  camera_rear_right_70fov: '',
})

/**
 * 统计已填写（非纯空白）的相机视角数量
 * @param captions - 6 路相机描述对象
 */
export const countFilledCaptions = (captions: TaskRowCaptions): number =>
  TaskCameraKey.values.filter((key) => captions[key].trim().length > 0).length

/**
 * 生成默认泛化配置行（默认 720p、开启点云、正午晴天、强度 0.5、中国，clip_count 固定 1）
 * @returns 默认配置行草稿
 */
export const createDefaultConfigRow = (): DraftConfigRow => ({
  key: `row-${rowKeyCounter++}`,
  resolution: '720',
  generate_point_cloud: true,
  clip_count: 1,
  appearance: {
    time_of_day: 'noon',
    weather: 'clear',
    intensity: 0.5,
    geographic_setting: 'China',
    captions: createEmptyCaptions(),
  },
})

/**
 * 复制一条已有配置行并分配新的前端 key
 * @param source - 待复制的配置行
 * @returns 新配置行副本
 */
export const cloneConfigRow = (source: DraftConfigRow): DraftConfigRow => ({
  ...source,
  key: `row-${rowKeyCounter++}`,
  appearance: {
    ...source.appearance,
    captions: { ...source.appearance.captions },
  },
})
