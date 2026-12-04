import { History } from 'lucide-react'
import { AlertTabPlaceholder } from './AlertTabPlaceholder'

/** 触发记录页签 */
export const AlertRecordsTab = () => (
  <AlertTabPlaceholder
    icon={<History size={22} strokeWidth={1.75} />}
    title="触发记录"
    description="查询告警触发与恢复记录，查看事件快照、通知投递明细并进行确认、关闭或忽略处置。"
  />
)
