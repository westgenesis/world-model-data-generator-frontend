import { z } from 'zod'
import {
  IngestAlertEventStatus,
  IngestFileStatus,
  IngestRecognitionStatus,
  IngestResourceType,
  IngestSourceType,
  IngestTaskStatus,
  IngestVerifyStatus,
} from '@/constants/enums'
import { pagedSchema } from './common'
import { ingestRuleFieldsSchema } from './ingest-rules'

const dateTime = z.string()

/* --------------------------------- 数据模型 --------------------------------- */

/** 传输统计（各字段及整体均可为 null） */
export const ingestTransferStatsSchema = z.object({
  current_speed_bytes_per_second: z.number().nonnegative().nullable(),
  average_speed_bytes_per_second: z.number().nonnegative().nullable(),
  peak_speed_bytes_per_second: z.number().nonnegative().nullable(),
  remaining_seconds: z.number().nonnegative().nullable(),
})

/** 传输统计 */
export type IngestTransferStats = z.infer<typeof ingestTransferStatsSchema>

/** 本地上传创建任务返回的分片上传会话 */
export const ingestUploadSessionSchema = z.object({
  file_id: z.number().int(),
  upload_id: z.string(),
  part_size_bytes: z.number().int().positive(),
  part_count: z.number().int().positive(),
  first_part_url: z.string(),
  url_expires_in_seconds: z.number().int().positive(),
  url_expires_at: dateTime,
})

/** 分片上传会话 */
export type IngestUploadSession = z.infer<typeof ingestUploadSessionSchema>

/** 接入任务公共基础字段（列表、详情与创建响应共有） */
const ingestTaskBaseSchema = z.object({
  id: z.number().int(),
  task_no: z.string(),
  name: z.string(),
  project_id: z.number().int(),
  project_name: z.string(),
  source_type: z.enum(IngestSourceType.values),
  status: z.enum(IngestTaskStatus.values),
  progress_percent: z.number().int().min(0).max(100),
  can_retry: z.boolean(),
  created_by: z.number().int().nullable(),
  created_by_name: z.string().nullable(),
  started_at: dateTime.nullable(),
  finished_at: dateTime.nullable(),
  created_at: dateTime,
  duration_seconds: z.number().nonnegative().nullable(),
})

/** 接入任务列表摘要项（接口：GET /v1/ingest-tasks） */
export const ingestTaskSummarySchema = ingestTaskBaseSchema.extend({
  check_status: z.enum(IngestVerifyStatus.values),
  file_count: z.number().int().nonnegative(),
  declared_size_bytes: z.number().nonnegative(),
  transferred_size_bytes: z.number().nonnegative(),
  stored_size_bytes: z.number().nonnegative(),
})

/** 接入任务列表摘要 */
export type IngestTaskSummary = z.infer<typeof ingestTaskSummarySchema>

/** 接入任务详情（接口：GET /v1/ingest-tasks/{task_id}） */
export const ingestTaskDetailSchema = ingestTaskBaseSchema.extend({
  updated_at: dateTime,
  description: z.string().nullable(),
  source_storage_source_id: z.number().int().nullable(),
  source_storage_source_name: z.string().nullable(),
  source_bucket: z.string().nullable(),
  source_prefix: z.string().nullable(),
  file_filters: z.array(z.string()).nullable(),
  concurrency_channels: z.number().int().nullable(),
  rule_version: z.number().int(),
  rule_snapshot: ingestRuleFieldsSchema,
  sched_job_id: z.union([z.number(), z.string()]).nullable(),
  directory_structure_status: z.enum(IngestVerifyStatus.values),
  integrity_status: z.enum(IngestVerifyStatus.values),
  transfer_stats: ingestTransferStatsSchema.nullable(),
  error_code: z.string().nullable(),
  error_message: z.string().nullable(),
})

/** 接入任务详情 */
export type IngestTaskDetail = z.infer<typeof ingestTaskDetailSchema>

/** 创建接入任务响应（本地上传包含 upload 会话，对象存储为 null） */
export const ingestTaskCreatedSchema = ingestTaskDetailSchema.extend({
  upload: ingestUploadSessionSchema.nullable(),
})

/** 创建接入任务响应 */
export type IngestTaskCreated = z.infer<typeof ingestTaskCreatedSchema>

