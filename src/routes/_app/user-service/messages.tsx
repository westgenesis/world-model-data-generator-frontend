import { createFileRoute } from '@tanstack/react-router'
import { MessageCenterPage } from '@/features/user-service/messages/MessageCenterPage'

/** 消息中心（参考 docs/原型/M1用户服务管理_原型.html） */
export const Route = createFileRoute('/_app/user-service/messages')({
  component: MessageCenterPage,
})
