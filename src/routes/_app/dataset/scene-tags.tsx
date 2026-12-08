import { createFileRoute } from '@tanstack/react-router'
import { SceneTagsPage } from '@/features/dataset/scene-tags/SceneTagsPage'

/** 场景标签：维护平台级公用的场景标签体系 */
export const Route = createFileRoute('/_app/dataset/scene-tags')({
  component: SceneTagsPage,
})
