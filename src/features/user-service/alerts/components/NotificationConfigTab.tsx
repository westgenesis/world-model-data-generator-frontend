import { SlidersHorizontal } from 'lucide-react'
import { AlertTabPlaceholder } from './AlertTabPlaceholder'

/** 通知配置页签 */
export const NotificationConfigTab = () => (
  <AlertTabPlaceholder
    icon={<SlidersHorizontal size={22} strokeWidth={1.75} />}
    title="通知配置"
    description="配置站内信、邮件等通知投递渠道参数、可接收时段与全局通知策略。"
  />
)
