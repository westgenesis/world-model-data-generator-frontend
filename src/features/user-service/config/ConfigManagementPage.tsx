import { useQuery } from '@tanstack/react-query'
import { Button, Empty, Result, Skeleton, Tabs } from 'antd'
import { useMemo, useState } from 'react'
import { settingsQueryOptions } from '@/api/settings'
import { PageHeader } from '@/components/PageHeader'
import { SectionCard } from '@/components/SectionCard'
import { SettingGroupTab } from './components/SettingGroupTab'
import { groupSettings } from './setting-meta'

/** 统一配置管理页面（接口：GET / PUT /v1/settings，按后端返回的 group / group_name 动态渲染页签） */
export const ConfigManagementPage = () => {
  const { data, isPending, isError, refetch } = useQuery(settingsQueryOptions)
  const groups = useMemo(() => groupSettings(data ?? []), [data])

  const [selectedGroup, setSelectedGroup] = useState<string>('')
  const activeKey = groups.some((g) => g.group === selectedGroup)
    ? selectedGroup
    : (groups[0]?.group ?? '')

  const renderContent = () => {
    if (isPending) {
      return (
        <SectionCard>
          <Skeleton active paragraph={{ rows: 6 }} />
        </SectionCard>
      )
    }

    if (isError && !data) {
      return (
        <SectionCard>
          <Result
            status="error"
            title="配置加载失败"
            subTitle="请检查网络后重试"
            extra={
              <Button type="primary" htmlType="button" onClick={() => void refetch()}>
                重试
              </Button>
            }
          />
        </SectionCard>
      )
    }

    if (groups.length === 0) {
      return (
        <SectionCard>
          <Empty description="暂无可维护的系统配置" />
        </SectionCard>
      )
    }

    return (
      <Tabs
        activeKey={activeKey}
        onChange={setSelectedGroup}
        items={groups.map((settingGroup) => ({
          key: settingGroup.group,
          label: settingGroup.groupName,
          children: <SettingGroupTab settingGroup={settingGroup} />,
        }))}
      />
    )
  }

  return (
    <>
      <PageHeader
        title="统一配置管理"
        description="集中维护系统级配置，修改后对本系统全部用户生效。"
      />
      {renderContent()}
    </>
  )
}
