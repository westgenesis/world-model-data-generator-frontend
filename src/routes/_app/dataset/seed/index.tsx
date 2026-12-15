import { createFileRoute } from '@tanstack/react-router'
import { SeedListPage } from '@/features/dataset/seeds/SeedListPage'

/** 种子数据列表页：顶部统计 + 数据集筛选 + scene/control 双 Tab */
export const Route = createFileRoute('/_app/dataset/seed/')({
  component: SeedListPage,
})
