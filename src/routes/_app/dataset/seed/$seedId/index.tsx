import { createFileRoute } from '@tanstack/react-router'
import { SeedDetailPage } from '@/features/dataset/seeds/SeedDetailPage'

/** 种子数据详情页（M4 六卡概览，兼容 scene 与 control） */
export const Route = createFileRoute('/_app/dataset/seed/$seedId/')({
  component: SeedDetailPage,
})
