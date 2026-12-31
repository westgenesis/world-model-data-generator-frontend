import { parseApiError } from '@/lib/http'

/** 判断是否为普通对象 */
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * 解析存储源删除接口的业务错误提示（对照对接文档第 8 节）
 * @param error - 捕获到的错误
 * @param fallback - 兜底错误文案
 * @returns 可读中文错误提示
 */
export const formatStorageSourceDeleteError = (
  error: unknown,
  fallback = '删除存储源失败，请稍后重试',
): string => {
  const { code, status, message, details } = parseApiError(error, fallback)

  if (code === 'permission_denied' || status === 403) {
    return message || '无删除存储源权限，请联系管理员'
  }

  switch (code) {
    case 'storage_source_default_cannot_delete':
      return '当前存储源为平台默认源，请先切换默认存储源后再删除'
    case 'storage_source_must_be_disabled':
      return '该存储源仍处于启用状态，请先停用后再删除'
    case 'storage_source_in_use': {
      const taskRefs =
        isRecord(details) && typeof details.task_references === 'number'
          ? details.task_references
          : null
      const fileRefs =
        isRecord(details) && typeof details.file_references === 'number'
          ? details.file_references
          : null
      if (taskRefs !== null || fileRefs !== null) {
        const parts: string[] = []
        if (taskRefs !== null) parts.push(`接入任务 ${taskRefs} 条`)
        if (fileRefs !== null) parts.push(`文件记录 ${fileRefs} 条`)
        return `该存储源仍被引用（${parts.join('、')}），暂不可删除`
      }
      return message || '该存储源仍被接入任务或文件引用，暂不可删除'
    }
    case 'storage_source_not_found':
      return '存储源不存在或已被删除'
    default:
      return message || fallback
  }
}
