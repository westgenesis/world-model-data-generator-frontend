import { Link, useNavigate } from '@tanstack/react-router'
import { Badge, Button, Popover, Tooltip } from 'antd'
import { Trash2, UploadCloud } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { UploadProgressToast } from '@/features/dataset/ingestion/components/UploadProgressToast'
import { formatSpeed } from '@/lib/format'
import type { UploadSessionView } from '@/stores/ingest-upload-store'
import { isUnloadBlockingPhase, useIngestUploadStore } from '@/stores/ingest-upload-store'

/** 圆形进度环半径与周长 */
const RING_RADIUS = 11.5
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

/** 判断会话是否已结束（进入等待核验或不可重试失败），支持批量清除 */
const isFinishedSession = (session: UploadSessionView): boolean =>
  session.phase === 'verifying' || session.phase === 'fatal_failed'

/** 判断会话是否处于传输中或合并中 */
const isActiveTransfer = (session: UploadSessionView): boolean =>
  session.phase === 'uploading' || session.phase === 'completing'

/** 判断会话是否处于失败态 */
const isErrorSession = (session: UploadSessionView): boolean =>
  session.phase === 'error' ||
  session.phase === 'complete_failed' ||
  session.phase === 'fatal_failed'

/**
 * 顶栏上传任务中心：
 * 存在本地分片上传会话时在顶栏显示带总进度环与任务数的图标，点击展开弹出面板集中查看与控制全部上传任务，
 * 避免右下角浮窗遮挡抽屉底栏按钮或表格操作列。
 */
