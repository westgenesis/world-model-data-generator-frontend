import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Checkbox, Modal } from 'antd'
import { useState } from 'react'
import type { IngestTaskSummary } from '@/api/ingestion'
import { deleteIngestTask, INGEST_TASKS_QUERY_KEY } from '@/api/ingestion'
import { parseApiError } from '@/lib/http'
import { useIngestUploadStore } from '@/stores/ingest-upload-store'
import { formatIngestError } from '../ingest-error'

/** 删除确认弹窗所需的最小任务字段 */
export type DeletableIngestTask = Pick<
  IngestTaskSummary,
  'id' | 'task_no' | 'name' | 'source_type' | 'status'
>

interface DeleteIngestTaskModalProps {
  /** 待删除任务；为空时关闭弹窗 */
  task: DeletableIngestTask | null
  /** 关闭回调 */
  onClose: () => void
  /** 删除成功回调（如详情页返回列表） */
  onDeleted?: () => void
}

/**
 * 终态接入任务删除二次确认弹窗（接口：DELETE /v1/ingest-tasks/{task_id}?delete_objects=...）
 * - 本地上传任务：独立可选「同时删除已上传的原始数据（不可恢复）」，默认不勾选
 * - 对象存储任务：仅删除平台记录，绝不删除源对象存储桶内文件
 * - 503 对象存储清理失败时保留弹窗并提示重试，任务事务已回滚
 * @param props - 待删除任务与回调
 */
export const DeleteIngestTaskModal = ({ task, onClose, onDeleted }: DeleteIngestTaskModalProps) => {
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const dismissSession = useIngestUploadStore((s) => s.dismissSession)

  const [selection, setSelection] = useState<{ taskId: number; deleteObjects: boolean } | null>(
    null,
  )
  const [errorState, setErrorState] = useState<{ taskId: number; message: string } | null>(null)

  const deleteObjects = task && selection?.taskId === task.id ? selection.deleteObjects : false
  const errorText = task && errorState?.taskId === task.id ? errorState.message : null

  const handleClose = () => {
    setSelection(null)
    setErrorState(null)
    onClose()
  }

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!task) return
      const shouldCleanObjects = task.source_type === 'local_upload' ? deleteObjects : false
      await deleteIngestTask(task.id, shouldCleanObjects)
    },
    onMutate: () => {
      setErrorState(null)
    },
    onSuccess: async () => {
      if (task) {
        dismissSession(task.id)
      }
      message.success('接入任务已删除')
      await queryClient.invalidateQueries({ queryKey: INGEST_TASKS_QUERY_KEY })
      handleClose()
      onDeleted?.()
    },
    onError: (error) => {
      const parsed = parseApiError(error)
      const text = formatIngestError(error, '删除接入任务失败，请稍后重试')
      if (task) {
        setErrorState({ taskId: task.id, message: text })
      }
      if (parsed.code === 'ingest_task_delete_not_allowed' || parsed.status === 409) {
        void queryClient.invalidateQueries({ queryKey: INGEST_TASKS_QUERY_KEY })
      }
    },
  })

  const isLocal = task?.source_type === 'local_upload'

  return (
    <Modal
      open={Boolean(task)}
      title="删除接入任务"
      okText={errorText ? '重试删除' : '确认删除'}
      cancelText="取消"
      okButtonProps={{ danger: true, loading: deleteMutation.isPending }}
      cancelButtonProps={{ disabled: deleteMutation.isPending }}
      mask={{ closable: !deleteMutation.isPending }}
      closable={!deleteMutation.isPending}
      destroyOnHidden
      onOk={() => deleteMutation.mutate()}
      onCancel={() => {
        if (!deleteMutation.isPending) handleClose()
      }}
    >
      {task && (
        <div className="space-y-4 pt-1">
          <div className="text-sm text-fg">
            确定删除接入任务 <strong className="font-semibold text-fg">「{task.name}」</strong>
            （编号 <span className="font-mono text-xs text-fg-2">{task.task_no}</span>）吗？
          </div>

          <div className="text-xs leading-5 text-fg-2">
            删除后该任务及其文件记录、传输采样将被永久移除，操作不可恢复，也不支持通过重试恢复；审计日志将保留删除记录。
          </div>

          {isLocal ? (
            <div className="space-y-2 rounded-lg border border-line bg-sunken/50 p-3">
              <Checkbox
                checked={deleteObjects}
                disabled={deleteMutation.isPending}
                onChange={(event) =>
                  setSelection({ taskId: task.id, deleteObjects: event.target.checked })
                }
              >
                <span className="text-sm font-medium text-fg">
                  同时删除已上传的原始数据（不可恢复）
                </span>
              </Checkbox>
              <div className="ps-6 text-xs text-fg-3">
                {deleteObjects
                  ? '将同步删除已上传至平台存储桶的原始对象；若对象存储暂不可用导致清理失败，任务不会被删除且支持重试。'
                  : '默认不勾选：仅删除平台内任务与文件记录，已上传至平台存储桶的原始对象仍将保留。'}
              </div>
            </div>
          ) : (
            <Alert
              type="info"
              showIcon
              title="对象存储任务仅删除平台内任务与文件记录，绝不会删除源对象存储桶中的原始文件。"
            />
          )}

          {errorText && <Alert type="error" showIcon title={errorText} />}
        </div>
      )}
    </Modal>
  )
}
