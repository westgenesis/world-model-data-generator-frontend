import type { TabsProps } from 'antd'
import { Tabs } from 'antd'
import { History, ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { PageHeader } from '@/components/PageHeader'
import { AlertRecordsTab } from './components/AlertRecordsTab'
import { AlertStats } from './components/AlertStats'
import { AlertStrategiesTab } from './components/AlertStrategiesTab'

/** 页签标识 */
export type AlertTabKey = 'strategies' | 'records'

/**
 * 生成带图标的页签标签：图标固定尺寸不裁切，文案单独截断
 * @param icon - 页签图标
 * @param text - 页签文案
 */
const renderTabLabel = (icon: ReactNode, text: string) => (
  <span className="inline-flex items-center gap-1.5">
    <span aria-hidden className="inline-flex shrink-0">
      {icon}
    </span>
    <span className="truncate">{text}</span>
  </span>
)

/** 页签列表 */
const TAB_ITEMS: NonNullable<TabsProps['items']> = [
  {
    key: 'strategies' satisfies AlertTabKey,
    label: renderTabLabel(<ShieldCheck size={15} strokeWidth={1.75} />, '告警策略'),
    children: <AlertStrategiesTab />,
  },
  {
    key: 'records' satisfies AlertTabKey,
    label: renderTabLabel(<History size={15} strokeWidth={1.75} />, '触发记录'),
    children: <AlertRecordsTab />,
  },
]

/** 告警与通知管理页面（统计接口：GET /api/v1/alerts/statistics） */
export const AlertManagementPage = () => {
  const [activeTab, setActiveTab] = useState<AlertTabKey>('strategies')

  return (
    <>
      <PageHeader title="告警与通知管理" description="统一维护告警策略、追踪告警触发与处置记录。" />

      <AlertStats />

      <Tabs
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key as AlertTabKey)}
        items={TAB_ITEMS}
      />
    </>
  )
}
