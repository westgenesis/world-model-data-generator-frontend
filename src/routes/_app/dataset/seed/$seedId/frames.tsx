import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { SeedCameraFramesPage } from '@/features/dataset/seeds/SeedCameraFramesPage'

const framesSearchSchema = z.object({
  camera: z.string().optional(),
})

/** 种子相机帧清单页（支持通过 ?camera= 指定默认视角） */
export const Route = createFileRoute('/_app/dataset/seed/$seedId/frames')({
  validateSearch: framesSearchSchema,
  component: SeedCameraFramesPage,
})
