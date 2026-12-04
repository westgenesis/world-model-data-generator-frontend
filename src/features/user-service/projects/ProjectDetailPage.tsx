import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import type { TabsProps } from 'antd'
import { Button, Result, Skeleton, Tabs } from 'antd'
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Calendar,
  Clock,
  Cpu,
  Eye,
  HardDrive,
  LayoutDashboard,
  Pencil,
  SlidersHorizontal,
  User,
  Users,
  UsersRound,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { Project } from '@/api/projects'
import { projectDetailQueryOptions } from '@/api/projects'
import { EnumTag } from '@/components/EnumTag'
import { StatGrid } from '@/components/StatCard'
import { ProjectVisibility } from '@/constants/enums'
import { useDrawerState } from '@/hooks/use-drawer-state'
import { isHttpStatus } from '@/lib/http'
import { formatDate } from '@/lib/format'
import { ProjectArchiveDrawer } from './components/ProjectArchiveDrawer'
import { ProjectFormDrawer } from './components/ProjectFormDrawer'
import { ProjectMembersTab } from './components/ProjectMembersTab'
import { ProjectStatusTag } from './components/ProjectStatusTag'
import { useRestoreProject } from './hooks/use-restore-project'

const routeApi = getRouteApi('/_app/user-service/projects/$projectId')

interface ProjectHeaderProps {
  /** 项目 */
  project: Project
  /** 打开编辑抽屉 */
  onEdit: (project: Project) => void
  /** 打开归档抽屉 */
  onArchive: (project: Project) => void
  /** 恢复项目 */
  onRestore: (project: Project) => void
}

/**
 * 项目基础信息区：位于页签外，切换页签时始终可见
 * @param props - 项目与编辑、归档、恢复操作
 */
