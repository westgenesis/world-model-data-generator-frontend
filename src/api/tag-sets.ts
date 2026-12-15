import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { EnabledState, TagScope, TagWay } from '@/constants/enums'
import { getJson, sendJson } from '@/lib/http'
import type { PageParams } from './common'
import { envelope, pagedSchema } from './common'

/** 后端时间字段：不同接口时区格式不一致，仅用于展示格式化，不做严格校验 */
const dateTime = z.string()

/* --------------------------------- 数据模型 --------------------------------- */

/** 标签集 schema（对应后端 TagSetRead，平台级公用，不关联数据集） */
export const tagSetSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  /** 用途说明 */
  description: z.string().nullable().default(null),
  /** 打标方式 */
  tag_way: z.enum(TagWay.values),
  /** 适用范围 */
  scope: z.enum(TagScope.values),
  /** 打标来源说明 */
  tag_source: z.string().nullable().default(null),
  state: z.enum(EnabledState.values),
  /** 命中片段数 */
  hit_count: z.number().int().default(0),
  /** 集内标签数 */
  label_count: z.number().int().default(0),
  created_by: z.number().int().nullable(),
  created_at: dateTime,
  updated_at: dateTime,
})

/** 标签集 */
export type TagSet = z.infer<typeof tagSetSchema>

/** 标签集内标签 schema（对应后端 LabelRead） */
export const tagLabelSchema = z.object({
  id: z.number().int(),
  tag_set_id: z.number().int(),
  name: z.string(),
  description: z.string().nullable(),
  state: z.enum(EnabledState.values),
  /** 命中片段数 */
  hit_count: z.number().int().default(0),
  created_by: z.number().int().nullable(),
  created_at: dateTime,
  updated_at: dateTime,
})

/** 标签 */
export type TagLabel = z.infer<typeof tagLabelSchema>

/** 删除标签返回结果 schema（对应后端 LabelDeleteResult） */
export const labelDeleteResultSchema = z.object({
  label_id: z.number().int(),
  /** 连带移除的片段打标行数 */
  removed: z.number().int(),
})

/** 删除标签返回结果 */
export type LabelDeleteResult = z.infer<typeof labelDeleteResultSchema>

/** 批量打标签返回结果 schema（对应后端 TagBatchResult） */
export const tagBatchResultSchema = z.object({
  tag_set_id: z.number().int(),
  /** 实际写入/变更的片段数（同值重打不计数） */
  clipped: z.number().int(),
  /** 写入/变更的标签行数 */
  updated: z.number().int(),
})

/** 批量打标签返回结果 */
export type TagBatchResult = z.infer<typeof tagBatchResultSchema>

/** 批量打标签表单 schema */
export const tagBatchFormSchema = z.object({
  tag_set_id: z.number('请选择标签集').int().min(1, '请选择标签集'),
  label_id: z.number('请选择标签').int().min(1, '请选择标签'),
})

/** 批量打标签表单值 */
export type TagBatchFormValues = z.infer<typeof tagBatchFormSchema>

/** 批量打标签请求体（对应后端 TagBatchCreate） */
export interface TagBatchCreateInput {
  tag_set_id: number
  seed_ids: number[]
  label_id: number
}

/* --------------------------------- 表单 / 请求 --------------------------------- */

/** 新建 / 编辑标签集表单 schema */
export const tagSetFormSchema = z.object({
  name: z
    .string('请输入标签集名称')
    .trim()
    .min(1, '请输入标签集名称')
    .max(64, '标签集名称不超过 64 个字符'),
  description: z.string().max(255, '用途说明不超过 255 个字符'),
  tag_way: z.enum(TagWay.values, '请选择打标方式'),
  scope: z.enum(TagScope.values, '请选择适用范围'),
})

/** 标签集表单值 */
export type TagSetFormValues = z.infer<typeof tagSetFormSchema>

/** 新增标签集请求体（对应后端 TagSetCreate） */
export interface TagSetCreateInput {
  name: string
  description: string | null
  tag_way: TagWay
  scope: TagScope
}

/** 编辑标签集请求体（对应后端 TagSetUpdate；null=不改，description 空串=清空） */
export interface TagSetUpdateInput {
  name?: string | null
  description?: string | null
  tag_way?: TagWay | null
  scope?: TagScope | null
}

/**
 * 标签集表单值 → 新增请求体
 * @param values - 表单值
 * @returns 新增标签集请求体
 */
export const toTagSetCreateInput = (values: TagSetFormValues): TagSetCreateInput => ({
  name: values.name.trim(),
  description: values.description.trim() || null,
  tag_way: values.tag_way,
  scope: values.scope,
})

/**
 * 标签集表单值 → 编辑请求体（description 传空串表示清空）
 * @param values - 表单值
 * @returns 编辑标签集请求体
 */
export const toTagSetUpdateInput = (values: TagSetFormValues): TagSetUpdateInput => ({
  name: values.name.trim(),
  description: values.description.trim(),
  tag_way: values.tag_way,
  scope: values.scope,
})

/** 新增 / 编辑标签表单 schema */
export const tagLabelFormSchema = z.object({
  name: z
    .string('请输入标签名称')
    .trim()
    .min(1, '请输入标签名称')
    .max(64, '标签名称不超过 64 个字符'),
  description: z.string().max(255, '说明不超过 255 个字符'),
})

/** 标签表单值 */
export type TagLabelFormValues = z.infer<typeof tagLabelFormSchema>

