import { App } from 'antd'
import type { ProjectMember } from '@/api/project-members'
import { removeProjectMember } from '@/api/project-members'
import { PROJECTS_QUERY_KEY } from '@/api/projects'
import { useActionMutation } from '@/hooks/use-action-mutation'

/**
 * 移除项目成员（二次确认），成员页共用
 * @param projectId - 项目 ID
 * @returns 触发移除的函数
 */
export const useRemoveProjectMember = (projectId: number) => {
  const { modal } = App.useApp()
  const mutation = useActionMutation<ProjectMember, void>({
    mutationFn: (member) => removeProjectMember(projectId, member.user_id),
    successMessage: (_, member) => `已移除成员「${member.full_name}」`,
    invalidateKeys: [PROJECTS_QUERY_KEY],
  })

  return (member: ProjectMember) =>
    modal.confirm({
      title: `移除成员「${member.full_name}」？`,
      content: '移除后该用户将立即失去项目访问权限，可随时重新添加。',
      okText: '移除',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: () => mutation.mutateAsync(member),
    })
}
