import { createFileRoute, redirect } from '@tanstack/react-router'
import { requireAuth } from '@/lib/auth-guard'

/** 场景编辑器入口：重定向到默认草稿工作台 */
export const Route = createFileRoute('/scene-editor/')({
  beforeLoad: (ctx) => {
    requireAuth(ctx)
    throw redirect({
      to: '/scene-editor/$sceneId',
      params: { sceneId: 'draft' },
      replace: true,
    })
  },
})
