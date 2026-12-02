import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { ProjectStatus, ProjectVisibility } from '@/constants/enums'
import { getJson, sendJson } from '@/lib/http'
import type { PageParams } from './common'
import { envelope, pagedSchema } from './common'

/* --------------------------------- 数据模型 --------------------------------- */

/**
 * 后端时间字段：接口 schema 未约束格式，不同环境可能返回带/不带时区偏移的 ISO 字符串，
 * 仅用于展示格式化，因此不做严格校验（与数据集接口的处理方式一致）
 */
const dateTime = z.string()

/** 项目 schema（对应后端 ProjectRead） */
export const projectSchema = z.object({
  id: z.number().int(),
  /** 项目标识，由 id 派生：PRJ-0001 */
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  status: z.enum(ProjectStatus.values),
  /** 负责人用户 ID */
  owner_id: z.number().int(),
  /** 负责人姓名，接口直接返回，无需再查用户列表 */
  owner_name: z.string(),
  visibility: z.enum(ProjectVisibility.values),
  /** 存储参考值（TB），null 表示未设置 */
  storage_ref_tb: z.number().nullable(),
  /** 算力参考值（卡时/月），null 表示未设置 */
  gpu_ref_hours: z.number().nullable(),
  /** 项目成员数 */
  member_count: z.number().int(),
  created_at: dateTime,
  updated_at: dateTime,
})

/** 项目 */
export type Project = z.infer<typeof projectSchema>

/** 项目统计卡 schema（对应后端 ProjectStats） */
export const projectStatsSchema = z.object({
  /** 可见项目总数 */
  total: z.number().int(),
  active: z.number().int(),
  archived: z.number().int(),
  /** 可见项目下的参与人数（去重） */
  member_total: z.number().int(),
})

/** 项目统计卡 */
export type ProjectStats = z.infer<typeof projectStatsSchema>

/** 归档影响预览 schema（对应后端 ProjectArchiveImpact） */
export const projectArchiveImpactSchema = z.object({
  project_id: z.number().int(),
  status: z.enum(ProjectStatus.values),
  /** 排队/执行中的生成任务数，归档后继续跑完 */
  active_task_count: z.number().int(),
  dataset_count: z.number().int(),
  member_count: z.number().int(),
})

/** 归档影响预览 */
export type ProjectArchiveImpact = z.infer<typeof projectArchiveImpactSchema>

/* --------------------------------- 表单 / 请求 --------------------------------- */

/** 新建 / 编辑项目表单 schema（字段对应后端 ProjectCreate，同时用于表单校验） */
export const projectFormSchema = z.object({
  name: z
    .string('请输入项目名称')
    .trim()
    .min(1, '请输入项目名称')
    .max(128, '项目名称不超过 128 个字符'),
  owner_id: z.number('请选择负责人').int().positive(),
  description: z.string().max(512, '项目描述不超过 512 个字符'),
  visibility: z.enum(ProjectVisibility.values, '请选择可见范围'),
  /** 存储参考值（TB），留空表示不设置 */
  storage_ref_tb: z.number('请输入存储参考值').nonnegative('参考值不能为负数').nullable(),
  /** 算力参考值（卡时/月），留空表示不设置 */
  gpu_ref_hours: z.number('请输入算力参考值').nonnegative('参考值不能为负数').nullable(),
})

/** 新建 / 编辑项目表单值 */
export type ProjectFormValues = z.infer<typeof projectFormSchema>

/** 新建项目请求体（对应后端 ProjectCreate） */
export interface ProjectCreateInput {
  name: string
  owner_id: number
  description: string | null
  visibility: ProjectVisibility
  storage_ref_tb: number | null
  gpu_ref_hours: number | null
}

/** 编辑项目请求体（对应后端 ProjectUpdate，PATCH 只传要改的字段） */
export type ProjectUpdateInput = Partial<ProjectCreateInput>

/**
 * 表单值 → 请求体：描述留空转 null
 * @param values - 表单值
 * @returns 请求体
 */
export const toProjectCreateInput = (values: ProjectFormValues): ProjectCreateInput => ({
  name: values.name.trim(),
  owner_id: values.owner_id,
  description: values.description.trim() || null,
  visibility: values.visibility,
  storage_ref_tb: values.storage_ref_tb,
  gpu_ref_hours: values.gpu_ref_hours,
})

