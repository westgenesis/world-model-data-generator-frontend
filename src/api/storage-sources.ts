import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import {
  EnabledState,
  StorageAuthType,
  StorageConnectivity,
  StorageSourceType,
  StorageTestStage,
} from '@/constants/enums'
import { getJson, sendJson } from '@/lib/http'
import type { PageParams } from './common'
import { envelope, pagedSchema } from './common'

/** 后端时间字段：仅用于展示格式化，不做严格时区格式校验 */
const dateTime = z.string()

/* --------------------------------- 数据模型 --------------------------------- */

/** 平台存储源简要模型（供对象存储接入下拉消费，保持轻量兼容） */
export const storageSourceSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  default_bucket: z
    .string()
    .nullable()
    .optional()
    .transform((value) => value ?? null),
  is_default: z.boolean().optional().default(false),
  state: z.string(),
  connectivity_status: z.string(),
})

/** 平台存储源（下拉简要模型） */
export type StorageSource = z.infer<typeof storageSourceSchema>

/** 平台存储源完整模型（对应后端 StorageSourceRead） */
export const storageSourceRecordSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  type: z.enum(StorageSourceType.values),
  endpoint_url: z.string(),
  region: z
    .string()
    .nullable()
    .transform((value) => value ?? ''),
  auth_type: z.enum(StorageAuthType.values),
  access_key_id: z.string().nullable(),
  default_bucket: z.string(),
  description: z.string().nullable(),
  is_default: z.boolean(),
  state: z.enum(EnabledState.values),
  connectivity_status: z.enum(StorageConnectivity.values),
  last_test_at: dateTime.nullable(),
  last_test_stage: z.enum(StorageTestStage.values).nullable(),
  last_test_message: z.string().nullable(),
  has_secret_key: z.boolean(),
  created_by: z.number().int().nullable(),
  updated_by: z.number().int().nullable(),
  created_at: dateTime,
  updated_at: dateTime,
})

/** 平台存储源完整记录 */
export type StorageSourceRecord = z.infer<typeof storageSourceRecordSchema>

/** 未保存配置连通测试结果（对应后端 StorageConnectivityResult） */
export const storageConnectivityResultSchema = z.object({
  healthy: z.boolean(),
  stage: z.enum(StorageTestStage.values).nullable(),
  message: z.string().nullable(),
})

/** 未保存配置连通测试结果 */
export type StorageConnectivityResult = z.infer<typeof storageConnectivityResultSchema>

/* --------------------------------- 表单 / 请求 --------------------------------- */

/** S3 兼容接入地址格式校验：必须以 http:// 或 https:// 开头 */
const endpointUrlSchema = z
  .string('请输入接入地址')
  .trim()
  .min(1, '请输入接入地址')
  .max(512, '接入地址不超过 512 个字符')
  .refine((value) => /^https?:\/\/\S+$/i.test(value), '接入地址需以 http:// 或 https:// 开头')

/** 存储源表单字段校验 schema，供 AntD Form 的 zodRule 复用 */
export const storageSourceFormSchema = z.object({
  name: z
    .string('请输入存储源名称')
    .trim()
    .min(1, '请输入存储源名称')
    .max(64, '存储源名称不超过 64 个字符'),
  type: z.enum(StorageSourceType.values, '请选择存储源类型'),
  endpoint_url: endpointUrlSchema,
  region: z.string().trim().max(64, '存储区域不超过 64 个字符').optional(),
  default_bucket: z
    .string('请输入默认存储桶')
    .trim()
    .min(1, '请输入默认存储桶')
    .max(255, '默认存储桶不超过 255 个字符'),
  auth_type: z.enum(StorageAuthType.values, '请选择鉴权方式'),
  access_key_id: z.string().max(256, 'Access Key ID 不超过 256 个字符').optional(),
  secret_access_key: z.string().max(512, 'Secret Access Key 不超过 512 个字符').optional(),
  description: z.string().max(512, '用途说明不超过 512 个字符').optional(),
  is_default: z.boolean(),
})

/** 存储源表单值 */
export type StorageSourceFormValues = z.infer<typeof storageSourceFormSchema>

/** 新增存储源请求体（对应后端 StorageSourceCreate） */
export interface StorageSourceCreateInput {
  name: string
  type: StorageSourceType
  endpoint_url: string
  region?: string
  auth_type: StorageAuthType
  access_key_id: string | null
  secret_access_key: string | null
  default_bucket: string
  description: string | null
  is_default: boolean
}