export const UploadTransferCenter = () => {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const sessions = useIngestUploadStore((s) => s.sessions)
  const pauseUpload = useIngestUploadStore((s) => s.pauseUpload)
  const resumeUpload = useIngestUploadStore((s) => s.resumeUpload)
  const retryUpload = useIngestUploadStore((s) => s.retryUpload)
  const retryCompleteUpload = useIngestUploadStore((s) => s.retryCompleteUpload)
  const dismissSession = useIngestUploadStore((s) => s.dismissSession)

  const sessionList = useMemo(
    () => Object.values(sessions).sort((a, b) => b.taskId - a.taskId),
    [sessions],
  )

  const stats = useMemo(() => {
    let activeCount = 0
    let errorCount = 0
    let finishedCount = 0
    let hasBlocking = false
    let totalBytes = 0
    let loadedBytes = 0
    let totalSpeed = 0

    for (const session of sessionList) {
      if (isActiveTransfer(session)) activeCount += 1
      if (isFinishedSession(session)) finishedCount += 1

      if (isErrorSession(session)) errorCount += 1
      if (isUnloadBlockingPhase(session.phase)) hasBlocking = true

      totalBytes += session.totalBytes
      loadedBytes += Math.min(session.loadedBytes, session.totalBytes)

      if (session.phase === 'uploading') {
        const speed =
          session.speedBytesPerSec ??
          session.serverTransferStats?.current_speed_bytes_per_second ??
          0
        if (speed > 0) totalSpeed += speed
      }
    }

    const overallPercent =
      totalBytes > 0 ? Math.min(100, Math.round((loadedBytes / totalBytes) * 100)) : 0

    return {
      activeCount,
      errorCount,
      finishedCount,
      hasBlocking,
      overallPercent,
      totalSpeed,
    }
  }, [sessionList])

  const handleViewDetail = useCallback(
    (taskId: number) => {
      setOpen(false)
      void navigate({
        to: '/dataset/ingestion/$taskId',
        params: { taskId: String(taskId) },
      })
    },
    [navigate],
  )

  const handleClearFinished = useCallback(() => {
    for (const session of sessionList) {
      if (isFinishedSession(session)) {
        dismissSession(session.taskId)
      }
    }
  }, [sessionList, dismissSession])

  if (sessionList.length === 0) return null

  const tone =
    stats.errorCount > 0
      ? {
          ringClass: 'stroke-danger',
          iconClass: 'text-danger',
          badgeColor: 'var(--color-danger)',
        }
      : stats.activeCount > 0
        ? {
            ringClass: 'stroke-primary',
            iconClass: 'text-primary',
            badgeColor: 'var(--color-primary)',
          }
        : {
            ringClass: 'stroke-warning',
            iconClass: 'text-warning',
            badgeColor: 'var(--color-warning)',
          }

  const tooltipText =
    stats.errorCount > 0
      ? `上传任务：${stats.errorCount} 个异常，共 ${sessionList.length} 个`
      : stats.activeCount > 0
        ? `上传任务：${stats.activeCount} 个传输中（总进度 ${stats.overallPercent}%）`
        : `上传任务：共 ${sessionList.length} 个`

  const title = (
    <div className="flex items-center justify-between gap-2 pb-1">
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold text-fg">上传任务</span>
        <span className="text-xs text-fg-3 tabular-nums">
          {stats.activeCount > 0
            ? `${stats.activeCount} 个进行中 · 共 ${sessionList.length} 个`
            : `共 ${sessionList.length} 个`}
        </span>
      </div>
      {stats.finishedCount > 0 && (
        <Button
          type="link"
          size="small"
          icon={<Trash2 size={13} strokeWidth={1.75} aria-hidden />}
          onClick={handleClearFinished}
          className="px-1!"
        >
          清除已结束
        </Button>
      )}
    </div>
  )

  const content = (
    <div className="-mx-1 w-96">
      <div
        data-testid="upload-transfer-list"
        className="max-h-[420px] space-y-2.5 overflow-y-auto overscroll-contain px-1 py-0.5"
      >
        {sessionList.map((session) => (
          <UploadProgressToast
            key={session.taskId}
            session={session}
            onPause={pauseUpload}
            onResume={resumeUpload}
            onRetry={retryUpload}
            onRetryComplete={retryCompleteUpload}
            onViewDetail={handleViewDetail}
            onDismiss={dismissSession}
          />
        ))}
      </div>

      <div className="mt-2.5 flex items-center justify-between border-t border-line px-1 pt-2.5 text-xs">
        <span className="text-fg-3 tabular-nums">
          {stats.totalSpeed > 0
            ? `总速率 ${formatSpeed(stats.totalSpeed)} · 请勿关闭页面`
            : stats.hasBlocking
              ? '存在未完成上传，请勿关闭页面'
              : '所有分片上传已结束'}
        </span>
        <Link
          to="/dataset/ingestion"
          onClick={() => setOpen(false)}
          className="text-[13px] text-primary!"
        >
          前往数据接入
        </Link>
      </div>
    </div>
  )

  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - stats.overallPercent / 100)

  return (
    <Popover
      trigger="click"
      placement="bottomRight"
      open={open}
      onOpenChange={setOpen}
      title={title}
      content={content}
    >
      <Tooltip title={open ? null : tooltipText}>
        <Badge
          count={sessionList.length}
          overflowCount={99}
          size="small"
          offset={[-4, 5]}
          color={tone.badgeColor}
        >
          <Button
            type="text"
            aria-label={tooltipText}
            data-testid="upload-transfer-trigger"
            className="relative! inline-flex! items-center! justify-center! p-0!"
          >
            <svg width={28} height={28} viewBox="0 0 28 28" aria-hidden className="-rotate-90">
              <circle
                cx={14}
                cy={14}
                r={RING_RADIUS}
                fill="none"
                strokeWidth={2}
                className="stroke-line"
              />
              <circle
                cx={14}
                cy={14}
                r={RING_RADIUS}
                fill="none"
                strokeWidth={2}
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={strokeDashoffset}
                className={`transition-[stroke-dashoffset] duration-200 ${tone.ringClass}`}
              />
            </svg>
            <UploadCloud
              size={14}
              strokeWidth={1.75}
              aria-hidden
              className={`pointer-events-none absolute ${tone.iconClass}`}
            />
          </Button>
        </Badge>
      </Tooltip>
    </Popover>
  )
}