/** 项目列表查询参数 */
export interface ProjectListParams extends PageParams {
  status?: ProjectStatus
  /** 按负责人筛选 */
  owner_id?: number
  /** 名称或项目标识 */
  keyword?: string
}

/* --------------------------------- 查询 --------------------------------- */

/** 项目模块 queryKey，写操作成功后统一失效（含顶栏项目切换器） */
export const PROJECTS_QUERY_KEY = ['projects'] as const

/**
 * 项目分页列表查询配置
 * @param params - 分页与状态、负责人、关键词筛选
 */
export const projectListQueryOptions = (params: ProjectListParams) =>
  queryOptions({
    queryKey: [...PROJECTS_QUERY_KEY, 'list', params],
    queryFn: () =>
      getJson('v1/projects', envelope(pagedSchema(projectSchema)), {
        status: params.status,
        owner_id: params.owner_id,
        keyword: params.keyword,
        page: params.page,
        size: params.pageSize,
      }),
    placeholderData: keepPreviousData,
  })

/** 项目统计卡查询配置 */
export const projectStatsQueryOptions = queryOptions({
  queryKey: [...PROJECTS_QUERY_KEY, 'stats'],
  queryFn: () => getJson('v1/projects/stats', envelope(projectStatsSchema)),
})

/**
 * 项目详情查询配置
 * @param id - 项目 ID
 */
export const projectDetailQueryOptions = (id: number) =>
  queryOptions({
    queryKey: [...PROJECTS_QUERY_KEY, 'detail', id],
    queryFn: () => getJson(`v1/projects/${id}`, envelope(projectSchema)),
  })

/**
 * 归档影响预览查询配置
 * @param id - 项目 ID
 * @param enabled - 是否启用查询（抽屉关闭时不请求）
 */
export const projectArchiveImpactQueryOptions = (id: number | undefined, enabled = true) =>
  queryOptions({
    queryKey: [...PROJECTS_QUERY_KEY, 'archive-impact', id],
    queryFn: () =>
      getJson(`v1/projects/${id}/archive-impact`, envelope(projectArchiveImpactSchema)),
    enabled: enabled && id !== undefined,
  })

/** 项目精简信息（顶栏项目切换器使用） */
export const projectBriefSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  description: z.string().nullable(),
  owner_id: z.number().int(),
})

/** 项目精简信息 */
export type ProjectBrief = z.infer<typeof projectBriefSchema>

/** 可切换的项目列表（顶栏项目切换器，展示全部状态的项目） */
export const projectsQueryOptions = queryOptions({
  queryKey: [...PROJECTS_QUERY_KEY, 'switcher'],
  queryFn: () =>
    getJson('v1/projects', envelope(pagedSchema(projectBriefSchema)), {
      page: 1,
      size: 100,
    }).then((page) => page.items),
  staleTime: 60_000,
})

/* --------------------------------- 写操作 --------------------------------- */

/**
 * 新建项目
 * @param input - 项目信息
 * @returns 新建的项目
 */
export const createProject = (input: ProjectCreateInput): Promise<Project> =>
  sendJson('post', 'v1/projects', input, envelope(projectSchema))

/**
 * 编辑项目（PATCH 只传要修改的字段）
 * @param id - 项目 ID
 * @param input - 要修改的字段
 * @returns 修改后的项目
 */
export const updateProject = (id: number, input: ProjectUpdateInput): Promise<Project> =>
  sendJson('patch', `v1/projects/${id}`, input, envelope(projectSchema))

/**
 * 归档项目（需输入项目名确认）
 * @param id - 项目 ID
 * @param confirmName - 与项目名一致才能归档
 * @returns 归档后的项目
 */
export const archiveProject = (id: number, confirmName: string): Promise<Project> =>
  sendJson(
    'post',
    `v1/projects/${id}/archive`,
    { confirm_name: confirmName },
    envelope(projectSchema),
  )

/**
 * 恢复已归档项目
 * @param id - 项目 ID
 * @returns 恢复后的项目
 */
export const restoreProject = (id: number): Promise<Project> =>
  sendJson('post', `v1/projects/${id}/restore`, undefined, envelope(projectSchema))
