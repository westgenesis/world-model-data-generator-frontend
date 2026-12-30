import { useEffect } from 'react'
import { isUnloadBlockingPhase, useIngestUploadStore } from '@/stores/ingest-upload-store'

/**
 * 全局分片上传运行时守护组件（挂载于 AppLayout）：
 * 当存在未完成上传任务时，通过 `beforeunload` 阻止用户误关闭或刷新浏览器页面。
 * 实时上传进度与控制面板由顶栏 `UploadTransferCenter` 承载。
 */
export const IngestUploadRuntime = () => {
  const hasBlockingUpload = useIngestUploadStore((s) =>
    Object.values(s.sessions).some((session) => isUnloadBlockingPhase(session.phase)),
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
