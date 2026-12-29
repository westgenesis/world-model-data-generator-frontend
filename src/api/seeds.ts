import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { SeedDataType, SeedStatus } from '@/constants/enums'
import { getJson, http } from '@/lib/http'
import type { PageParams } from './common'
import { envelope, pagedSchema } from './common'

/** 后端时间字段：不同接口时区格式不一致，仅用于展示格式化，不做严格校验 */
const dateTime = z.string()

/* --------------------------------- 数据模型 --------------------------------- */

/** 种子统计卡 schema（对应后端 SeedStatsRead，M4 列表头六卡） */
export const seedStatsSchema = z.object({
  /** 片段总数 */
  total: z.number().int(),
  /** scene 片段数 */
  scene_count: z.number().int(),
  /** control 片段数 */
  control_count: z.number().int(),
  /** 处理完成数（status=registered） */
  completed: z.number().int(),
  /** 处理中数（status=processing） */
  processing: z.number().int(),
  /** 总容量（字节求和） */
  size_bytes_total: z.number(),
})

/** 种子统计卡 */
export type SeedStats = z.infer<typeof seedStatsSchema>

/** scene tab 列表行 schema（对应后端 SeedSceneRead） */
export const seedSceneSchema = z.object({
  data_type: z.literal('scene'),
  id: z.number().int(),
  /** 片段名称；null 表示未命名 */
  name: z.string().nullable(),
  /** 所属项目 ID；未归属为 null */
  project_id: z.number().int().nullable().optional(),
  /** 所属项目名称；未归属或解析不到为 null */
  project_name: z.string().nullable(),
  /** 传感器构成（键已译中文：图像/点云/标签/GNSS/道路线/标定；fps/pointScale 透传） */
  modality: z.record(z.string(), z.unknown()).nullable(),
  duration_sec: z.number().nullable(),
  frames: z.number().int().nullable(),
  status: z.enum(SeedStatus.values),
  tags: z.array(z.unknown()).nullable().default(null),
  /** 已切子片段数；0 表示未切片 */
  slice_count: z.number().int().default(0),
  /** 被引用次数 */
  reference_count: z.number().int().default(0),
  updated_at: dateTime,
})

/** scene tab 列表行 */
export type SeedScene = z.infer<typeof seedSceneSchema>

/** control tab 列表行 schema（对应后端 SeedControlRead） */
export const seedControlSchema = z.object({
  data_type: z.literal('control'),
  id: z.number().int(),
  /** control 种子名（源种子名 + -control） */
  name: z.string().nullable(),
  /** 来源 scene 种子 ID */
  source_seed_id: z.number().int().nullable(),
  /** 来源原始 scene 片段名称；源缺失为 null */
  source_seed_name: z.string().nullable(),
  /** 所属项目 ID；未归属为 null */
  project_id: z.number().int().nullable().optional(),
  /** 所属项目名称；未归属或解析不到为 null */
  project_name: z.string().nullable().optional(),
  status: z.enum(SeedStatus.values),
  tags: z.array(z.unknown()).nullable().default(null),
  /** 被引用次数 */
  reference_count: z.number().int().default(0),
  updated_at: dateTime,
})

/** control tab 列表行 */
export type SeedControl = z.infer<typeof seedControlSchema>

/** 种子列表项判别联合 schema（按 data_type 区分 scene 与 control） */
export const seedListItemSchema = z.discriminatedUnion('data_type', [
  seedSceneSchema,
  seedControlSchema,
])

/** 种子列表项 */
export type SeedListItem = z.infer<typeof seedListItemSchema>