/** 编辑存储源请求体（对应后端 StorageSourceUpdate，不含 type） */
export interface StorageSourceUpdateInput {
  name: string
  endpoint_url: string
  region?: string
  auth_type: StorageAuthType
  access_key_id: string | null
  secret_access_key: string | null
  default_bucket: string
  description: string | null
  is_default: boolean
}

/** 未保存配置测试请求体（对应后端 StorageSourceTestDraft） */
export interface StorageSourceTestDraftInput {
  endpoint_url: string
  region?: string
  auth_type: StorageAuthType
  access_key_id: string | null
  secret_access_key: string | null
  default_bucket: string
  source_id: number | null
}

/**
 * 规范化可选文本：去除首尾空白，空字符串转为 null
 * @param value - 原始文本
 * @returns 清理后的字符串或 null
 */
const toNullableTrimmed = (value?: string | null): string | null => {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

/**
 * 表单值 → 新增存储源请求体
 * @param values - 表单值
 * @returns 符合后端 StorageSourceCreate 的请求体
 */
export const toStorageSourceCreateInput = (
  values: StorageSourceFormValues,
): StorageSourceCreateInput => {
  const isAkSk = values.auth_type === 'ak_sk'
  const region = values.region?.trim()
  return {
    name: values.name.trim(),
    type: values.type,
    endpoint_url: values.endpoint_url.trim(),
    ...(region ? { region } : {}),
    auth_type: values.auth_type,
    access_key_id: isAkSk ? toNullableTrimmed(values.access_key_id) : null,
    secret_access_key: isAkSk ? toNullableTrimmed(values.secret_access_key) : null,
    default_bucket: values.default_bucket.trim(),
    description: toNullableTrimmed(values.description),
    is_default: Boolean(values.is_default),
  }
}

/**
 * 表单值 → 编辑存储源请求体（secret_access_key 留空传 null 表示沿用原密钥）
 * @param values - 表单值
 * @returns 符合后端 StorageSourceUpdate 的请求体
 */
export const toStorageSourceUpdateInput = (
  values: StorageSourceFormValues,
): StorageSourceUpdateInput => {
  const isAkSk = values.auth_type === 'ak_sk'
  const region = values.region?.trim()
  return {
    name: values.name.trim(),
    endpoint_url: values.endpoint_url.trim(),
    ...(region ? { region } : {}),
    auth_type: values.auth_type,
    access_key_id: isAkSk ? toNullableTrimmed(values.access_key_id) : null,
    secret_access_key: isAkSk ? toNullableTrimmed(values.secret_access_key) : null,
    default_bucket: values.default_bucket.trim(),
    description: toNullableTrimmed(values.description),
    is_default: Boolean(values.is_default),
  }
}

/**
 * 表单值 → 未保存配置连通测试请求体
 * @param values - 当前表单值
 * @param sourceId - 编辑场景下的原存储源 ID，用于沿用已保存密钥
 * @returns 符合后端 StorageSourceTestDraft 的请求体
 */
export const toStorageSourceTestDraftInput = (
  values: Pick<
    StorageSourceFormValues,
    | 'endpoint_url'
    | 'region'
    | 'auth_type'
    | 'access_key_id'
    | 'secret_access_key'
    | 'default_bucket'
  >,
  sourceId?: number | null,
): StorageSourceTestDraftInput => {
  const isAkSk = values.auth_type === 'ak_sk'
  const region = values.region?.trim()
  return {
    endpoint_url: values.endpoint_url.trim(),
    ...(region ? { region } : {}),
    auth_type: values.auth_type,
    access_key_id: isAkSk ? toNullableTrimmed(values.access_key_id) : null,
    secret_access_key: isAkSk ? toNullableTrimmed(values.secret_access_key) : null,
    default_bucket: values.default_bucket.trim(),
    source_id: sourceId ?? null,
  }
}

/* ---------------------------------- 查询 ---------------------------------- */

/** 存储源查询根 key */
export const STORAGE_SOURCES_QUERY_KEY = ['storage-sources'] as const

/** 单页拉取上限（与后端 /storage-sources size 上限一致） */
const STORAGE_SOURCE_PAGE_SIZE = 100

/** 存储源列表查询参数 */
export interface StorageSourceListParams extends PageParams {
  /** 按名称模糊搜索 */
  keyword?: string
  /** 存储源类型 */
  type?: StorageSourceType
  /** 启用状态 */
  state?: EnabledState
  /** 连通状态 */
  connectivity?: StorageConnectivity
}

/**
 * 存储源分页列表查询配置
 * @param params - 分页与筛选参数
 */
export const storageSourceListQueryOptions = (params: StorageSourceListParams) =>
  queryOptions({
    queryKey: [...STORAGE_SOURCES_QUERY_KEY, 'list', params],
    queryFn: () =>
      getJson('v1/storage-sources', envelope(pagedSchema(storageSourceRecordSchema)), {
        page: params.page,
        size: params.pageSize,
        keyword: params.keyword?.trim() || undefined,
        type: params.type,
        state: params.state,
        connectivity: params.connectivity,
      }),
    placeholderData: keepPreviousData,
  })

/**
 * 存储源详情查询配置
 * @param id - 存储源 ID
 */
export const storageSourceDetailQueryOptions = (id: number) =>
  queryOptions({
    queryKey: [...STORAGE_SOURCES_QUERY_KEY, 'detail', id],
    queryFn: () => getJson(`v1/storage-sources/${id}`, envelope(storageSourceRecordSchema)),
  })

/**
 * 拉取全部启用且连通性正常的平台存储源；当 total > 100 时自动翻页拉全
 * @returns 可用于对象存储接入的存储源列表
 */
export const fetchHealthyStorageSources = async (): Promise<StorageSource[]> => {
  const firstPage = await getJson(
    'v1/storage-sources',
    envelope(pagedSchema(storageSourceSchema)),
    {
      page: 1,
      size: STORAGE_SOURCE_PAGE_SIZE,
      state: 'enabled',
      connectivity: 'healthy',
    },
  )

  const items = [...firstPage.items]
  const totalPages = Math.ceil(firstPage.total / STORAGE_SOURCE_PAGE_SIZE)

  for (let page = 2; page <= totalPages; page += 1) {
    const nextPage = await getJson(
      'v1/storage-sources',
      envelope(pagedSchema(storageSourceSchema)),
      {
        page,
        size: STORAGE_SOURCE_PAGE_SIZE,
        state: 'enabled',
        connectivity: 'healthy',
      },
    )
    items.push(...nextPage.items)
  }

  return items.filter(
    (source) => source.state === 'enabled' && source.connectivity_status === 'healthy',
  )
}

/** 启用且健康的存储源列表查询配置 */
export const healthyStorageSourcesQueryOptions = queryOptions({
  queryKey: [...STORAGE_SOURCES_QUERY_KEY, 'healthy'],
  queryFn: fetchHealthyStorageSources,
  staleTime: 30_000,
})

/* --------------------------------- 写操作 --------------------------------- */

/**
 * 新增平台存储源
 * @param input - 存储源配置
 * @returns 新建的存储源记录
 */
export const createStorageSource = (
  input: StorageSourceCreateInput,
): Promise<StorageSourceRecord> =>
  sendJson('post', 'v1/storage-sources', input, envelope(storageSourceRecordSchema))

/**
 * 编辑平台存储源
 * @param id - 存储源 ID
 * @param input - 整体替换的可编辑配置
 * @returns 更新后的存储源记录
 */
export const updateStorageSource = (
  id: number,
  input: StorageSourceUpdateInput,
): Promise<StorageSourceRecord> =>
  sendJson('put', `v1/storage-sources/${id}`, input, envelope(storageSourceRecordSchema))

/**
 * 启用或停用平台存储源
 * @param id - 存储源 ID
 * @param state - 目标状态（enabled / disabled）
 * @returns 更新后的存储源记录
 */
export const updateStorageSourceState = (
  id: number,
  state: EnabledState,
): Promise<StorageSourceRecord> =>
  sendJson(
    'patch',
    `v1/storage-sources/${id}/state`,
    { state },
    envelope(storageSourceRecordSchema),
  )

/**
 * 测试已保存存储源并记录连通状态
 * @param id - 存储源 ID
 * @returns 包含最新连通性状态的存储源记录
 */
export const testStorageSource = (id: number): Promise<StorageSourceRecord> =>
  sendJson('post', `v1/storage-sources/${id}/test`, undefined, envelope(storageSourceRecordSchema))

/**
 * 测试未保存的存储源配置（不落库）
 * @param input - 待测试的配置（编辑态传 source_id 可沿用原密钥）
 * @returns 连通性测试结果
 */
export const testStorageSourceDraft = (
  input: StorageSourceTestDraftInput,
): Promise<StorageConnectivityResult> =>
  sendJson('post', 'v1/storage-sources/test', input, envelope(storageConnectivityResultSchema))

/**
 * 删除已停用且未被引用的非默认平台存储源（接口：DELETE /v1/storage-sources/{source_id}）
 * @param id - 存储源 ID
 */
export const deleteStorageSource = (id: number): Promise<void> =>
  sendJson('delete', `v1/storage-sources/${id}`)
