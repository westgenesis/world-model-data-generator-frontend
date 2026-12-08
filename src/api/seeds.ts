import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { SeedStatus } from '@/constants/enums'
import { getJson } from '@/lib/http'
import type { PageParams } from './common'
import { envelope, pagedSchema } from './common'

/** 后端时间字段：不同接口时区格式不一致，仅用于展示格式化，不做严格校验 */
const dateTime = z.string()

/* --------------------------------- 数据模型 --------------------------------- */

/** 种子数据 schema（对应后端 SeedRead） */
export const seedSchema = z.object({
  id: z.number().int(),
  /** 种子名；null 表示未命名 */
  name: z.string().nullable(),
  project_id: z.number().int().nullable(),
  /** 处理产物地址 JSON 字符串；未处理或无产物为 null */
  source_ref: z.string().nullable(),
  size_bytes: z.number().nullable(),
  duration_sec: z.number().nullable(),
  frames: z.number().int().nullable(),
  tags: z.array(z.unknown()).nullable(),
  lineage: z.record(z.string(), z.unknown()).nullable(),
  pose_ts_check: z.record(z.string(), z.unknown()).nullable(),
  task_id: z.string().nullable(),
  status: z.enum(SeedStatus.values),
  /** 数据类型：real_vehicle 实车采集 / control 世界模型生成 */
  data_type: z.string(),
  created_at: dateTime,
  updated_at: dateTime,
})

/** 种子数据 */
export type Seed = z.infer<typeof seedSchema>

/* --------------------------------- 查询 --------------------------------- */

/** 种子数据模块 queryKey */
export const SEEDS_QUERY_KEY = ['seeds'] as const

/** 种子数据列表查询参数（对应 GET /api/v1/seeds） */
export interface SeedListParams extends PageParams {
  /** 按所属项目筛选 */
  project_id?: number
  /** 按归属数据集筛选 */
  dataset_id?: number
  /** 按处理状态筛选 */
  status?: SeedStatus
  /** 逗号分隔的模态 token（video/video6/lidar/gnssimu/gt/roadline，AND 关系） */
  modality?: string
  /** 关键词（ID 精确 / source_ref 模糊 / tags 包含） */
  keyword?: string
}

/**
 * 种子数据分页列表查询配置
 * @param params - 分页与项目、数据集、状态、模态、关键词筛选参数
 */
export const seedListQueryOptions = (params: SeedListParams) =>
  queryOptions({
    queryKey: [...SEEDS_QUERY_KEY, 'list', params],
    queryFn: () =>
      getJson('v1/seeds', envelope(pagedSchema(seedSchema)), {
        project_id: params.project_id,
        dataset_id: params.dataset_id,
        status: params.status,
        modality: params.modality,
        keyword: params.keyword,
        page: params.page,
        size: params.pageSize,
      }),
    placeholderData: keepPreviousData,
  })