/** 种子行详情 schema（对应后端 SeedDetailRead，GET /api/v1/seeds/{seed_id}） */
export const seedDetailSchema = z.object({
  data_type: z.enum(SeedDataType.values),
  id: z.number().int(),
  name: z.string().nullable(),
  project_id: z.number().int().nullable(),
  dataset_id: z.number().int().nullable(),
  /** 处理产物地址 JSON {entry_scene, storage}；未处理为 null */
  source_ref: z.string().nullable(),
  /** 原始源资产地址（建行时写入的原始包位置） */
  origin_ref: z.string().nullable().optional(),
  modality: z.record(z.string(), z.unknown()).nullable(),
  size_bytes: z.number().nullable(),
  duration_sec: z.number().nullable(),
  frames: z.number().int().nullable(),
  tags: z.array(z.unknown()).nullable().default(null),
  lineage: z.record(z.string(), z.unknown()).nullable(),
  parent_seed_id: z.number().int().nullable().default(null),
  task_id: z.string().nullable().default(null),
  status: z.enum(SeedStatus.values),
  updated_at: dateTime,
})

/** 种子行详情 */
export type SeedDetail = z.infer<typeof seedDetailSchema>

/** 通用种子选择与回显对象（兼容列表项与详情接口回显） */
export type Seed = SeedListItem | SeedDetail

/** 归属数据集摘要 schema（对应后端 SeedDatasetRead） */
export const seedDatasetRefSchema = z.object({
  id: z.number().int(),
  name: z.string(),
})

/** 归属数据集摘要 */
export type SeedDatasetRef = z.infer<typeof seedDatasetRefSchema>

/** 来源接入任务 schema（对应后端 SeedIngestTaskRead） */
export const seedIngestTaskSchema = z.object({
  job_id: z.string().nullable(),
  /** 接入任务名称（无任务行时为 null） */
  name: z.string().nullable().optional(),
  status: z.string().nullable(),
  source_ref: z.string().nullable(),
})

/** 来源接入任务 */
export type SeedIngestTask = z.infer<typeof seedIngestTaskSchema>

/** 标定文件计数 schema（对应后端 SeedCalibrationRead） */
export const seedCalibrationSchema = z.object({
  camera_intrinsics: z.number().int().nullable(),
  camera_to_vehicle: z.number().int().nullable(),
  total: z.number().int().nullable(),
})

/** 标定文件计数 */
export type SeedCalibration = z.infer<typeof seedCalibrationSchema>

/** 详情基础信息卡 schema（对应后端 SeedBasicRead） */
export const seedBasicSchema = z.object({
  dataset: seedDatasetRefSchema.nullable(),
  ingest_task: seedIngestTaskSchema.nullable(),
  sensor_config: z.string().nullable(),
  calibration: seedCalibrationSchema.nullable(),
})

/** 详情基础信息卡 */
export type SeedBasic = z.infer<typeof seedBasicSchema>

/** 详情数据构成卡 schema（对应后端 SeedCompositionRead） */
export const seedCompositionSchema = z.object({
  modality: z.record(z.string(), z.unknown()).nullable(),
  duration_sec: z.number().nullable(),
  frames: z.number().int().nullable(),
  fps: z.number().nullable(),
  resolution: z.string().nullable(),
  point_scale_per_frame: z.string().nullable(),
  size_bytes: z.number().nullable(),
})

/** 详情数据构成卡 */
export type SeedComposition = z.infer<typeof seedCompositionSchema>

/** 首帧预览行 schema（对应后端 SeedPreviewRead） */
export const seedPreviewSchema = z.object({
  /** 相机键（去 camera_ 前缀）；lidar 表示点云帧 */
  camera: z.string(),
  /** 首帧毫秒时间戳；无产物或未配置 MinIO 时为 null */
  first_ts: z.number().int().nullable(),
  /** 首帧预签名 GET URL（前端直连展示/下载；无产物或未配置 MinIO 时为 null） */
  first_url: z.string().nullable(),
})

/** 首帧预览行 */
export type SeedPreview = z.infer<typeof seedPreviewSchema>

/** 调用统计卡 schema（对应后端 SeedCallStatsRead） */
export const seedCallStatsSchema = z.object({
  reference_count: z.number().int(),
  gen_task_count: z.number().int(),
  gen_scene_count: z.number().int(),
  last_called_at: dateTime.nullable(),
})

/** 调用统计卡 */
export type SeedCallStats = z.infer<typeof seedCallStatsSchema>

