import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Input } from 'antd'
import { Search, UserPlus } from 'lucide-react'
import { useId } from 'react'
import type { Project } from '@/api/projects'
import type { ProjectMember } from '@/api/project-members'
import { projectMemberListQueryOptions } from '@/api/project-members'
import { useDrawerState } from '@/hooks/use-drawer-state'
import { useListParams } from '@/hooks/use-list-params'
import { getErrorMessage } from '@/lib/http'
import { useRemoveProjectMember } from '../hooks/use-remove-project-member'
import { ProjectMemberAddModal } from './ProjectMemberAddModal'
import { ProjectMemberEditModal } from './ProjectMemberEditModal'
import { ProjectMemberTable } from './ProjectMemberTable'

/** 成员列表筛选条件 */
interface MemberFilters {
  keyword: string
}

interface ProjectMembersTabProps {
  /** 当前项目 */
  project: Project
}

/**
 * 项目详情 · 成员页签：成员列表、批量添加、修改与移除
 * @param props - 项目
 */
export const ProjectMembersTab = ({ project }: ProjectMembersTabProps) => {
  const searchId = useId()
  const { filters, setFilter, params, getPagination } = useListParams<MemberFilters>({
    keyword: '',
  })
  const { data, isFetching, isError, error, refetch } = useQuery(
    projectMemberListQueryOptions(project.id, params),
  )
  const addModal = useDrawerState()
  const editModal = useDrawerState<ProjectMember>()
  const removeMember = useRemoveProjectMember(project.id)

  return (
    <div className="animate-fade-up rounded-xl border border-line bg-card shadow-card motion-reduce:animate-none">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <div className="flex items-baseline gap-2">
          <h2 className="text-[15px] font-semibold text-fg">成员列表</h2>
          <span className="text-xs text-fg-3">
            共 <span className="font-medium text-fg-2 tabular-nums">{project.member_count}</span> 人
          </span>
        </div>
        <div className="ms-auto flex flex-wrap items-center gap-2">
          <search aria-label="成员搜索">
            <label htmlFor={searchId} className="sr-only">
              搜索成员
            </label>
            <Input
              id={searchId}
              className="w-52"
              allowClear
              maxLength={64}
              prefix={<Search size={15} strokeWidth={1.75} className="text-fg-3" aria-hidden />}
              placeholder="姓名 / 账号"
              value={filters.keyword}
              onChange={(event) => setFilter('keyword', event.target.value)}
            />
          </search>
          <Button
            type="primary"
            icon={<UserPlus size={16} strokeWidth={1.75} aria-hidden />}
            onClick={() => addModal.show()}
          >
            添加成员
          </Button>
        </div>
      </div>

      {isError ? (
        <div className="px-4 py-4">
          <Alert
            type="error"
            showIcon
            title={getErrorMessage(error, '成员列表加载失败')}
            action={
              <Button size="small" loading={isFetching} onClick={() => void refetch()}>
                重试
              </Button>
            }
          />
        </div>
      ) : (
        <div className="px-4 pt-1">
          <ProjectMemberTable
            data={data?.items ?? []}
            loading={isFetching}
            pagination={getPagination(data?.total)}
            ownerId={project.owner_id}
            onEdit={editModal.show}
            onRemove={removeMember}
          />
        </div>
      )}

      <div className="border-t border-line px-4 py-2.5 text-xs text-fg-3">
        成员的数据范围与用户全局角色叠加生效，取两者中较窄的范围。
      </div>

      <ProjectMemberAddModal
        open={addModal.open}
        projectId={project.id}
        projectName={project.name}
        onClose={addModal.close}
      />
      <ProjectMemberEditModal
        open={editModal.open}
        projectId={project.id}
        member={editModal.record}
        onClose={editModal.close}
      />
    </div>
  )
}
