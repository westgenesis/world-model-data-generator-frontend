import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Progress } from 'antd'
import { CheckCircle2, Pause, Play, RotateCw, Upload, UploadCloud } from 'lucide-react'
import { useRef, useState } from 'react'
import type { IngestFile, IngestTaskDetail } from '@/api/ingestion'
import { completeFileUpload, INGEST_TASKS_QUERY_KEY } from '@/api/ingestion'
import { SectionCard } from '@/components/SectionCard'
import { formatBytes, formatDuration, formatSpeed } from '@/lib/format'
import type { PersistedUploadMeta } from '@/stores/ingest-upload-store'
import { useIngestUploadStore } from '@/stores/ingest-upload-store'
import { formatIngestError } from '../ingest-error'

interface LocalUploadPanelProps {
  /** 任务详情 */
  task: IngestTaskDetail
  /** 原始文件记录（从文件清单接口获取，用于刷新后续传或手动调用完成接口） */
  originalFile?: IngestFile | null
  /** 引导重新创建任务回调 */
  onRecreate?: () => void
}

/**
 * 详情页内嵌本地上传控制面板：
 * - 若当前浏览器持有活跃上传会话，直接展示实时进度与暂停/继续/重试/完成控制
 * - 若页面刷新后丢失内存文件句柄，引导重新选择原文件续传（按服务端 upload_part_size_bytes 重算分片数）
 * @param props - 任务详情与原始文件记录
 */