/** 新增标签请求体（对应后端 LabelCreate） */
export interface TagLabelCreateInput {
  name: string
  description: string | null
}

/** 编辑标签请求体（对应后端 LabelUpdate；null=不改，description 空串=清空） */
export interface TagLabelUpdateInput {
  name?: string | null
  description?: string | null
}

/**
 * 标签表单值 → 新增请求体
 * @param values - 表单值
 * @returns 新增标签请求体
 */
export const toTagLabelCreateInput = (values: TagLabelFormValues): TagLabelCreateInput => ({
  name: values.name.trim(),
  description: values.description.trim() || null,
})

/**
 * 标签表单值 → 编辑请求体（description 传空串表示清空）
 * @param values - 表单值
 * @returns 编辑标签请求体
 */
export const toTagLabelUpdateInput = (values: TagLabelFormValues): TagLabelUpdateInput => ({
  name: values.name.trim(),
  description: values.description.trim(),
})

/* --------------------------------- 查询 --------------------------------- */

/** 标签集模块根 queryKey（失效时同步刷新列表、详情与标签清单） */
export const TAG_SETS_QUERY_KEY = ['cls', 'tag-sets'] as const

/** 标签集列表查询参数（不含分页） */
export interface TagSetListParams {
  /** 按状态筛选 */
  state?: EnabledState
}

/**
 * 标签集分页列表查询配置（平台级公用）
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
 * 标签集详情查询配置
 * @param tagSetId - 标签集 ID
 */
export const tagSetDetailQueryOptions = (tagSetId: number) =>
  queryOptions({
    queryKey: [...TAG_SETS_QUERY_KEY, 'detail', tagSetId],
    queryFn: () => getJson(`v1/cls/tag-sets/${tagSetId}`, envelope(tagSetSchema)),
  })

/**
 * 标签集内标签清单查询配置
 * @param tagSetId - 标签集 ID
 */
export const tagLabelListQueryOptions = (tagSetId: number) =>
  queryOptions({
    queryKey: [...TAG_SETS_QUERY_KEY, 'labels', tagSetId],
    queryFn: () => getJson(`v1/cls/tag-sets/${tagSetId}/tags`, envelope(z.array(tagLabelSchema))),
  })

/* --------------------------------- 写操作 --------------------------------- */

/**
 * 新增标签集（平台级公用）
 * @param input - 标签集信息
 * @returns 新建的标签集
 */
export const createTagSet = (input: TagSetCreateInput): Promise<TagSet> =>
  sendJson('post', 'v1/cls/tag-sets', input, envelope(tagSetSchema))

/**
 * 编辑标签集
 * @param id - 标签集 ID
 * @param input - 要修改的字段
 * @returns 修改后的标签集
 */
export const updateTagSet = (id: number, input: TagSetUpdateInput): Promise<TagSet> =>
  sendJson('put', `v1/cls/tag-sets/${id}`, input, envelope(tagSetSchema))

/**
 * 删除标签集（被片段引用时只能停用不能删）
 * @param id - 标签集 ID
 */
export const deleteTagSet = (id: number): Promise<void> =>
  sendJson('delete', `v1/cls/tag-sets/${id}`)

/**
 * 启用 / 停用标签集（停用后自动规则不再命中，存量标签保留）
 * @param id - 标签集 ID
 * @param state - enabled 启用 / disabled 停用
 * @returns 修改后的标签集
 */
export const setTagSetState = (id: number, state: EnabledState): Promise<TagSet> =>
  sendJson('put', `v1/cls/tag-sets/${id}/state`, { state }, envelope(tagSetSchema))

/**
 * 在标签集下新增标签（集内重名返回 409）
 * @param tagSetId - 标签集 ID
 * @param input - 标签信息
 * @returns 新建的标签
 */
export const createTagLabel = (tagSetId: number, input: TagLabelCreateInput): Promise<TagLabel> =>
  sendJson('post', `v1/cls/tag-sets/${tagSetId}/tags`, input, envelope(tagLabelSchema))

/**
 * 编辑标签（改名将同步更新存量打标行，集内重名返回 409）
 * @param tagSetId - 标签集 ID
 * @param labelId - 标签 ID
 * @param input - 要修改的字段
 * @returns 修改后的标签
 */
export const updateTagLabel = (
  tagSetId: number,
  labelId: number,
  input: TagLabelUpdateInput,
): Promise<TagLabel> =>
  sendJson('put', `v1/cls/tag-sets/${tagSetId}/tags/${labelId}`, input, envelope(tagLabelSchema))

/**
 * 删除标签（连带从片段上移除该标签，片段本身与数据集归属不变）
 * @param tagSetId - 标签集 ID
 * @param labelId - 标签 ID
 * @returns 删除结果（含连带移除的片段打标行数）
 */
export const deleteTagLabel = (tagSetId: number, labelId: number): Promise<LabelDeleteResult> =>
  sendJson(
    'delete',
    `v1/cls/tag-sets/${tagSetId}/tags/${labelId}`,
    undefined,
    envelope(labelDeleteResultSchema),
  )

/**
 * 为指定种子片段批量打标签（同步 upsert，source=manual）
 * @param input - 标签集 ID、目标标签 ID 与种子 ID 列表
 * @returns 实际写入/变更的片段数与标签行数
 */
export const batchTagSeeds = (input: TagBatchCreateInput): Promise<TagBatchResult> =>
  sendJson('post', 'v1/cls/tags/batch', input, envelope(tagBatchResultSchema))
