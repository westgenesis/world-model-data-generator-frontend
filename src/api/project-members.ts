import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import type { Dayjs } from 'dayjs'
import { z } from 'zod'
import { ProjectDataRange } from '@/constants/enums'
import { getJson, sendJson } from '@/lib/http'
import type { PageParams } from './common'
import { envelope, pagedSchema } from './common'
import { PROJECTS_QUERY_KEY } from './projects'

/* --------------------------------- 数据模型 --------------------------------- */

/**
 * 后端时间字段：接口只约定为字符串，不同环境可能带/不带时区偏移，
 * 仅用于展示格式化，因此不做严格校验（与项目、数据集接口的处理方式一致）
 */
const dateTime = z.string()

/** 项目成员 schema（对应后端 ProjectMemberRead） */
export const projectMemberSchema = z.object({
  /** 用户 ID */
  user_id: z.number().int(),
  full_name: z.string(),
  /** 登录账号 */
  username: z.string(),
  /** 项目内数据范围 */
  data_range: z.enum(ProjectDataRange.values),
  joined_at: dateTime,
  /** 到期时间，null 表示长期有效 */
  expired_at: dateTime.nullable(),
  description: z.string().nullable(),
  /** 最近活跃：取最近登录时间 */
  last_login_at: dateTime.nullable(),
})

/** 项目成员 */
export type ProjectMember = z.infer<typeof projectMemberSchema>

/** 批量添加结果 schema（对应后端 ProjectMemberAddResult） */
export const projectMemberAddResultSchema = z.object({
  /** 本次新增的成员 user_id */
  added: z.array(z.number().int()),
  /** 已是成员、本次跳过的 user_id */
  skipped: z.array(z.number().int()),
})

/** 批量添加结果 */
export type ProjectMemberAddResult = z.infer<typeof projectMemberAddResultSchema>

/* ------------------------------- 表单 / 请求 ------------------------------- */

/** 批量添加成员的校验 schema：用户、数据范围与备注，到期时间由日期选择器保证 */
export const projectMemberAddFormSchema = z.object({
  user_ids: z
    .array(z.number().int().positive())
    .min(1, '请至少选择一名用户')
    .max(100, '一次最多添加 100 名成员'),
  data_range: z.enum(ProjectDataRange.values, '请选择数据范围'),
  description: z.string().max(512, '备注不超过 512 个字符'),
})

/** 批量添加成员的表单值（到期时间为日期选择器值，提交时转 ISO 字符串） */
export type ProjectMemberAddFormValues = z.infer<typeof projectMemberAddFormSchema> & {
  expired_at: Dayjs | null
}

/** 修改成员的校验 schema */
export const projectMemberUpdateFormSchema = z.object({
  data_range: z.enum(ProjectDataRange.values, '请选择数据范围'),
  description: z.string().max(512, '备注不超过 512 个字符'),
})

/** 修改成员的表单值 */
export type ProjectMemberUpdateFormValues = z.infer<typeof projectMemberUpdateFormSchema> & {
  expired_at: Dayjs | null
}

/** 批量添加成员请求体（对应后端 ProjectMemberAdd） */
export interface ProjectMemberAddInput {
  user_ids: number[]
  data_range: ProjectDataRange
  /** 到期时间，null 表示长期有效 */
  expired_at: string | null
  description: string | null
}

/** 修改成员请求体（对应后端 ProjectMemberUpdate） */
export interface ProjectMemberUpdateInput {
  data_range: ProjectDataRange
  /** 显式传 null 表示改为长期有效 */
  expired_at: string | null
  description: string | null
}

/** 项目成员列表查询参数 */
export interface ProjectMemberListParams extends PageParams {
  /** 姓名 / 账号 */
  keyword?: string
}

/* --------------------------------- 查询 --------------------------------- */

/**
 * 项目成员模块 queryKey：挂在项目模块下，
 * 成员变更后失效 PROJECTS_QUERY_KEY 即可同时刷新成员数
 * @param projectId - 项目 ID
 */
export const projectMemberQueryKey = (projectId: number) =>
  [...PROJECTS_QUERY_KEY, 'members', projectId] as const

/**
 * 项目成员分页列表查询配置
 * @param projectId - 项目 ID
 * @param params - 分页与关键词
 */
export const projectMemberListQueryOptions = (projectId: number, params: ProjectMemberListParams) =>
  queryOptions({
    queryKey: [...projectMemberQueryKey(projectId), 'list', params],
    queryFn: () =>
      getJson(`v1/projects/${projectId}/members`, envelope(pagedSchema(projectMemberSchema)), {
        keyword: params.keyword,
        page: params.page,
        size: params.pageSize,
      }),
    placeholderData: keepPreviousData,
  })

/**
 * 项目成员下拉候选查询配置（供项目告警策略配置等场景按项目成员范围检索选择）
 * @param projectId - 项目 ID
 * @param keyword - 姓名或账号搜索词
 * @param size - 单次候选条数上限（后端最大 100）
 */
export const projectMemberOptionQueryOptions = (projectId: number, keyword = '', size = 100) => {
  const trimmed = keyword.trim()
  return queryOptions({
    queryKey: [...projectMemberQueryKey(projectId), 'options', trimmed, size],
    queryFn: () =>
      getJson(`v1/projects/${projectId}/members`, envelope(pagedSchema(projectMemberSchema)), {
        keyword: trimmed || undefined,
        page: 1,
        size,
      }),
    placeholderData: keepPreviousData,
  })
}

/* --------------------------------- 写操作 --------------------------------- */

/**
 * 批量添加项目成员（已是成员的用户由后端跳过）
 * @param projectId - 项目 ID
 * @param input - 用户列表与数据范围、有效期、备注
 * @returns 新增与跳过的用户 ID
 */
export const addProjectMembers = (
  projectId: number,
  input: ProjectMemberAddInput,
): Promise<ProjectMemberAddResult> =>
  sendJson(
    'post',
    `v1/projects/${projectId}/members`,
    input,
    envelope(projectMemberAddResultSchema),
  )

/**
 * 修改项目成员的数据范围、有效期与备注
 * @param projectId - 项目 ID
 * @param userId - 用户 ID
 * @param input - 要修改的字段
 * @returns 修改后的成员
 */
export const updateProjectMember = (
  projectId: number,
  userId: number,
  input: ProjectMemberUpdateInput,
): Promise<ProjectMember> =>
  sendJson(
    'patch',
    `v1/projects/${projectId}/members/${userId}`,
    input,
    envelope(projectMemberSchema),
  )

/**
 * 移除项目成员
 * @param projectId - 项目 ID
 * @param userId - 用户 ID
 */
export const removeProjectMember = (projectId: number, userId: number): Promise<void> =>
  sendJson('delete', `v1/projects/${projectId}/members/${userId}`)