/** 接入任务文件记录 */
export const ingestFileSchema = z.object({
  id: z.number().int(),
  task_id: z.number().int(),
  parent_file_id: z.number().int().nullable(),
  file_name: z.string(),
  original_path: z.string(),
  normalized_path: z.string().nullable(),
  resource_type: z.enum(IngestResourceType.values),
  format: z.string().nullable(),
  source_object_key: z.string().nullable(),
  source_version_id: z.string().nullable(),
  source_etag: z.string().nullable(),
  final_storage_source_id: z.number().int().nullable(),
  final_bucket: z.string().nullable(),
  final_object_key: z.string().nullable(),
  final_version_id: z.string().nullable(),
  final_etag: z.string().nullable(),
  size_bytes: z.number().nonnegative().nullable(),
  sha256: z.string().nullable(),
  declared_size_bytes: z.number().nonnegative().nullable(),
  declared_sha256: z.string().nullable(),
  transferred_size_bytes: z.number().nonnegative().nullable(),
  upload_id: z.string().nullable(),
  upload_part_size_bytes: z.number().int().positive().nullable(),
  retry_count: z.number().int().nonnegative(),
  error_code: z.string().nullable(),
  error_message: z.string().nullable(),
  status: z.enum(IngestFileStatus.values),
  created_at: dateTime,
  updated_at: dateTime,
})

/** 接入任务文件 */
export type IngestFile = z.infer<typeof ingestFileSchema>

/** 任务文件状态汇总（不随筛选或分页变化） */
export const ingestFileStatusSummarySchema = z.object({
  total: z.number().int().nonnegative(),
  pending: z.number().int().nonnegative(),
  transferring: z.number().int().nonnegative(),
  processing: z.number().int().nonnegative(),
  completed: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
})

/** 任务文件状态汇总 */
export type IngestFileStatusSummary = z.infer<typeof ingestFileStatusSummarySchema>

/** 文件清单分页响应（接口：GET /v1/ingest-tasks/{task_id}/files） */
export const ingestFileListSchema = pagedSchema(ingestFileSchema).extend({
  status_summary: ingestFileStatusSummarySchema,
})

/** 文件清单分页响应 */
export type IngestFileList = z.infer<typeof ingestFileListSchema>

/** 批量获取分片上传地址响应 */
export const ingestUploadUrlsResponseSchema = z.object({
  file_id: z.number().int(),
  upload_id: z.string(),
  part_size_bytes: z.number().int().positive(),
  url_expires_in_seconds: z.number().int().positive(),
  url_expires_at: dateTime,
  items: z.array(
    z.object({
      part_number: z.number().int().positive(),
      upload_url: z.string(),
    }),
  ),
})

/** 分片上传地址响应 */
export type IngestUploadUrlsResponse = z.infer<typeof ingestUploadUrlsResponseSchema>

/** 上报上传进度 / 完成上传响应 */
export const ingestUploadProgressResponseSchema = z.object({
  task_id: z.number().int(),
  file_id: z.number().int(),
  task_status: z.enum(IngestTaskStatus.values),
  file_status: z.enum(IngestFileStatus.values),
  transferred_size_bytes: z.number().nonnegative(),
  declared_size_bytes: z.number().nonnegative(),
  file_progress_percent: z.number().int().min(0).max(100),
  task_progress_percent: z.number().int().min(0).max(100),
  transfer_stats: ingestTransferStatsSchema.nullable(),
})

/** 上传进度 / 完成上传响应 */
export type IngestUploadProgressResponse = z.infer<typeof ingestUploadProgressResponseSchema>

/** 文件临时下载地址响应 */
export const ingestDownloadUrlResponseSchema = z.object({
  file_id: z.number().int(),
  download_url: z.string(),
  expires_in_seconds: z.number().int().positive(),
  expires_at: dateTime,
  format: z.string().nullable(),
})

/** 文件临时下载地址响应 */
export type IngestDownloadUrlResponse = z.infer<typeof ingestDownloadUrlResponseSchema>

/** 对象存储预览命中项 */
export const ingestPreviewItemSchema = z.object({
  object_key: z.string(),
  file_name: z.string(),
  format: z.string().nullable(),
  resource_type: z.enum(IngestResourceType.values),
  size_bytes: z.number().nonnegative(),
  last_modified: dateTime.nullable(),
})

/** 对象存储预览命中项 */
export type IngestPreviewItem = z.infer<typeof ingestPreviewItemSchema>

