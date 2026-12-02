import { useQuery } from '@tanstack/react-query'
import { Button, Input, Select } from 'antd'
import { Plus } from 'lucide-react'
import type { Project } from '@/api/projects'
import { projectListQueryOptions } from '@/api/projects'
import { userOptionsQueryOptions } from '@/api/users'
import { FilterBar, FilterField } from '@/components/FilterBar'
import { PageHeader } from '@/components/PageHeader'
import type { ProjectStatus } from '@/constants/enums'
import { ProjectStatus as ProjectStatusEnum } from '@/constants/enums'
import { useDrawerState } from '@/hooks/use-drawer-state'
import { useListParams } from '@/hooks/use-list-params'
import { ProjectArchiveDrawer } from './components/ProjectArchiveDrawer'
import { ProjectFormDrawer } from './components/ProjectFormDrawer'
import { ProjectStats } from './components/ProjectStats'
import { ProjectTable } from './components/ProjectTable'
import { useRestoreProject } from './hooks/use-restore-project'

/** 项目列表筛选条件 */
interface ProjectFilters {
  status?: ProjectStatus
  /** 负责人用户 ID */
  owner_id?: number
  keyword: string
}

/** 项目管理列表页（接口：/v1/projects） */
export const ProjectListPage = () => {
  const { filters, setFilter, submit, reset, params, getPagination } =
    useListParams<ProjectFilters>({ keyword: '' }, { manualSearch: true })
  const { data, isFetching } = useQuery(projectListQueryOptions(params))
  const { data: users = [] } = useQuery(userOptionsQueryOptions)

  const formDrawer = useDrawerState<Project>()
  const archiveDrawer = useDrawerState<Project>()
  const restore = useRestoreProject()

  /** 负责人筛选候选 */
  const ownerOptions = users.map((user) => ({ value: Number(user.id), label: user.name }))

  return (
    <>
      <PageHeader
        title="项目管理"
        description="项目是数据归属的容器与权限作用域；数据生成与数据集管理模块的「所属项目」均引用此处维护的项目。"
        extra={
          <Button
            type="primary"
            icon={<Plus size={16} strokeWidth={1.75} />}
            onClick={() => formDrawer.show()}
          >
            新建项目
          </Button>
        }
      />

      <ProjectStats />

      <FilterBar onSearch={submit} onReset={reset}>
        <FilterField label="状态">
          <Select
            className="w-32"
            placeholder="全部"
            allowClear
            value={filters.status}
            onChange={(value) => setFilter('status', value)}
            options={ProjectStatusEnum.options}
          />
        </FilterField>
        <FilterField label="负责人">
          <Select
            className="w-44"
            placeholder="全部"
            allowClear
            showSearch={{ optionFilterProp: 'label' }}
            value={filters.owner_id}
            onChange={(value) => setFilter('owner_id', value)}
            options={ownerOptions}
          />
        </FilterField>
        <FilterField label="关键词">
          <Input
            className="w-56"
            placeholder="项目名称 / 标识"
            allowClear
            maxLength={64}
            value={filters.keyword}
            onChange={(e) => setFilter('keyword', e.target.value)}
          />
        </FilterField>
      </FilterBar>

      <ProjectTable
        data={data?.items ?? []}
        loading={isFetching}
        pagination={getPagination(data?.total)}
        onEdit={formDrawer.show}
        onArchive={archiveDrawer.show}
        onRestore={restore}
      />

      <ProjectFormDrawer
        open={formDrawer.open}
        project={formDrawer.record}
        onClose={formDrawer.close}
      />
      <ProjectArchiveDrawer
        open={archiveDrawer.open}
        project={archiveDrawer.record}
        onClose={archiveDrawer.close}
      />
    </>
  )
}