export const LocalUploadPanel = ({ task, originalFile, onRecreate }: LocalUploadPanelProps) => {
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [pickError, setPickError] = useState<string | null>(null)

  const session = useIngestUploadStore((s) => s.sessions[task.id])
  const persistedMeta = useIngestUploadStore((s) => s.persistedMeta[task.id])
  const pauseUpload = useIngestUploadStore((s) => s.pauseUpload)
  const resumeUpload = useIngestUploadStore((s) => s.resumeUpload)
  const retryUpload = useIngestUploadStore((s) => s.retryUpload)
  const retryCompleteUpload = useIngestUploadStore((s) => s.retryCompleteUpload)
  const resumeWithFile = useIngestUploadStore((s) => s.resumeWithFile)

  const manualCompleteMutation = useMutation({
    mutationFn: async () => {
      const targetFileId = persistedMeta?.fileId ?? originalFile?.id
      if (!targetFileId) throw new Error('暂未获取到原始文件标识，请刷新页面后重试')
      return completeFileUpload(task.id, targetFileId)
    },
    onSuccess: async () => {
      message.success('已完成上传合并，任务已进入核验处理阶段')
      await queryClient.invalidateQueries({ queryKey: INGEST_TASKS_QUERY_KEY })
    },
    onError: (error) => {
      message.error(formatIngestError(error, '调用完成上传失败'))
      void queryClient.invalidateQueries({ queryKey: INGEST_TASKS_QUERY_KEY })
    },
  })

  // 构造刷新后可用于续传的元数据
  const fallbackMeta: PersistedUploadMeta | null = (() => {
    if (persistedMeta) return persistedMeta
    if (originalFile && originalFile.declared_size_bytes && originalFile.upload_part_size_bytes) {
      return {
        taskId: task.id,
        taskNo: task.task_no,
        taskName: task.name,
        projectId: task.project_id,
        fileId: originalFile.id,
        fileName: originalFile.file_name,
        declaredSizeBytes: originalFile.declared_size_bytes,
        partSizeBytes: originalFile.upload_part_size_bytes,
        partCount: Math.ceil(
          originalFile.declared_size_bytes / originalFile.upload_part_size_bytes,
        ),
      }
    }
    return null
  })()

  // 情况 1：当前浏览器已有活跃/刚结束的本地上传会话
  if (session) {
    const isError =
      session.phase === 'error' ||
      session.phase === 'complete_failed' ||
      session.phase === 'fatal_failed'

    const speedText = formatSpeed(
      session.speedBytesPerSec ??
        session.serverTransferStats?.current_speed_bytes_per_second ??
        null,
    )
    const etaText = formatDuration(
      session.remainingSeconds ?? session.serverTransferStats?.remaining_seconds ?? null,
    )

    return (
      <SectionCard
        title={
          <span className="inline-flex items-center gap-2">
            <UploadCloud size={17} strokeWidth={1.75} className="text-primary" />
            本地分片上传进度
          </span>
        }
        extra={
          <div className="flex items-center gap-2">
            {session.phase === 'uploading' && (
              <Button
                size="small"
                icon={<Pause size={14} strokeWidth={1.75} />}
                onClick={() => pauseUpload(task.id)}
              >
                暂停
              </Button>
            )}
            {session.phase === 'paused' && (
              <Button
                size="small"
                type="primary"
                icon={<Play size={14} strokeWidth={1.75} />}
                onClick={() => resumeUpload(task.id)}
              >
                继续上传
              </Button>
            )}
            {session.phase === 'error' && (
              <Button
                size="small"
                type="primary"
                icon={<RotateCw size={14} strokeWidth={1.75} />}
                onClick={() => retryUpload(task.id)}
              >
                重试上传
              </Button>
            )}
            {session.phase === 'complete_failed' && (
              <Button
                size="small"
                type="primary"
                icon={<CheckCircle2 size={14} strokeWidth={1.75} />}
                onClick={() => retryCompleteUpload(task.id)}
              >
                重试完成上传
              </Button>
            )}
            {session.phase === 'fatal_failed' && onRecreate && (
              <Button size="small" type="primary" onClick={onRecreate}>
                重新创建任务
              </Button>
            )}
          </div>
        }
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-medium text-fg">{session.fileName}</span>
            <span className="text-xs text-fg-2 tabular-nums">
              {formatBytes(session.loadedBytes)} / {formatBytes(session.totalBytes)} · 已完成{' '}
              {session.completedPartsCount} / {session.partCount} 分片
            </span>
          </div>

          <Progress
            percent={session.percent}
            status={
              isError
                ? 'exception'
                : session.phase === 'uploading' || session.phase === 'completing'
                  ? 'active'
                  : 'normal'
            }
          />

          {session.phase === 'uploading' && (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-fg-2 tabular-nums">
              <span>当前速率：{speedText}</span>
              <span>预计剩余：{etaText}</span>
              <span>分片大小：{formatBytes(session.partSizeBytes)}</span>
            </div>
          )}

          {session.phase === 'completing' && (
            <Alert type="info" showIcon title="全部分片已上传，正在调用完成接口合并文件…" />
          )}

          {session.phase === 'verifying' && (
            <Alert
              type="info"
              showIcon
              title="分片已合并完成，任务已进入核验处理阶段，请等待后端完成核验与解析。"
            />
          )}

          {isError && session.errorMessage && (
            <Alert type="error" showIcon title={session.errorMessage} />
          )}
        </div>
      </SectionCard>
    )
  }

  // 情况 2：无内存会话但任务仍处于 pending_upload / transferring，提供重新选文件续传与手动完成入口
  if (task.source_type !== 'local_upload') return null
  if (task.status !== 'pending_upload' && task.status !== 'transferring') return null

  const handleResumePick = (file: File | null) => {
    setPickError(null)
    if (!file || !fallbackMeta) return
    if (file.size !== fallbackMeta.declaredSizeBytes) {
      setPickError(
        `所选文件大小（${formatBytes(file.size)}）与任务声明大小（${formatBytes(
          fallbackMeta.declaredSizeBytes,
        )}）不一致，请选择原始数据包文件`,
      )
      return
    }
    resumeWithFile(fallbackMeta, file)
  }

  return (
    <SectionCard
      title={
        <span className="inline-flex items-center gap-2">
          <UploadCloud size={17} strokeWidth={1.75} className="text-primary" />
          恢复本地分片上传
        </span>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-fg-2">
          当前任务尚未完成上传。若页面曾刷新或关闭，请重新选择原数据包文件继续分片上传（同编号分片支持覆盖续传）；若所有分片均已传完，也可直接调用完成上传。
        </p>

        {fallbackMeta && (
          <div className="rounded-lg border border-line bg-sunken px-3.5 py-2.5 text-xs text-fg-2">
            目标文件：<strong className="font-medium text-fg">{fallbackMeta.fileName}</strong> ·
            声明大小：
            <strong className="font-medium text-fg tabular-nums">
              {formatBytes(fallbackMeta.declaredSizeBytes)}
            </strong>{' '}
            · 分片大小：
            <strong className="font-medium text-fg tabular-nums">
              {formatBytes(fallbackMeta.partSizeBytes)}
            </strong>{' '}
            （共 {fallbackMeta.partCount} 片）
          </div>
        )}

        {pickError && <Alert type="error" showIcon title={pickError} />}

        <input
          ref={fileInputRef}
          type="file"
          aria-label="选择原数据包文件继续上传"
          className="hidden"
          onChange={(event) => {
            handleResumePick(event.target.files?.[0] ?? null)
            event.target.value = ''
          }}
        />

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="primary"
            icon={<Upload size={15} strokeWidth={1.75} />}
            disabled={!fallbackMeta}
            onClick={() => fileInputRef.current?.click()}
          >
            选择原文件继续上传
          </Button>
          <Button
            icon={<CheckCircle2 size={15} strokeWidth={1.75} />}
            loading={manualCompleteMutation.isPending}
            disabled={!fallbackMeta && !originalFile}
            onClick={() => manualCompleteMutation.mutate()}
          >
            调用完成上传
          </Button>
        </div>
      </div>
    </SectionCard>
  )
}
