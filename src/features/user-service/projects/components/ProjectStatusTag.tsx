import type { Project } from '@/api/projects'
import { EnumTag } from '@/components/EnumTag'
import { ProjectStatus } from '@/constants/enums'

/**
 * 项目状态标签
 * @param props.project - 项目
 */
export const ProjectStatusTag = ({ project }: { project: Pick<Project, 'status'> }) => (
  <EnumTag enumDef={ProjectStatus} value={project.status} />
)
