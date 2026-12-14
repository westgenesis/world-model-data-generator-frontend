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

/** 种子归属数据集摘要（对应后端 SeedDatasetRead） */
export const seedDatasetRefSchema = z.object({
  id: z.number().int(),
  name: z.string(),
})

/** 种子归属数据集摘要 */
export type SeedDatasetRef = z.infer<typeof seedDatasetRefSchema>

/** 种子传感器相机行（对应后端 SeedCameraRead） */
export const seedCameraSchema = z.object({
  key: z.string(),
  view: z.string(),
  id: z.number().int(),
  intrinsics: z.string(),
})

/** 种子传感器相机行 */
export type SeedCamera = z.infer<typeof seedCameraSchema>

/** 种子地图图层摘要（对应后端 SeedMapLayerRead） */
export const seedMapLayerSchema = z.object({
  count: z.number().int(),
  values: z.record(z.string(), z.array(z.string())).nullable(),
})

/** 种子地图图层摘要 */
export type SeedMapLayer = z.infer<typeof seedMapLayerSchema>

/** 种子预检单项（对应后端 SeedPrecheckItem） */
export const seedPrecheckItemSchema = z.object({
  key: z.string(),
  ok: z.boolean(),
  detail: z.string(),
})

/** 种子预检单项 */
export type SeedPrecheckItem = z.infer<typeof seedPrecheckItemSchema>

/** 种子概览 schema（对应后端 SeedOverviewRead，用于增强泛化种子卡片与预检） */
export const seedOverviewSchema = z.object({
  seed_id: z.number().int(),
  /** 片段形态：scene 原始几何 / control 控制视频 / null 无处理产物 */
  entry: z.string().nullable(),
  status: z.enum(SeedStatus.values),
  dataset: seedDatasetRefSchema.nullable(),
  tags: z.array(z.string()).default([]),
  modality: z.record(z.string(), z.unknown()).nullable(),
  fps: z.number().nullable(),
  frames: z.number().int().nullable(),
  duration_s: z.number().nullable(),
  ego_pose_count: z.number().int().nullable(),
  track_count: z.number().int().nullable(),
  cameras: z.array(seedCameraSchema).nullable(),
  has_lidar_to_vehicle: z.boolean().nullable(),
  map_layers: z.record(z.string(), seedMapLayerSchema).nullable(),
  pose_ts_check: z.record(z.string(), z.unknown()).nullable(),
  /** 是否通过增强泛化全部预检项 */
  eligible: z.boolean(),
  /** 预检明细 */
  precheck: z.array(seedPrecheckItemSchema),
})

/** 种子概览 */
export type SeedOverview = z.infer<typeof seedOverviewSchema>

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

/**
 * 种子数据详情查询配置（对应 GET /api/v1/seeds/{seed_id}）
 * @param seedId - 种子 ID
 * @param enabled - 是否启用查询
 */
export const seedDetailQueryOptions = (seedId: number | undefined, enabled = true) =>
  queryOptions({
    queryKey: [...SEEDS_QUERY_KEY, 'detail', seedId],
    queryFn: () => getJson(`v1/seeds/${seedId}`, envelope(seedSchema)),
    enabled: enabled && seedId !== undefined,
  })

/**
 * 种子概览与增强泛化预检查询配置（对应 GET /api/v1/seeds/{seed_id}/overview）
 * @param seedId - 种子 ID
 * @param enabled - 是否启用查询
 */
export const seedOverviewQueryOptions = (seedId: number | undefined, enabled = true) =>
  queryOptions({
    queryKey: [...SEEDS_QUERY_KEY, 'overview', seedId],
    queryFn: () => getJson(`v1/seeds/${seedId}/overview`, envelope(seedOverviewSchema)),
    enabled: enabled && seedId !== undefined,
  })
