import { create } from 'zustand'
import type { IngestTaskCreated, IngestTransferStats } from '@/api/ingestion'
import {
  completeFileUpload,
  fetchUploadUrls,
  INGEST_TASKS_QUERY_KEY,
  reportUploadProgress,
} from '@/api/ingestion'
import type { MultipartUploadPhase, MultipartUploadSnapshot } from '@/lib/multipart-upload'
import { MultipartUploadController } from '@/lib/multipart-upload'
import { queryClient } from '@/lib/query-client'

/** 持久化在 sessionStorage 的轻量续传元数据（页面刷新后提示重新选择原文件续传） */
export interface PersistedUploadMeta {
  taskId: number
  taskNo: string
  taskName: string
  projectId: number
  fileId: number
  fileName: string
  declaredSizeBytes: number
  partSizeBytes: number
  partCount: number
}

/** 单个上传会话在前端展示的状态模型 */
export interface UploadSessionView extends PersistedUploadMeta {
  phase: MultipartUploadPhase
  percent: number
  confirmedBytes: number
  loadedBytes: number
  totalBytes: number
  completedPartsCount: number
  speedBytesPerSec: number | null
  remainingSeconds: number | null
  serverTransferStats: IngestTransferStats | null
  errorCode: string | null
  errorMessage: string | null
  updatedAt: number
}

const RESUME_STORAGE_KEY = 'wmdg-ingest-upload-meta'

/** 内存中的上传控制器实例（不放入 Zustand 状态，避免序列化与重渲染） */
const controllers = new Map<number, MultipartUploadController>()