/** 血缘追踪卡 schema（对应后端 SeedLineageRead） */
export const seedLineageSchema = z.object({
  upstream: z.array(z.string()),
  downstream: z.array(z.string()),
})

/** 血缘追踪卡 */
export type SeedLineage = z.infer<typeof seedLineageSchema>

/** 种子详情六卡概览 schema（对应后端 SeedOverviewRead，GET /api/v1/seeds/{seed_id}/overview） */
export const seedOverviewSchema = z.object({
  seed_id: z.number().int(),
  name: z.string().nullable(),
  data_type: z.enum(SeedDataType.values),
  status: z.enum(SeedStatus.values),
  project_name: z.string().nullable(),
  created_by: z.string().nullable(),
  created_at: dateTime.nullable(),
  basic: seedBasicSchema,
  composition: seedCompositionSchema,
  scene_tags: z.array(z.string()),
  preview: z.array(seedPreviewSchema),
  lidar_preview: seedPreviewSchema.nullable(),
  call_stats: seedCallStatsSchema,
  lineage: seedLineageSchema,
})

/** 种子详情六卡概览 */
export type SeedOverview = z.infer<typeof seedOverviewSchema>

/** 单帧元数据 schema（对应后端 FrameRead） */
export const seedFrameSchema = z.object({
  /** 毫秒时间戳（帧文件名） */
  ts: z.number().int(),
  /** MinIO 对象完整 key */
  key: z.string(),
  /** 字节数 */
  size: z.number().int(),
})

/** 单帧元数据 */
export type SeedFrame = z.infer<typeof seedFrameSchema>

/** 相机帧清单 schema（对应后端 FrameListRead） */
export const seedFrameListSchema = z.object({
  seed_id: z.number().int(),
  camera: z.string(),
  prefix: z.string(),
  count: z.number().int(),
  frames: z.array(seedFrameSchema),
})

/** 相机帧清单 */
export type SeedFrameList = z.infer<typeof seedFrameListSchema>

/* --------------------------------- 查询 --------------------------------- */

/** 种子数据模块根 queryKey */
export const SEEDS_QUERY_KEY = ['seeds'] as const

/** 种子统计查询参数（对应 GET /api/v1/seeds/stats） */
export interface SeedStatsParams {
  project_id?: number
  dataset_id?: number
}

/**
 * 种子顶部统计卡查询配置（GET /api/v1/seeds/stats）
 * @param params - 项目与数据集收敛参数
 */
export const seedStatsQueryOptions = (params: SeedStatsParams = {}) =>
  queryOptions({
    queryKey: [...SEEDS_QUERY_KEY, 'stats', params],
    queryFn: () =>
      getJson('v1/seeds/stats', envelope(seedStatsSchema), {
        project_id: params.project_id,
        dataset_id: params.dataset_id,
      }),
  })

/** 种子数据列表查询参数（对应 GET /api/v1/seeds） */
export interface SeedListParams extends PageParams {
  /** 按所属项目筛选 */
  project_id?: number
  /** 按归属数据集筛选 */
  dataset_id?: number
  /** 按数据形态分 tab 查（scene / control） */
  data_type?: SeedDataType
  /** 按处理状态筛选 */
  status?: SeedStatus
  /** 逗号分隔的模态 token（video/video6/lidar/gnssimu/gt/roadline，AND 关系） */
  modality?: string
  /** 天气标签（如 sunny/rainy/snowy/foggy/night） */
  weather?: string
  /** 是否有子切片 */
  has_slice?: boolean
  /** 关键词（ID 精确 / source_ref 模糊 / tags 包含） */
  keyword?: string
}

/**
 * 种子数据分页列表查询配置（GET /api/v1/seeds）
 * @param params - 分页与多维筛选参数
 */
export const seedListQueryOptions = (params: SeedListParams) =>
  queryOptions({
    queryKey: [...SEEDS_QUERY_KEY, 'list', params],
    queryFn: () =>
      getJson('v1/seeds', envelope(pagedSchema(seedListItemSchema)), {
        project_id: params.project_id,
        dataset_id: params.dataset_id,
        data_type: params.data_type,
        status: params.status,
        modality: params.modality,
        weather: params.weather,
        has_slice: params.has_slice,
        keyword: params.keyword,
        page: params.page,
        size: params.pageSize,
      }),
    placeholderData: keepPreviousData,
  })