/** 对象存储预览响应（接口：POST /v1/ingest-tasks/preview-files） */
export const ingestPreviewResponseSchema = z.object({
  storage_source_id: z.number().int(),
  bucket: z.string(),
  path_prefix: z
    .string()
    .nullable()
    .optional()
    .transform((value) => value ?? ''),
  file_filters: z
    .array(z.string())
    .nullable()
    .optional()
    .transform((value) => value ?? []),
  items: z.array(ingestPreviewItemSchema),
  hit_count: z.number().int().nonnegative(),
  total_size_bytes: z.number().nonnegative(),
  returned_count: z.number().int().nonnegative(),
  max_items: z.number().int().positive(),
  truncated: z.boolean(),
})

/** 对象存储预览响应 */
export type IngestPreviewResponse = z.infer<typeof ingestPreviewResponseSchema>

/** 数据接入任务统计（接口：GET /v1/ingest-tasks/statistics） */
export const ingestTaskStatisticsSchema = z.object({
  total: z.number().int().nonnegative(),
  running: z.number().int().nonnegative(),
  completed: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  completed_today: z.number().int().nonnegative(),
  completed_yesterday: z.number().int().nonnegative(),
  warning_count: z.number().int().nonnegative(),
  success_rate: z.number().nullable(),
})

/** 数据接入任务统计 */
export type IngestTaskStatistics = z.infer<typeof ingestTaskStatisticsSchema>

/** 任务存储容量与目标桶实时用量（接口：GET /v1/ingest-tasks/{task_id}/storage-usage） */
export const ingestTaskStorageUsageSchema = z.object({
  task_id: z.number().int(),
  status: z.enum(IngestTaskStatus.values),
  file_count: z.number().int().nonnegative(),
  occupied_bytes: z.number().nonnegative(),
  target_storage_source_id: z.number().int().nullable(),
  target_storage_source_name: z.string().nullable(),
  target_bucket: z.string().nullable(),
  bucket_used_bytes: z.number().nonnegative().nullable(),
  /** 项目配置总容量（字节）；项目未配置容量时后端固定返回 -1 */
  total_capacity_bytes: z.number().int(),
  remaining_capacity_bytes: z.number().nonnegative().nullable(),
  usage_percent: z.number().nonnegative().nullable(),
  measured_at: dateTime,
})

/** 任务存储容量与目标桶实时用量 */
export type IngestTaskStorageUsage = z.infer<typeof ingestTaskStorageUsageSchema>

/** 结构化识别结果分组项 */
export const ingestRecognitionItemSchema = z.object({
  resource_type: z.enum(IngestResourceType.values),
  format: z.string().nullable(),
  recognition_status: z.enum(IngestRecognitionStatus.values),
  file_count: z.number().int().nonnegative(),
  size_bytes: z.number().nonnegative(),
})

/** 结构化识别结果分组项 */
export type IngestRecognitionItem = z.infer<typeof ingestRecognitionItemSchema>

/** 任务结构化识别结果（接口：GET /v1/ingest-tasks/{task_id}/recognition-result） */
export const ingestRecognitionResultSchema = z.object({
  task_id: z.number().int(),
  total_file_count: z.number().int().nonnegative(),
  total_size_bytes: z.number().nonnegative(),
  items: z.array(ingestRecognitionItemSchema),
})

/** 任务结构化识别结果 */
export type IngestRecognitionResult = z.infer<typeof ingestRecognitionResultSchema>

/** 任务风险提示（告警事件）单条记录 */
export const ingestAlertEventSchema = z.object({
  event_id: z.number().int(),
  type_code: z.string(),
  status: z.enum(IngestAlertEventStatus.values),
  payload: z
    .record(z.string(), z.unknown())
    .nullable()
    .transform((value) => value ?? {}),
  occurred_at: dateTime,
  processed_at: dateTime.nullable(),
})

/** 任务风险提示（告警事件） */
export type IngestAlertEvent = z.infer<typeof ingestAlertEventSchema>

/** 任务风险提示分页响应（接口：GET /v1/ingest-tasks/{task_id}/alert-events） */
export const ingestAlertEventListSchema = pagedSchema(ingestAlertEventSchema)

/** 任务风险提示分页响应 */
export type IngestAlertEventList = z.infer<typeof ingestAlertEventListSchema>

/* --------------------------------- 表单 / 请求 --------------------------------- */

/** 校验路径前缀中不能包含 `..` 路径段 */
const hasParentPathSegment = (prefix: string): boolean =>
  prefix.split('/').some((segment) => segment === '..')

/** 新建接入任务公共字段 schema */
export const ingestTaskBaseFormSchema = z.object({
  project_id: z.number('请选择所属项目').int().positive('请选择所属项目'),
  name: z
    .string('请输入任务名称')
    .trim()
    .min(1, '请输入任务名称')
    .max(64, '任务名称不超过 64 个字符'),
  description: z.string().max(512, '任务描述不超过 512 个字符').optional(),
})