/** 从 sessionStorage 读取未完成上传元数据 */
const loadPersistedMeta = (): Record<number, PersistedUploadMeta> => {
  try {
    const raw = sessionStorage.getItem(RESUME_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, PersistedUploadMeta>
    const result: Record<number, PersistedUploadMeta> = {}
    for (const [key, value] of Object.entries(parsed)) {
      const id = Number(key)
      if (Number.isInteger(id) && value && typeof value.fileId === 'number') {
        result[id] = value
      }
    }
    return result
  } catch {
    return {}
  }
}

/** 写入未完成上传元数据到 sessionStorage */
const savePersistedMeta = (map: Record<number, PersistedUploadMeta>): void => {
  try {
    sessionStorage.setItem(RESUME_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // 忽略无痕模式或配额限制
  }
}

/** 判断某个上传阶段是否应阻止关闭页面 */
export const isUnloadBlockingPhase = (phase: MultipartUploadPhase): boolean =>
  phase === 'uploading' ||
  phase === 'completing' ||
  phase === 'paused' ||
  phase === 'error' ||
  phase === 'complete_failed'

interface IngestUploadState {
  /** 当前浏览器内存中的上传会话（按 taskId 索引） */
  sessions: Record<number, UploadSessionView>
  /** 从 sessionStorage 恢复的未完成任务元数据（刷新后辅助续传） */
  persistedMeta: Record<number, PersistedUploadMeta>
  /** 启动新建本地任务的分片上传 */
  startUpload: (created: IngestTaskCreated, file: File) => void
  /** 页面刷新后重新选择原文件续传 */
  resumeWithFile: (meta: PersistedUploadMeta, file: File) => void
  /** 暂停上传 */
  pauseUpload: (taskId: number) => void
  /** 继续上传 */
  resumeUpload: (taskId: number) => void
  /** 重试上传 */
  retryUpload: (taskId: number) => void
  /** 仅重试完成上传接口 */
  retryCompleteUpload: (taskId: number) => void
  /** 关闭某个非上传中的进度卡片 */
  dismissSession: (taskId: number) => void
  /** 清理所有会话（测试或登出时使用） */
  clearAll: () => void
}

/**
 * 内部通用启动逻辑：创建 MultipartUploadController 并绑定状态同步与缓存失效
 */
const launchController = (
  meta: PersistedUploadMeta,
  file: File,
  firstPartUrl: string | null,
  firstPartUrlExpiresAt: string | null,
  set: (fn: (state: IngestUploadState) => Partial<IngestUploadState>) => void,
  get: () => IngestUploadState,
): void => {
  // 若已有旧控制器先暂停，防止并发写同一任务
  controllers.get(meta.taskId)?.pause()

  const nextPersisted = { ...get().persistedMeta, [meta.taskId]: meta }
  savePersistedMeta(nextPersisted)
  set(() => ({ persistedMeta: nextPersisted }))

  let lastNotifiedPhase: MultipartUploadPhase | null = null

  const applySnapshot = (snapshot: MultipartUploadSnapshot) => {
    const view: UploadSessionView = {
      ...meta,
      phase: snapshot.phase,
      percent: snapshot.percent,
      confirmedBytes: snapshot.confirmedBytes,
      loadedBytes: snapshot.loadedBytes,
      totalBytes: snapshot.totalBytes,
      completedPartsCount: snapshot.completedPartsCount,
      speedBytesPerSec: snapshot.speedBytesPerSec,
      remainingSeconds: snapshot.remainingSeconds,
      serverTransferStats: snapshot.serverTransferStats,
      errorCode: snapshot.errorCode,
      errorMessage: snapshot.errorMessage,
      updatedAt: Date.now(),
    }

    set((state) => ({
      sessions: {
        ...state.sessions,
        [meta.taskId]: view,
      },
    }))

    // 进入终态（verifying / fatal_failed）后移除续传元数据并刷新任务查询
    if (
      (snapshot.phase === 'verifying' || snapshot.phase === 'fatal_failed') &&
      lastNotifiedPhase !== snapshot.phase
    ) {
      const updatedPersisted = { ...get().persistedMeta }
      delete updatedPersisted[meta.taskId]
      savePersistedMeta(updatedPersisted)
      set(() => ({ persistedMeta: updatedPersisted }))
      void queryClient.invalidateQueries({ queryKey: INGEST_TASKS_QUERY_KEY })
    }

    lastNotifiedPhase = snapshot.phase
  }

  const controller = new MultipartUploadController({
    file,
    taskId: meta.taskId,
    fileId: meta.fileId,
    partSizeBytes: meta.partSizeBytes,
    partCount: meta.partCount,
    firstPartUrl,
    firstPartUrlExpiresAt,
    fetchPartUrls: (partNumbers) => fetchUploadUrls(meta.taskId, meta.fileId, partNumbers),
    reportProgress: (uploadedBytes) =>
      reportUploadProgress(meta.taskId, meta.fileId, uploadedBytes),
    completeUpload: () => completeFileUpload(meta.taskId, meta.fileId),
    onSnapshot: applySnapshot,
  })

  controllers.set(meta.taskId, controller)
  applySnapshot(controller.getSnapshot())
  void controller.start()
}

/** 全局数据接入分片上传状态管理 */
export const useIngestUploadStore = create<IngestUploadState>()((set, get) => ({
  sessions: {},
  persistedMeta: loadPersistedMeta(),

  startUpload: (created, file) => {
    if (!created.upload) return
    const meta: PersistedUploadMeta = {
      taskId: created.id,
      taskNo: created.task_no,
      taskName: created.name,
      projectId: created.project_id,
      fileId: created.upload.file_id,
      fileName: file.name,
      declaredSizeBytes: file.size,
      partSizeBytes: created.upload.part_size_bytes,
      partCount: created.upload.part_count,
    }
    launchController(
      meta,
      file,
      created.upload.first_part_url,
      created.upload.url_expires_at,
      set,
      get,
    )
  },

  resumeWithFile: (meta, file) => {
    launchController(meta, file, null, null, set, get)
  },

  pauseUpload: (taskId) => {
    controllers.get(taskId)?.pause()
  },

  resumeUpload: (taskId) => {
    void controllers.get(taskId)?.resume()
  },

  retryUpload: (taskId) => {
    void controllers.get(taskId)?.retry()
  },

  retryCompleteUpload: (taskId) => {
    void controllers.get(taskId)?.retryComplete()
  },

  dismissSession: (taskId) => {
    const current = get().sessions[taskId]
    if (current && (current.phase === 'uploading' || current.phase === 'completing')) {
      return
    }
    controllers.delete(taskId)
    set((state) => {
      const nextSessions = { ...state.sessions }
      delete nextSessions[taskId]
      return { sessions: nextSessions }
    })
  },

  clearAll: () => {
    for (const controller of controllers.values()) {
      controller.pause()
    }
    controllers.clear()
    savePersistedMeta({})
    set({ sessions: {}, persistedMeta: {} })
  },
}))