/**
 * 种子数据行详情查询配置（GET /api/v1/seeds/{seed_id}）
 * @param seedId - 种子 ID
 * @param enabled - 是否启用查询
 */
export const seedDetailQueryOptions = (seedId: number | undefined, enabled = true) =>
  queryOptions({
    queryKey: [...SEEDS_QUERY_KEY, 'detail', seedId],
    queryFn: () => getJson(`v1/seeds/${seedId}`, envelope(seedDetailSchema)),
    enabled: enabled && seedId !== undefined,
  })

/**
 * 种子详情六卡概览查询配置（GET /api/v1/seeds/{seed_id}/overview）
 * @param seedId - 种子 ID
 * @param enabled - 是否启用查询
 */
export const seedOverviewQueryOptions = (seedId: number | undefined, enabled = true) =>
  queryOptions({
    queryKey: [...SEEDS_QUERY_KEY, 'overview', seedId],
    queryFn: () => getJson(`v1/seeds/${seedId}/overview`, envelope(seedOverviewSchema)),
    enabled: enabled && seedId !== undefined,
  })

/**
 * 首帧预览清单查询配置（GET /api/v1/seeds/{seed_id}/preview）
 * @param seedId - 种子 ID
 * @param enabled - 是否启用查询
 */
export const seedPreviewListQueryOptions = (seedId: number | undefined, enabled = true) =>
  queryOptions({
    queryKey: [...SEEDS_QUERY_KEY, 'preview-list', seedId],
    queryFn: () => getJson(`v1/seeds/${seedId}/preview`, envelope(z.array(seedPreviewSchema))),
    enabled: enabled && seedId !== undefined,
  })

/**
 * 获取指定相机首帧预览图二进制内容（需携带 Bearer 认证，404/503 由调用方降级展示）
 * @param seedId - 种子 ID
 * @param camera - 相机键（可带或不带 camera_ 前缀）
 * @param signal - 取消信号
 * @returns 预览图 Blob
 */
export const fetchSeedPreviewBlob = async (
  seedId: number,
  camera: string,
  signal?: AbortSignal,
): Promise<Blob> =>
  http.get(`v1/seeds/${seedId}/preview/${encodeURIComponent(camera)}`, { signal }).blob()

/**
 * 首帧预览图二进制查询配置（GET /api/v1/seeds/{seed_id}/preview/{camera}）
 * @param seedId - 种子 ID
 * @param camera - 相机键
 * @param enabled - 是否启用查询（无产物时应关闭请求）
 */
export const seedPreviewImageQueryOptions = (
  seedId: number | undefined,
  camera: string | undefined,
  enabled = true,
) =>
  queryOptions({
    queryKey: [...SEEDS_QUERY_KEY, 'preview-image', seedId, camera],
    queryFn: ({ signal }) => fetchSeedPreviewBlob(seedId!, camera!, signal),
    enabled: enabled && seedId !== undefined && Boolean(camera),
    staleTime: 5 * 60_000,
    retry: false,
  })

/**
 * 相机帧清单查询配置（GET /api/v1/seeds/{seed_id}/scene/{camera}/frames）
 * @param seedId - 种子 ID
 * @param camera - 相机键
 * @param enabled - 是否启用查询
 */
export const seedCameraFramesQueryOptions = (
  seedId: number | undefined,
  camera: string | undefined,
  enabled = true,
) =>
  queryOptions({
    queryKey: [...SEEDS_QUERY_KEY, 'camera-frames', seedId, camera],
    queryFn: () =>
      getJson(
        `v1/seeds/${seedId}/scene/${encodeURIComponent(camera!)}/frames`,
        envelope(seedFrameListSchema),
      ),
    enabled: enabled && seedId !== undefined && Boolean(camera),
  })
