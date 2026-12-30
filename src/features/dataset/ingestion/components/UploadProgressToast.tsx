import { Button, Tag } from 'antd'
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  LoaderCircle,
  Pause,
  Play,
  RotateCw,
  UploadCloud,
  X,
} from 'lucide-react'
import { EMPTY_TEXT, formatBytes, formatDuration, formatSpeed } from '@/lib/format'
import type { UploadSessionView } from '@/stores/ingest-upload-store'

interface UploadProgressToastProps {
  /** 当前上传会话快照 */
  session: UploadSessionView
  /** 暂停回调 */
  onPause: (taskId: number) => void
  /** 继续回调 */
  onResume: (taskId: number) => void
  /** 重试上传回调 */
  onRetry: (taskId: number) => void
  /** 重试完成上传回调 */
  onRetryComplete: (taskId: number) => void
  /** 查看任务详情回调 */
  onViewDetail: (taskId: number) => void
  /** 关闭卡片回调（仅非传输/非合并态可用） */
  onDismiss: (taskId: number) => void
}

/** 阶段文案与 Tag 色调映射 */
const PHASE_META = {
  idle: { label: '准备上传', color: 'default' as const },
  uploading: { label: '传输中', color: 'processing' as const },
  paused: { label: '已暂停', color: 'warning' as const },
  completing: { label: '合并核验中', color: 'processing' as const },
  verifying: { label: '等待核验处理', color: 'warning' as const },
  error: { label: '上传失败', color: 'error' as const },
  complete_failed: { label: '完成确认失败', color: 'error' as const },
  fatal_failed: { label: '上传失败', color: 'error' as const },
}

/**
 * 分片上传进度卡片：展示文件进度、分片数、速率、剩余时间与控制操作
 * @param props - 会话数据与操作回调
 */
export const UploadProgressToast = ({
  session,
  onPause,
  onResume,
  onRetry,
  onRetryComplete,
  onViewDetail,
  onDismiss,
}: UploadProgressToastProps) => {
  const { phase, taskId, taskNo, fileName, percent, loadedBytes, totalBytes } = session
  const meta = PHASE_META[phase]
  const canDismiss = phase !== 'uploading' && phase !== 'completing'
  const isError = phase === 'error' || phase === 'complete_failed' || phase === 'fatal_failed'

  const speedText =
    phase === 'uploading'
      ? formatSpeed(
          session.speedBytesPerSec ??
            session.serverTransferStats?.current_speed_bytes_per_second ??
            null,
        )
      : EMPTY_TEXT

  const etaText =
    phase === 'uploading'
      ? formatDuration(
          session.remainingSeconds ?? session.serverTransferStats?.remaining_seconds ?? null,
        )
      : EMPTY_TEXT

  const barToneClass = isError
    ? 'bg-danger'
    : phase === 'verifying'
      ? 'bg-warning'
      : phase === 'paused'
        ? 'bg-warning'
        : 'bg-primary'

  const renderLeadingIcon = () => {
    if (isError)
      return <AlertCircle size={18} strokeWidth={1.75} className="shrink-0 text-danger" />
    if (phase === 'verifying') {
      return <CheckCircle2 size={18} strokeWidth={1.75} className="shrink-0 text-warning" />
    }
    if (phase === 'completing') {
      return (
        <LoaderCircle size={18} strokeWidth={1.75} className="shrink-0 animate-spin text-primary" />
      )
    }
    return <UploadCloud size={18} strokeWidth={1.75} className="shrink-0 text-primary" />
  }

  return (
    <div
      className="rounded-lg border border-line bg-sunken/40 p-3 text-fg"
      data-testid={`upload-toast-${taskId}`}
    >
      {/* 头部：文件名、状态标签、关闭按钮 */}
      <div className="flex items-start gap-2.5">
        <div className="mt-0.5">{renderLeadingIcon()}</div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-medium text-fg" title={fileName}>
              {fileName}
            </span>
            <Tag variant="filled" color={meta.color} className="me-0 shrink-0 text-xs">
              {meta.label}
            </Tag>
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-fg-3">
            <span className="font-mono">{taskNo}</span>
            <span>·</span>
            <span className="tabular-nums">
              {session.completedPartsCount} / {session.partCount} 分片
            </span>
          </div>
        </div>
        {canDismiss && (
          <button
            type="button"
            aria-label="关闭上传提示"
            className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-fg-3 transition-colors hover:bg-sunken hover:text-fg"
            onClick={() => onDismiss(taskId)}
          >
            <X size={15} strokeWidth={1.75} />
          </button>
        )}
      </div>

      {/* 进度条 */}
      <div className="mt-3">
        <div
          role="progressbar"
          aria-label={`${fileName} 上传进度`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-1.5 w-full overflow-hidden rounded-full bg-sunken"
        >
          <div
            className={`h-full rounded-full transition-[width] duration-200 ${barToneClass}`}
            style={{ width: `${percent}%` }}
          />
        </div>
        <div className="mt-1.5 flex items-center justify-between text-xs text-fg-2 tabular-nums">
          <span>
            {formatBytes(loadedBytes)} / {formatBytes(totalBytes)}
          </span>
          <span className="font-medium text-fg">{percent}%</span>
        </div>
      </div>

      {/* 速率 / 剩余时间 / 状态说明 */}
      {phase === 'uploading' && (
        <div className="mt-1.5 flex items-center justify-between text-xs text-fg-3 tabular-nums">
          <span>速率 {speedText}</span>
          <span>预计剩余 {etaText}</span>
        </div>
      )}

      {phase === 'paused' && <p className="mt-1.5 text-xs text-fg-3">上传已暂停，可随时继续上传</p>}

      {phase === 'completing' && (
        <p className="mt-1.5 text-xs text-fg-2">全部分片已上传，正在合并文件并提交核验…</p>
      )}

      {phase === 'verifying' && (
        <p className="mt-1.5 text-xs text-fg-2">
          分片已合并完成，等待后端核验处理（暂未进入已完成状态）
        </p>
      )}

      {isError && session.errorMessage && (
        <p className="mt-1.5 line-clamp-2 text-xs text-danger" title={session.errorMessage}>
          {session.errorMessage}
        </p>
      )}

      {/* 操作栏 */}
      <div className="mt-3 flex items-center justify-end gap-1.5 border-t border-line pt-2.5">
        {phase === 'uploading' && (
          <Button
            size="small"
            icon={<Pause size={14} strokeWidth={1.75} />}
            onClick={() => onPause(taskId)}
          >
            暂停
          </Button>
        )}
        {phase === 'paused' && (
          <Button
            size="small"
            type="primary"
            icon={<Play size={14} strokeWidth={1.75} />}
            onClick={() => onResume(taskId)}
          >
            继续上传
          </Button>
        )}
        {phase === 'error' && (
          <Button
            size="small"
            type="primary"
            icon={<RotateCw size={14} strokeWidth={1.75} />}
            onClick={() => onRetry(taskId)}
          >
            重试上传
          </Button>
        )}
        {phase === 'complete_failed' && (
          <Button
            size="small"
            type="primary"
            icon={<RotateCw size={14} strokeWidth={1.75} />}
            onClick={() => onRetryComplete(taskId)}
          >
            重试完成
          </Button>
        )}
        <Button
          size="small"
          type="text"
          icon={<ExternalLink size={14} strokeWidth={1.75} />}
          onClick={() => onViewDetail(taskId)}
        >
          查看详情
        </Button>
      </div>
    </div>
  )
}
