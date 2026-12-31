import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import type {
  IngestFileStatus,
  IngestResourceType,
  IngestSourceType,
  IngestTaskStatus,
} from '@/constants/enums'
import { getJson, sendJson } from '@/lib/http'
import type { PageParams } from './common'
import { envelope, pagedSchema } from './common'
import type {
  CreateLocalIngestTaskInput,
  CreateObjectIngestTaskInput,
  IngestDownloadUrlResponse,
  IngestPreviewResponse,
  IngestTaskCreated,
  IngestUploadProgressResponse,
  IngestUploadUrlsResponse,
  PreviewIngestFilesInput,
} from './ingestion-schemas'
import {
  ingestDownloadUrlResponseSchema,
  ingestFileListSchema,
  ingestPreviewResponseSchema,
  ingestTaskCreatedSchema,
  ingestTaskDetailSchema,
  ingestTaskSummarySchema,
  ingestUploadProgressResponseSchema,
  ingestUploadUrlsResponseSchema,
} from './ingestion-schemas'

export * from './ingestion-schemas'

/** 接入任务列表查询参数 */
export interface IngestTaskListParams extends PageParams {
  project_id?: number
  status?: IngestTaskStatus
  source_type?: IngestSourceType
  created_by?: number
  keyword?: string
}

/** 接入任务文件列表查询参数 */
export interface IngestFileListParams extends PageParams {
  resource_type?: IngestResourceType
  status?: IngestFileStatus
  format?: string
  keyword?: string
}

/* ---------------------------------- 查询 ---------------------------------- */

/** 数据接入任务根 queryKey */
export const INGEST_TASKS_QUERY_KEY = ['ingest-tasks'] as const

/**
 * 数据接入任务分页列表查询配置（接口：GET /v1/ingest-tasks）
 * @param params - 分页与筛选条件
 */
export const ingestTaskListQueryOptions = (params: IngestTaskListParams) =>
  queryOptions({
    queryKey: [...INGEST_TASKS_QUERY_KEY, 'list', params],
    queryFn: () =>
      getJson('v1/ingest-tasks', envelope(pagedSchema(ingestTaskSummarySchema)), {
        page: params.page,
        size: params.pageSize,
        project_id: params.project_id,
        status: params.status,
        source_type: params.source_type,
        created_by: params.created_by,
        keyword: params.keyword,
      }),
    placeholderData: keepPreviousData,
  })

/**
 * 数据接入任务详情查询配置（接口：GET /v1/ingest-tasks/{task_id}）
 * @param taskId - 任务 ID
 */
export const ingestTaskDetailQueryOptions = (taskId: number) =>
  queryOptions({
    queryKey: [...INGEST_TASKS_QUERY_KEY, 'detail', taskId],
    queryFn: () => getJson(`v1/ingest-tasks/${taskId}`, envelope(ingestTaskDetailSchema)),
  })

/**
 * 接入任务文件清单查询配置（接口：GET /v1/ingest-tasks/{task_id}/files）
 * @param taskId - 任务 ID
 * @param params - 分页与筛选参数
 */
export const ingestTaskFilesQueryOptions = (taskId: number, params: IngestFileListParams) =>
  queryOptions({
    queryKey: [...INGEST_TASKS_QUERY_KEY, 'files', taskId, params],
    queryFn: () =>
      getJson(`v1/ingest-tasks/${taskId}/files`, envelope(ingestFileListSchema), {
        page: params.page,
        size: params.pageSize,
        resource_type: params.resource_type,
        status: params.status,
        format: params.format,
        keyword: params.keyword,
      }),
    placeholderData: keepPreviousData,
  })

/* --------------------------------- 写操作 --------------------------------- */

/**
 * 预览对象存储待拉取文件（只读，不创建任务）
 * @param input - 存储源、桶、前缀与排除文件规则
 * @returns 命中统计与最多 200 条示例文件
 */
export const previewIngestFiles = (
  input: PreviewIngestFilesInput,
): Promise<IngestPreviewResponse> =>
  sendJson('post', 'v1/ingest-tasks/preview-files', input, envelope(ingestPreviewResponseSchema))

/**
 * 创建本地上传接入任务并获取初始分片上传会话
 * @param input - 本地任务参数
 * @returns 创建后的任务详情与 upload 上传会话
 */
export const createLocalIngestTask = (
  input: CreateLocalIngestTaskInput,
): Promise<IngestTaskCreated> =>
  sendJson('post', 'v1/ingest-tasks', input, envelope(ingestTaskCreatedSchema))

/**
 * 创建对象存储拉取接入任务
 * @param input - 对象存储任务参数
 * @returns 创建后的任务详情（upload 为 null）
 */
export const createObjectIngestTask = (
  input: CreateObjectIngestTaskInput,
): Promise<IngestTaskCreated> =>
  sendJson('post', 'v1/ingest-tasks', input, envelope(ingestTaskCreatedSchema))

/**
 * 批量获取/刷新分片预签名上传地址（单次最多 50 个不重复分片编号）
 * @param taskId - 任务 ID
 * @param fileId - 文件 ID
 * @param partNumbers - 分片编号数组（从 1 开始）
 * @returns 预签名上传地址列表
 */
export const fetchUploadUrls = (
  taskId: number,
  fileId: number,
  partNumbers: number[],
): Promise<IngestUploadUrlsResponse> =>
  sendJson(
    'post',
    `v1/ingest-tasks/${taskId}/files/${fileId}/upload-urls`,
    { part_numbers: partNumbers },
    envelope(ingestUploadUrlsResponseSchema),
  )

/**
 * 上报已成功上传且去重的累计字节数（非阻塞进度回传）
 * @param taskId - 任务 ID
 * @param fileId - 文件 ID
 * @param uploadedBytes - 已确认成功上传的累计字节数（不超过声明大小）
 * @returns 最新任务/文件进度与传输统计
 */
export const reportUploadProgress = (
  taskId: number,
  fileId: number,
  uploadedBytes: number,
): Promise<IngestUploadProgressResponse> =>
  sendJson(
    'post',
    `v1/ingest-tasks/${taskId}/files/${fileId}/upload-progress`,
    { uploaded_bytes: uploadedBytes },
    envelope(ingestUploadProgressResponseSchema),
  )

/**
 * 所有分片上传成功后调用完成接口，触发合并并进入 verifying/processing（无请求体）
 * @param taskId - 任务 ID
 * @param fileId - 文件 ID
 * @returns 合并后的任务与文件进度状态
 */
export const completeFileUpload = (
  taskId: number,
  fileId: number,
): Promise<IngestUploadProgressResponse> =>
  sendJson(
    'post',
    `v1/ingest-tasks/${taskId}/files/${fileId}/complete-upload`,
    undefined,
    envelope(ingestUploadProgressResponseSchema),
  )

/**
 * 获取已完成文件的临时预签名下载地址
 * @param taskId - 任务 ID
 * @param fileId - 文件 ID
 * @param expiresIn - 地址有效期（秒，1..604800，默认 300）
 * @returns 预签名下载地址
 */
export const fetchFileDownloadUrl = (
  taskId: number,
  fileId: number,
  expiresIn = 300,
): Promise<IngestDownloadUrlResponse> =>
  getJson(
    `v1/ingest-tasks/${taskId}/files/${fileId}/download-url`,
    envelope(ingestDownloadUrlResponseSchema),
    { expires_in: expiresIn },
  )