const ProjectHeader = ({ project, onEdit, onArchive, onRestore }: ProjectHeaderProps) => (
  <header className="animate-fade-up rounded-2xl border border-line bg-card shadow-card motion-reduce:animate-none">
    <div className="flex flex-wrap items-start gap-4 p-5 sm:p-6">
      <span
        aria-hidden
        className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-linear-135 from-[#22c1f5] to-[#0067c7] text-lg font-semibold text-white shadow-[0_10px_24px_-12px_rgb(0_103_199/0.6)]"
      >
        {project.name.charAt(0).toUpperCase()}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="truncate text-[22px] leading-8 font-semibold tracking-tight text-fg">
            {project.name}
          </h1>
          <ProjectStatusTag project={project} />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-fg-3">
          <span className="inline-flex items-center rounded-md bg-sunken px-2 py-0.5 font-mono text-xs text-fg-2">
            {project.code}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <User size={13} strokeWidth={2} aria-hidden />
            {project.owner_name || `#${project.owner_id}`}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Eye size={13} strokeWidth={2} aria-hidden />
            <EnumTag enumDef={ProjectVisibility} value={project.visibility} />
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Calendar size={13} strokeWidth={2} aria-hidden />
            创建于 {formatDate(project.created_at)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock size={13} strokeWidth={2} aria-hidden />
            更新于 {formatDate(project.updated_at)}
          </span>
        </div>

        {project.description && (
          <p className="mt-3 max-w-3xl text-[13px] leading-relaxed break-words whitespace-pre-wrap text-fg-2">
            {project.description}
          </p>
        )}
      </div>

      <div className="ms-auto flex shrink-0 items-center gap-2">
        <Button
          icon={<Pencil size={15} strokeWidth={1.75} aria-hidden />}
          onClick={() => onEdit(project)}
        >
          编辑
        </Button>
        {project.status === 'archived' ? (
          <Button
            type="primary"
            icon={<ArchiveRestore size={15} strokeWidth={1.75} aria-hidden />}
            onClick={() => onRestore(project)}
          >
            恢复
          </Button>
        ) : (
          <Button
            icon={<Archive size={15} strokeWidth={1.75} aria-hidden />}
            onClick={() => onArchive(project)}
          >
            归档
          </Button>
        )}
      </div>
    </div>
  </header>
)

/** 统计卡片图标尺寸与线宽，与页面其他图标保持一致 */
const ICON_SIZE = 16

/**
 * 概览页签：项目统计信息，卡片样式与其他模块的统计区保持一致
 * @param props.project - 项目
 */
const ProjectOverviewStats = ({ project }: { project: Project }) => (
  <StatGrid
    items={[
      {
        key: 'storage_ref_tb',
        label: '存储参考值',
        value: project.storage_ref_tb,
        fractionDigits: 1,
        unit: project.storage_ref_tb === null ? undefined : 'TB',
        sub: '存储规模评估参考',
        tone: 'default',
        icon: <HardDrive size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
      },
      {
        key: 'gpu_ref_hours',
        label: '算力参考值',
        value: project.gpu_ref_hours,
        unit: project.gpu_ref_hours === null ? undefined : '卡时/月',
        sub: '月度算力消耗参考',
        tone: 'purple',
        icon: <Cpu size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
      },
      {
        key: 'member_count',
        label: '成员数',
        value: project.member_count,
        unit: '人',
        sub: '项目参与成员总数',
        tone: 'info',
        icon: <Users size={ICON_SIZE} strokeWidth={1.75} aria-hidden />,
      },
    ]}
  />
)

interface TabPlaceholderProps {
  /** 占位图标 */
  icon: ReactNode
  /** 模块名称 */
  title: string
  /** 功能说明 */
  description: string
}

/**
 * 尚未实现的页签占位
 * @param props - 图标、标题与说明
 */
const TabPlaceholder = ({ icon, title, description }: TabPlaceholderProps) => (
  <div className="flex animate-fade-up flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-card px-6 py-16 text-center shadow-card motion-reduce:animate-none">
    <span
      aria-hidden
      className="flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary"
    >
      {icon}
    </span>
    <div className="mt-5 flex items-center gap-2">
      <h2 className="text-base font-semibold text-fg">{title}</h2>
      <span className="rounded-full bg-sunken px-2 py-0.5 text-[11px] leading-4 font-medium text-fg-3">
        开发中
      </span>
    </div>
    <p className="mt-2 max-w-md text-[13px] leading-relaxed text-fg-3">{description}</p>
  </div>
)

/** 项目详情页（接口：GET /v1/projects/{id}，三个页签：概览 / 成员 / 告警策略配置） */
export const ProjectDetailPage = () => {
  const { projectId } = routeApi.useParams()
  const id = Number(projectId)
  const validId = Number.isInteger(id) && id > 0

  const {
    data: project,
    isPending,
    error,
  } = useQuery({
    ...projectDetailQueryOptions(id),
    enabled: validId,
  })

  const formDrawer = useDrawerState<Project>()
  const archiveDrawer = useDrawerState<Project>()
  const restore = useRestoreProject()

  if (!validId || (error && isHttpStatus(error, 404))) {
    return (
      <Result
        status="404"
        title="项目不存在"
        subTitle="该项目可能已被删除或链接有误"
        extra={
          <Link to="/user-service/projects">
            <Button type="primary">返回项目列表</Button>
          </Link>
        }
      />
    )
  }

  if (isPending) {
    return (
      <div className="w-full">
        <div className="mb-5">
          <Skeleton.Button active size="small" shape="round" className="!w-20" />
        </div>
        <div className="rounded-2xl border border-line bg-card p-6 shadow-card">
          <Skeleton active avatar={{ shape: 'square', size: 48 }} paragraph={{ rows: 4 }} />
        </div>
      </div>
    )
  }

  if (error || !project) {
    return (
      <Result
        status="error"
        title="项目加载失败"
        subTitle="请稍后重试"
        extra={
          <Link to="/user-service/projects">
            <Button type="primary">返回项目列表</Button>
          </Link>
        }
      />
    )
  }

  const tabItems: TabsProps['items'] = [
    {
      key: 'overview',
      label: (
        <span className="inline-flex items-center gap-1.5">
          <LayoutDashboard size={15} strokeWidth={1.75} aria-hidden />
          概览
        </span>
      ),
      children: <ProjectOverviewStats project={project} />,
    },
    {
      key: 'members',
      label: (
        <span className="inline-flex items-center gap-1.5">
          <UsersRound size={15} strokeWidth={1.75} aria-hidden />
          成员
        </span>
      ),
      children: <ProjectMembersTab project={project} />,
    },
    {
      key: 'policies',
      label: (
        <span className="inline-flex items-center gap-1.5">
          <SlidersHorizontal size={15} strokeWidth={1.75} aria-hidden />
          告警策略配置
        </span>
      ),
      children: (
        <TabPlaceholder
          icon={<SlidersHorizontal size={22} strokeWidth={1.75} />}
          title="告警策略配置"
          description="项目告警触发条件与通知渠道配置将在后续版本开放。"
        />
      ),
    },
  ]

  return (
    <div className="w-full">
      <div className="mb-4">
        <Link to="/user-service/projects">
          <Button
            type="text"
            size="small"
            icon={<ArrowLeft size={15} strokeWidth={2} aria-hidden />}
            className="-ms-1.5"
          >
            返回列表
          </Button>
        </Link>
      </div>

      <ProjectHeader
        project={project}
        onEdit={formDrawer.show}
        onArchive={archiveDrawer.show}
        onRestore={restore}
      />

      <Tabs className="mt-6" defaultActiveKey="overview" items={tabItems} />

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
    </div>
  )
}
