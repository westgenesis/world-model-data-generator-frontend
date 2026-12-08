import { createFileRoute } from '@tanstack/react-router'
import { SeedListPage } from '@/features/dataset/seeds/SeedListPage'

/** 种子数据：按数据集筛选查看种子片段列表 */
export const Route = createFileRoute('/_app/dataset/seed')({
  component: SeedListPage,
})
