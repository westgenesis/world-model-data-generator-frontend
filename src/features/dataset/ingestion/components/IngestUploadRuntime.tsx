import { useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { isUnloadBlockingPhase, useIngestUploadStore } from '@/stores/ingest-upload-store'
import { UploadProgressToast } from './UploadProgressToast'

/** 生成稳定的 Sonner toast ID */
const getToastId = (taskId: number): string => `ingest-upload-${taskId}`

/**
 * 全局分片上传运行时守护组件（挂载于 AppLayout）：
 * 1. 将全局 upload store 中的上传会话实时同步到右下角 Sonner 自定义进度卡片
 * 2. 当存在未完成上传任务时，通过 `beforeunload` 阻止用户关闭或刷新浏览器页面
 */
export const IngestUploadRuntime = () => {
  const navigate = useNavigate()
  const sessions = useIngestUploadStore((s) => s.sessions)
  const pauseUpload = useIngestUploadStore((s) => s.pauseUpload)
  const resumeUpload = useIngestUploadStore((s) => s.resumeUpload)
  const retryUpload = useIngestUploadStore((s) => s.retryUpload)
  const retryCompleteUpload = useIngestUploadStore((s) => s.retryCompleteUpload)
  const dismissSession = useIngestUploadStore((s) => s.dismissSession)

  /** 记录当前已在 Sonner 渲染的 taskId 集合，便于同步关闭被移除的会话 */
  const renderedIdsRef = useRef<Set<number>>(new Set())

  const handleViewDetail = useCallback(
    (taskId: number) => {
      void navigate({
        to: '/dataset/ingestion/$taskId',
        params: { taskId: String(taskId) },
      })
    },
    [navigate],
  )

  const handleDismiss = useCallback(
    (taskId: number) => {
      dismissSession(taskId)
      toast.dismiss(getToastId(taskId))
      renderedIdsRef.current.delete(taskId)
    },
    [dismissSession],
  )

  // 同步上传会话到右下角 Sonner
  useEffect(() => {
    const activeIds = new Set<number>()

    for (const session of Object.values(sessions)) {
      activeIds.add(session.taskId)
      renderedIdsRef.current.add(session.taskId)
      const toastId = getToastId(session.taskId)
      toast.custom(
        () => (
          <UploadProgressToast
            session={session}
            onPause={pauseUpload}
            onResume={resumeUpload}
            onRetry={retryUpload}
            onRetryComplete={retryCompleteUpload}
            onViewDetail={handleViewDetail}
            onDismiss={handleDismiss}
          />
        ),
        {
          id: toastId,
          duration: Infinity,
          dismissible: false,
        },
      )
    }

    for (const renderedId of Array.from(renderedIdsRef.current)) {
      if (!activeIds.has(renderedId)) {
        toast.dismiss(getToastId(renderedId))
        renderedIdsRef.current.delete(renderedId)
      }
    }
  }, [
    sessions,
    pauseUpload,
    resumeUpload,
    retryUpload,
    retryCompleteUpload,
    handleViewDetail,
    handleDismiss,
  ])

  // 存在未完成上传任务时阻止关闭或刷新页面
  const hasBlockingUpload = Object.values(sessions).some((session) =>
    isUnloadBlockingPhase(session.phase),
  )

  useEffect(() => {
    if (!hasBlockingUpload) return

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
  }, [hasBlockingUpload])

  return null
}
