import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { IngestAllowedFormat, IngestNameCharset } from '@/constants/enums'
import { getJson, sendJson } from '@/lib/http'
import { envelope } from './common'

/* --------------------------------- 数据模型 --------------------------------- */

/** 7 个核心接入规则字段（供规则详情、平台默认值与任务规则快照复用） */
export const ingestRuleFieldsSchema = z.object({
  package_max_bytes: z.number().int().positive(),
  file_max_bytes: z.number().int().positive(),
  allowed_formats: z.array(z.enum(IngestAllowedFormat.values)),
  name_charset: z.enum(IngestNameCharset.values),
  name_max_length: z.number().int().min(1).max(255),
  verify_integrity: z.boolean(),
  verify_dir_structure: z.boolean(),
})

/** 核心接入规则字段 */
export type IngestRuleFields = z.infer<typeof ingestRuleFieldsSchema>

/** 项目当前生效的接入规则 */
export const ingestRuleSchema = ingestRuleFieldsSchema.extend({
  project_id: z.number().int(),
  rule_version: z.number().int().positive(),
  updated_by: z.number().int().nullable(),
  updated_at: z.string().nullable(),
})

/** 项目接入规则 */
export type IngestRule = z.infer<typeof ingestRuleSchema>

/** 读取项目接入规则响应（当前规则 + 平台默认值；未配置时 rule 为 null） */
export const ingestRuleResponseSchema = z.object({
  rule: ingestRuleSchema.nullable(),
  defaults: ingestRuleFieldsSchema,
})

/** 项目接入规则响应 */
export type IngestRuleResponse = z.infer<typeof ingestRuleResponseSchema>

/* --------------------------------- 表单 / 请求 --------------------------------- */

/** 更新项目接入规则请求体校验 schema（全量 7 字段 + 乐观锁 rule_version） */
export const ingestRuleUpdateSchema = z
  .object({
    package_max_bytes: z
      .number('请输入单个数据包大小上限')
      .int('单个数据包大小上限必须为整数字节')
      .positive('单个数据包大小上限必须大于 0'),
    file_max_bytes: z
      .number('请输入单个文件大小上限')
      .int('单个文件大小上限必须为整数字节')
      .positive('单个文件大小上限必须大于 0'),
    allowed_formats: z
      .array(z.enum(IngestAllowedFormat.values))
      .min(1, '请至少选择一种允许的文件格式'),
    name_charset: z.enum(IngestNameCharset.values, '请选择允许的文件名字符集'),
    name_max_length: z
      .number('请输入名称长度上限')
      .int('名称长度上限必须为整数')
      .min(1, '名称长度上限不能小于 1')
      .max(255, '名称长度上限不能超过 255'),
    verify_integrity: z.boolean(),
    verify_dir_structure: z.boolean(),
    rule_version: z.number().int().positive(),
  })
  .refine((data) => data.file_max_bytes <= data.package_max_bytes, {
    message: '单个文件大小上限不能大于单个数据包大小上限',
    path: ['file_max_bytes'],
  })

/** 更新项目接入规则请求体 */
export type IngestRuleUpdateInput = z.infer<typeof ingestRuleUpdateSchema>

/* ---------------------------------- 查询 ---------------------------------- */

/** 接入规则模块 queryKey */
export const INGEST_RULES_QUERY_KEY = ['ingest-rules'] as const

/**
 * 项目接入规则查询配置（接口：GET /v1/projects/{project_id}/ingest-rule）
 * @param projectId - 项目 ID
 * @param enabled - 是否启用查询
 */
export const ingestRuleQueryOptions = (projectId: number | undefined, enabled = true) =>
  queryOptions({
    queryKey: [...INGEST_RULES_QUERY_KEY, projectId],
    queryFn: () =>
      getJson(`v1/projects/${projectId}/ingest-rule`, envelope(ingestRuleResponseSchema)),
    enabled: enabled && projectId !== undefined && projectId > 0,
  })

/* --------------------------------- 写操作 --------------------------------- */

/**
 * 全量更新项目接入规则（接口：PUT /v1/projects/{project_id}/ingest-rule）
 * @param projectId - 项目 ID
 * @param input - 7 项规则值与乐观锁版本号
 * @returns 更新后的规则（含新版本号）
 */
export const updateIngestRule = (
  projectId: number,
  input: IngestRuleUpdateInput,
): Promise<IngestRule> =>
  sendJson('put', `v1/projects/${projectId}/ingest-rule`, input, envelope(ingestRuleSchema))
