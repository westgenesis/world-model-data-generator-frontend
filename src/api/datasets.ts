import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { DatasetType, EnabledState } from '@/constants/enums'
import { getJson, sendJson } from '@/lib/http'
import type { PageParams } from './common'
import { envelope, pagedSchema } from './common'

/** 后端时间字段：不同接口时区格式不一致，仅用于展示格式化，不做严格校验 */
const dateTime = z.string()

/* --------------------------------- 数据模型 --------------------------------- */

/** 数据集 schema（对应后端 DatasetRead） */
export const datasetSchema = z.object({
  id: z.number().int(),
  project_id: z.number().int(),
  name: z.string(),
  type: z.enum(DatasetType.values),
  description: z.string().nullable(),
  state: z.enum(EnabledState.values),
  /** 归入数据集的片段数 */
  member_count: z.number().int().nullable().optional(),
  /** 数据总字节数 */
  size_bytes: z.number(),
  created_by: z.number().int().nullable(),
  created_at: dateTime,
  updated_at: dateTime,
})

/** 数据集 */
export type Dataset = z.infer<typeof datasetSchema>

/* --------------------------------- 表单 / 请求 --------------------------------- */

/** 新增数据集请求 schema，同时用于表单校验 */
export const datasetCreateSchema = z.object({
  project_id: z.number('请选择所属项目').int().positive(),
  type: z.enum(DatasetType.values, '请选择数据集类型'),
  name: z
    .string('请输入数据集名称')
    .trim()
    .min(1, '请输入数据集名称')
    .max(64, '数据集名称不超过 64 个字符'),
  description: z.string().max(512, '数据集描述不超过 512 个字符'),
})

/** 新增数据集表单值 */
export type DatasetCreateValues = z.infer<typeof datasetCreateSchema>

/** 新增数据集请求体 */
export interface DatasetCreateInput {
  project_id: number
  type: DatasetType
  name: string
  description: string | null
}

/** 表单值 → 请求体：描述留空转 null */
export const toDatasetCreateInput = (values: DatasetCreateValues): DatasetCreateInput => ({
  project_id: values.project_id,
  type: values.type,
  name: values.name.trim(),
  description: values.description.trim() || null,
})

/** 编辑数据集请求 schema（局部更新：name/description/state，至少传一个） */
export const datasetUpdateSchema = z.object({
  name: z
    .string('请输入数据集名称')
    .trim()
    .min(1, '请输入数据集名称')
    .max(64, '数据集名称不超过 64 个字符'),
  description: z.string().max(512, '数据集描述不超过 512 个字符'),
  state: z.enum(EnabledState.values),
})

/** 编辑数据集表单值 */
export type DatasetUpdateValues = z.infer<typeof datasetUpdateSchema>

/** 编辑数据集请求体（局部更新：name/description/state，至少传一个） */
export interface DatasetUpdateInput {
  name?: string
  description?: string | null
  state?: EnabledState
}

/* --------------------------------- 查询 --------------------------------- */

/** 数据集模块 queryKey，写操作成功后统一失效 */
export const DATASETS_QUERY_KEY = ['datasets'] as const

/** 数据集列表查询参数 */
export interface DatasetListParams extends PageParams {
  /** 按项目筛选 */
  project_id?: number
  /** 按类型筛选 */
  type?: DatasetType
  /** 按状态筛选 */
  state?: EnabledState
  /** 名称关键词 */
  keyword?: string
}

/**
 * 数据集分页列表查询配置
 * @param params - 分页与筛选参数
 */
export const datasetListQueryOptions = (params: DatasetListParams) =>
  queryOptions({
    queryKey: [...DATASETS_QUERY_KEY, 'list', params],
    queryFn: () =>
      getJson('v1/datasets', envelope(pagedSchema(datasetSchema)), {
        project_id: params.project_id,
        type: params.type,
        state: params.state,
        keyword: params.keyword,
        page: params.page,
        size: params.pageSize,
      }),
    placeholderData: keepPreviousData,
  })

/**
 * 数据集详情查询配置
 * @param id - 数据集 ID
 */
export const datasetDetailQueryOptions = (id: number) =>
  queryOptions({
    queryKey: [...DATASETS_QUERY_KEY, 'detail', id],
    queryFn: () => getJson(`v1/datasets/${id}`, envelope(datasetSchema)),
  })

/* --------------------------------- 写操作 --------------------------------- */

/**
 * 新建数据集
 * @param input - 所属项目、类型、名称与描述
 * @returns 新建的数据集
 */
export const createDataset = (input: DatasetCreateInput): Promise<Dataset> =>
  sendJson('post', 'v1/datasets', input, envelope(datasetSchema))

/**
 * 编辑数据集（含状态启停：state 传 enabled / disabled；type 不可编辑）
 * @param id - 数据集 ID
 * @param input - 要修改的字段
 * @returns 修改后的数据集
 */
export const updateDataset = (id: number, input: DatasetUpdateInput): Promise<Dataset> =>
  sendJson('put', `v1/datasets/${id}`, input, envelope(datasetSchema))
