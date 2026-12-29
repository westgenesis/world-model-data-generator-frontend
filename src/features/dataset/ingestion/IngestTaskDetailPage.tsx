import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import type { TabsProps } from 'antd'
import { Button, Progress, Result, Skeleton, Tabs } from 'antd'
import { ArrowLeft, Files, LayoutDashboard, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { ingestTaskDetailQueryOptions, ingestTaskFilesQueryOptions } from '@/api/ingestion'
import { EnumTag } from '@/components/EnumTag'
import { IngestSourceType, IngestTaskStatus } from '@/constants/enums'
import { EMPTY_TEXT, formatDateTime } from '@/lib/format'
import { isHttpStatus } from '@/lib/http'
import { useIngestUploadStore } from '@/stores/ingest-upload-store'
import { CreateIngestTaskDrawer } from './components/CreateIngestTaskDrawer'
import { IngestTaskFilesTab } from './components/IngestTaskFilesTab'
import { IngestTaskOverviewTab } from './components/IngestTaskOverviewTab'
import { formatIngestError } from './ingest-error'

const routeApi = getRouteApi('/_app/dataset/ingestion/$taskId')

interface IngestTaskDetailViewProps {
  /** 任务数字 ID */
  taskId: number
}

/**
 * 数据接入任务详情视图（接口：GET /v1/ingest-tasks/{task_id}、GET /v1/ingest-tasks/{task_id}/files）
 * @param props - 任务 ID
 */
export const IngestTaskDetailView = ({ taskId }: IngestTaskDetailViewProps) => {
  const validId = Number.isInteger(taskId) && taskId > 0
  const [recreateOpen, setRecreateOpen] = useState(false)
  const localSession = useIngestUploadStore((s) => s.sessions[taskId])

  const detailQuery = useQuery({
    ...ingestTaskDetailQueryOptions(taskId),
    enabled: validId,
    refetchInterval: (query) => {
      const status = query.state.data?.status
      if (status === 'transferring') return 4_000
      if (status === 'pending' || status === 'verifying') return 10_000
      return false
    },
    refetchIntervalInBackground: false,
  })

  const task = detailQuery.data

  // 为本地任务概览拉取第一页原始文件（用于展示原始文件名与刷新后续传参数）
  const originalFileQuery = useQuery({
    ...ingestTaskFilesQueryOptions(taskId, { page: 1, pageSize: 10 }),
    enabled: validId && task?.source_type === 'local_upload',
  })

  const originalFile =
    originalFileQuery.data?.items.find((item) => item.parent_file_id === null) ?? null

  if (!validId || (detailQuery.error && isHttpStatus(detailQuery.error, 404))) {
    return (
      <Result
        status="404"
        title="接入任务不存在"
        subTitle="该任务可能不存在或您无权查看所属项目的数据"
        extra={
          <Link to="/dataset/ingestion">
            <Button type="primary">返回接入任务列表</Button>
          </Link>
        }
      />
    )
  }

  if (detailQuery.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton.Button active size="small" shape="round" className="!w-28" />
        <div className="rounded-2xl border border-line bg-card p-6 shadow-card">
          <Skeleton active paragraph={{ rows: 4 }} />
        </div>
      </div>
    )
  }

  if (detailQuery.error || !task) {
    return (
      <Result
        status="error"
        title="任务详情加载失败"
        subTitle={formatIngestError(detailQuery.error, '请稍后重试')}
        extra={
          <div className="flex justify-center gap-2">
            <Button onClick={() => void detailQuery.refetch()}>重试</Button>
            <Link to="/dataset/ingestion">
              <Button type="primary">返回接入任务列表</Button>
            </Link>
          </div>
        }
      />
    )
  }

  const displayStatus: IngestTaskStatus =
    localSession?.phase === 'uploading' || localSession?.phase === 'completing'
      ? 'transferring'
      : localSession?.phase === 'verifying'
        ? 'verifying'
        : localSession?.phase === 'fatal_failed'
          ? 'failed'
          : task.status

  const displayPercent = localSession ? localSession.percent : task.progress_percent

  const tabItems: TabsProps['items'] = [
    {
      key: 'overview',
      label: (
        <span className="inline-flex items-center gap-1.5">
          <LayoutDashboard size={15} strokeWidth={1.75} aria-hidden />
          概览
        </span>
      ),
      children: (
        <IngestTaskOverviewTab
          task={task}
          originalFile={originalFile}
          onRecreate={() => setRecreateOpen(true)}
        />
      ),
    },
    {
      key: 'files',
      label: (
        <span className="inline-flex items-center gap-1.5">
          <Files size={15} strokeWidth={1.75} aria-hidden />
          文件清单
        </span>
      ),
      children: <IngestTaskFilesTab task={task} />,
    },
  ]

  return (
    <div className="w-full">
      <div className="mb-4 flex items-center justify-between gap-2">
        <Link to="/dataset/ingestion">
          <Button
            type="text"
            size="small"
            icon={<ArrowLeft size={15} strokeWidth={1.75} aria-hidden />}
            className="-ms-1.5"
          >
            返回接入任务列表
          </Button>
        </Link>

        <Button
          size="small"
          icon={<RefreshCw size={14} strokeWidth={1.75} />}
          loading={detailQuery.isFetching}
          onClick={() => void detailQuery.refetch()}
        >
          刷新
        </Button>
      </div>

      {/* 顶部摘要卡片 */}
      <div className="rounded-xl border border-line bg-card p-5 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold text-fg">{task.name}</h1>
              <EnumTag enumDef={IngestTaskStatus} value={displayStatus} />
              <EnumTag enumDef={IngestSourceType} value={task.source_type} />
              <span className="rounded-md bg-sunken px-2 py-0.5 font-mono text-xs text-fg-2">
                {task.task_no}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-fg-2">
              <span>所属项目：{task.project_name}</span>
              <span>创建人：{task.created_by_name || EMPTY_TEXT}</span>
              <span className="tabular-nums">创建时间：{formatDateTime(task.created_at)}</span>
            </div>
          </div>

          <div className="w-full sm:w-56">
            <div className="mb-1 flex items-center justify-between text-xs text-fg-2">
              <span>总体进度</span>
              <span className="font-medium text-fg tabular-nums">{displayPercent}%</span>
            </div>
            <Progress
              percent={displayPercent}
              showInfo={false}
              status={
                displayStatus === 'failed'
                  ? 'exception'
                  : displayStatus === 'completed'
                    ? 'success'
                    : displayStatus === 'transferring'
                      ? 'active'
                      : 'normal'
              }
            />
          </div>
        </div>
      </div>

      <Tabs className="mt-5" defaultActiveKey="overview" items={tabItems} />

      <CreateIngestTaskDrawer
        open={recreateOpen}
        defaultProjectId={task.project_id}
        onClose={() => setRecreateOpen(false)}
      />
    </div>
  )
}

/** 数据接入任务详情路由页 */
export const IngestTaskDetailPage = () => {
  const { taskId } = routeApi.useParams()
  return <IngestTaskDetailView taskId={Number(taskId)} />
}
