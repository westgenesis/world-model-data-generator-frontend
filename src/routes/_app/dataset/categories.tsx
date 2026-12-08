import { createFileRoute } from '@tanstack/react-router'
import { DataCategoriesPage } from '@/features/dataset/categories/DataCategoriesPage'

/** 数据分类：维护种子与合成数据集分类体系 */
export const Route = createFileRoute('/_app/dataset/categories')({
  component: DataCategoriesPage,
})
