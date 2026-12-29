import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { getJson } from '@/lib/http'
import { envelope, pagedSchema } from './common'

/* --------------------------------- 数据模型 --------------------------------- */

/** 平台存储源（接口：GET /v1/storage-sources，供对象存储接入下拉消费） */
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

/** 平台存储源 */
export type StorageSource = z.infer<typeof storageSourceSchema>

/* ---------------------------------- 查询 ---------------------------------- */

/** 存储源查询根 key */
export const STORAGE_SOURCES_QUERY_KEY = ['storage-sources'] as const

/** 单页拉取上限（与后端 /storage-sources size 上限一致） */
const STORAGE_SOURCE_PAGE_SIZE = 100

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
