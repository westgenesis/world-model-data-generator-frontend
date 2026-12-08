import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { EnabledState, TagSetType, TagSource } from '@/constants/enums'
import { getJson, sendJson } from '@/lib/http'
import type { PageParams } from './common'
import { envelope, pagedSchema } from './common'

/** 后端时间字段：不同接口时区格式不一致，仅用于展示格式化，不做严格校验 */
const dateTime = z.string()

/* --------------------------------- 数据模型 --------------------------------- */

/** 场景标签 schema（对应后端 TagSetRead，平台级公用，不关联数据集） */
export const tagSetSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  type: z.enum(TagSetType.values),
  /** 取值约束：枚举型为预设值数组，数值型为范围描述字符串 */
  value_constraint: z.union([z.array(z.string()), z.string()]),
  /** 打标来源说明 */
  tag_source: z.string().nullable(),
  state: z.enum(EnabledState.values),
  /** 命中该场景标签的片段数 */
  hit_count: z.number().int().nullable().optional(),
  created_by: z.number().int().nullable(),
  created_at: dateTime,
  updated_at: dateTime,
})

/** 场景标签 */
export type TagSet = z.infer<typeof tagSetSchema>

/** 场景标签关联数据行（对应后端 TagSeedRead） */
export const tagSeedSchema = z.object({
  seed_id: z.number().int(),
  value: z.string(),
  source: z.enum(TagSource.values),
  /** 打标来源说明 */
  source_label: z.string(),
  created_at: dateTime,
})

/** 场景标签关联数据行 */
export type TagSeed = z.infer<typeof tagSeedSchema>

/* --------------------------------- 表单 / 请求 --------------------------------- */

/** 枚举型预设取值校验 */
export const enumConstraintSchema = z
  .array(z.string().trim().min(1))
  .min(1, '请至少添加一个预设取值')

/** 数值型取值约束校验 */
export const numericConstraintSchema = z.string('请输入取值约束').trim().min(1, '请输入取值约束')

/** 新增场景标签请求 schema，同时用于表单校验 */
export const tagSetCreateSchema = z.object({
  name: z
    .string('请输入场景标签名称')
    .trim()
    .min(1, '请输入场景标签名称')
    .max(64, '场景标签名称不超过 64 个字符'),
  type: z.enum(TagSetType.values, '请选择标签类型'),
  /** 取值约束：枚举型为预设值数组，数值型为范围描述字符串 */
  value_constraint: z.union([enumConstraintSchema, numericConstraintSchema]),
  /** 打标来源说明，可空 */
  tag_source: z.string().max(255, '打标来源说明不超过 255 个字符'),
})

/** 新增场景标签表单值 */
export type TagSetCreateValues = z.infer<typeof tagSetCreateSchema>

/** 新增场景标签请求体 */
export interface TagSetCreateInput {
  name: string
  type: TagSetType
  value_constraint: string[] | string
  tag_source: string | null
}

/**
 * 按类型规范化取值约束：枚举型转数组、数值型转字符串
 * @param type - 场景标签类型
 * @param value - 表单中的原始取值约束
 * @returns 规范化后的取值约束
 */
export const normalizeConstraint = (
  type: TagSetType,
  value: string[] | string | undefined,
): string[] | string => {
  if (type === 'enum_type') {
    if (Array.isArray(value)) return value.map((item) => item.trim()).filter(Boolean)
    return (value ?? '')
      .split(/[,，\n]/)
      .map((item) => item.trim())
      .filter(Boolean)
  }
  return (Array.isArray(value) ? value.join('、') : (value ?? '')).trim()
}

/** 表单值 → 请求体：打标来源留空转 null */
export const toTagSetCreateInput = (values: TagSetCreateValues): TagSetCreateInput => ({
  name: values.name.trim(),
  type: values.type,
  value_constraint: normalizeConstraint(values.type, values.value_constraint),
  tag_source: values.tag_source.trim() || null,
})

/** 编辑场景标签请求体 */
export interface TagSetUpdateInput {
  name?: string
  type?: TagSetType
  value_constraint?: string[] | string
  tag_source?: string | null
}

/* --------------------------------- 查询 --------------------------------- */

/** 场景标签模块 queryKey */
export const TAG_SETS_QUERY_KEY = ['cls', 'tag-sets'] as const

/** 场景标签关联数据 queryKey */
export const TAG_SEEDS_QUERY_KEY = ['cls', 'tag-seeds'] as const

/** 场景标签列表查询参数（不含分页） */
export interface TagSetListParams {
  /** 按状态筛选 */
  state?: EnabledState
}

/**
 * 场景标签分页列表查询配置（平台级公用）
 * @param params - 分页与筛选参数
 */
export const tagSetListQueryOptions = (params: TagSetListParams & PageParams) =>
  queryOptions({
    queryKey: [...TAG_SETS_QUERY_KEY, 'list', params],
    queryFn: () =>
      getJson('v1/cls/tag-sets', envelope(pagedSchema(tagSetSchema)), {
        state: params.state,
        page: params.page,
        size: params.pageSize,
      }),
    placeholderData: keepPreviousData,
  })

/**
 * 场景标签关联数据分页列表查询配置
 * @param tagSetId - 场景标签 ID
 * @param params - 分页参数
 */
export const tagSeedListQueryOptions = (tagSetId: number, params: PageParams) =>
  queryOptions({
    queryKey: [...TAG_SEEDS_QUERY_KEY, 'list', tagSetId, params],
    queryFn: () =>
      getJson(`v1/cls/tag-sets/${tagSetId}/seeds`, envelope(pagedSchema(tagSeedSchema)), {
        page: params.page,
        size: params.pageSize,
      }),
    placeholderData: keepPreviousData,
  })

/* --------------------------------- 写操作 --------------------------------- */

/**
 * 新增场景标签（平台级公用）
 * @param input - 场景标签信息
 * @returns 新建的场景标签
 */
export const createTagSet = (input: TagSetCreateInput): Promise<TagSet> =>
  sendJson('post', 'v1/cls/tag-sets', input, envelope(tagSetSchema))

/**
 * 编辑场景标签
 * @param id - 场景标签 ID
 * @param input - 要修改的字段
 * @returns 修改后的场景标签
 */
export const updateTagSet = (id: number, input: TagSetUpdateInput): Promise<TagSet> =>
  sendJson('put', `v1/cls/tag-sets/${id}`, input, envelope(tagSetSchema))

/**
 * 删除场景标签（被片段引用时只能停用不能删）
 * @param id - 场景标签 ID
 */
export const deleteTagSet = (id: number): Promise<void> =>
  sendJson('delete', `v1/cls/tag-sets/${id}`)

/**
 * 启用 / 停用场景标签（停用后自动规则不再命中，存量标签保留）
 * @param id - 场景标签 ID
 * @param state - enabled 启用 / disabled 停用
 * @returns 修改后的场景标签
 */
export const setTagSetState = (id: number, state: EnabledState): Promise<TagSet> =>
  sendJson('put', `v1/cls/tag-sets/${id}/state`, { state }, envelope(tagSetSchema))