/** 对象存储拉取专属表单字段 schema */
export const objectStorageFieldsSchema = z.object({
  source_storage_source_id: z.number('请选择平台存储源').int().positive('请选择平台存储源'),
  source_bucket: z
    .string('请输入存储桶名称')
    .trim()
    .min(1, '请输入存储桶名称')
    .max(255, '存储桶名称不超过 255 个字符'),
  source_prefix: z
    .string()
    .optional()
    .refine((value) => !value || !hasParentPathSegment(value.trim()), '路径前缀不能包含 .. 路径段'),
  file_filters: z
    .array(z.string().trim().min(1, '排除规则不能为空').max(64, '单条排除规则不超过 64 个字符'))
    .max(50, '最多配置 50 条排除文件规则')
    .optional(),
  concurrency_channels: z
    .number('请输入并发通道数')
    .int('并发通道数必须为整数')
    .min(1, '并发通道数范围为 1 至 64')
    .max(64, '并发通道数范围为 1 至 64')
    .optional(),
})

/** 创建本地上传任务请求体（严格不含未声明字段） */
export interface CreateLocalIngestTaskInput {
  source_type: 'local_upload'
  project_id: number
  name: string
  description: string | null
  original_filename: string
  declared_size_bytes: number
  declared_sha256: null
}

/** 创建对象存储任务请求体（严格不含未声明字段） */
export interface CreateObjectIngestTaskInput {
  source_type: 'object_storage'
  project_id: number
  name: string
  description: string | null
  source_storage_source_id: number
  source_bucket: string
  source_prefix: string
  file_filters: string[]
  concurrency_channels: number
}

/** 对象存储预览请求体（严格不含未声明字段） */
export interface PreviewIngestFilesInput {
  storage_source_id: number
  bucket: string
  path_prefix: string
  file_filters: string[]
}

/**
 * 规范化对象存储路径前缀：去掉首尾空格与前导 `/`
 * @param prefix - 原始输入前缀
 * @returns 规范化前缀
 */
export const normalizeObjectPrefix = (prefix?: string): string =>
  (prefix ?? '').trim().replace(/^\/+/, '')

/**
 * 规范化排除文件规则数组：去空白项与首尾空格
 * @param filters - 原始排除规则列表
 * @returns 清理后的排除规则列表
 */
export const normalizeFileFilters = (filters?: string[]): string[] =>
  (filters ?? []).map((item) => item.trim()).filter((item) => item.length > 0)

/**
 * 构造本地上传任务请求体
 * @param values - 表单与所选文件信息
 * @returns 严格符合契约的本地任务创建请求体
 */
export const toLocalIngestCreateInput = (values: {
  project_id: number
  name: string
  description?: string
  original_filename: string
  declared_size_bytes: number
}): CreateLocalIngestTaskInput => ({
  source_type: 'local_upload',
  project_id: values.project_id,
  name: values.name.trim(),
  description: values.description?.trim() || null,
  original_filename: values.original_filename,
  declared_size_bytes: values.declared_size_bytes,
  declared_sha256: null,
})

/**
 * 构造对象存储任务请求体
 * @param values - 对象存储表单值
 * @returns 严格符合契约的对象存储任务创建请求体
 */
export const toObjectIngestCreateInput = (values: {
  project_id: number
  name: string
  description?: string
  source_storage_source_id: number
  source_bucket: string
  source_prefix?: string
  file_filters?: string[]
  concurrency_channels?: number
}): CreateObjectIngestTaskInput => ({
  source_type: 'object_storage',
  project_id: values.project_id,
  name: values.name.trim(),
  description: values.description?.trim() || null,
  source_storage_source_id: values.source_storage_source_id,
  source_bucket: values.source_bucket.trim(),
  source_prefix: normalizeObjectPrefix(values.source_prefix),
  file_filters: normalizeFileFilters(values.file_filters),
  concurrency_channels: values.concurrency_channels ?? 8,
})

/**
 * 构造对象存储预览请求体
 * @param values - 预览条件
 * @returns 严格符合契约的预览请求体
 */
export const toPreviewFilesInput = (values: {
  storage_source_id: number
  bucket: string
  path_prefix?: string
  file_filters?: string[]
}): PreviewIngestFilesInput => ({
  storage_source_id: values.storage_source_id,
  bucket: values.bucket.trim(),
  path_prefix: normalizeObjectPrefix(values.path_prefix),
  file_filters: normalizeFileFilters(values.file_filters),
})
