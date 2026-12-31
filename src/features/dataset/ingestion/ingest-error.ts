import { IngestTaskStatus } from '@/constants/enums'
import { formatBytes } from '@/lib/format'
import { parseApiError } from '@/lib/http'

/** 422 校验错误明细项 */
interface ValidationDetailItem {
  loc?: unknown[]
  msg?: string
}

/**
 * 判断对象是否为普通记录
 * @param value - 待判定值
 * @returns 是否为非空对象
 */
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * 从 422 `validation_error` 的 details 中提取可读字段校验文案
 * @param details - 后端返回的 details
 * @returns 拼接后的可读错误文案；无明细时返回 null
 */
export const extractValidationErrorText = (details: unknown): string | null => {
  if (!Array.isArray(details) || details.length === 0) return null
  const messages = details
    .map((item) => {
      const entry = item as ValidationDetailItem
      const field = Array.isArray(entry.loc) ? entry.loc.at(-1) : undefined
      const msg = typeof entry.msg === 'string' ? entry.msg : ''
      if (!msg) return null
      return field ? `${String(field)}: ${msg}` : msg
    })
    .filter((text): text is string => Boolean(text))

  return messages.length > 0 ? messages.join('；') : null
}

/**
 * 将数据接入相关接口错误映射为清晰可读的中文提示（对照对接文档第 9 节）
 * @param error - 捕获到的错误
 * @param fallback - 兜底提示文案
 * @returns 面向用户的提示文案
 */
export const formatIngestError = (error: unknown, fallback = '操作失败，请稍后重试'): string => {
  const parsed = parseApiError(error, fallback)
  const { code, status, message, details } = parsed

  if (code === 'permission_denied' || status === 403) {
    return message || '无操作权限，请联系项目负责人或管理员'
  }

  if (code === 'validation_error' || status === 422) {
    const detailText = extractValidationErrorText(details)
    return detailText ? `参数校验失败：${detailText}` : message || '表单参数校验失败，请检查输入'
  }

  switch (code) {
    case 'ingest_task_package_size_exceeded': {
      const limit =
        isRecord(details) && typeof details.package_max_bytes === 'number'
          ? formatBytes(details.package_max_bytes)
          : null
      return limit
        ? `所选文件超过当前项目数据包大小上限（${limit}），请压缩拆分或先调整接入规则`
        : '所选文件超过当前项目数据包大小上限，请压缩拆分或先调整接入规则'
    }
    case 'storage_source_default_missing':
      return '暂无可用上传存储，请联系管理员配置平台默认存储源'
    case 'storage_source_not_found':
      return '所选存储源不存在，请刷新存储源列表后重试'
    case 'storage_source_disabled':
      return '所选存储源已被停用，请切换可用存储源或联系管理员启用'
    case 'storage_source_not_ready':
      return '所选存储源未通过连通性测试，请先在存储源管理页完成连通性测试'
    case 'storage_source_not_writable':
      return '平台默认存储源不可写，请联系管理员检查存储源凭据配置'
    case 'ingest_rule_version_conflict':
      return '规则已被他人更新，已为您刷新最新配置，请确认后重新保存'
    case 'ingest_task_not_found':
      return '接入任务不存在或无权限查看'
    case 'ingest_file_not_found':
      return '文件记录不存在，请刷新文件列表'
    case 'ingest_file_not_ready':
      return '文件尚未处理完成，暂不可下载'
    case 'ingest_file_object_not_found':
      return '文件对象不存在或已被删除，已刷新文件列表'
    case 'ingest_upload_incomplete': {
      const received =
        isRecord(details) && typeof details.received_parts === 'number'
          ? details.received_parts
          : Array.isArray(isRecord(details) ? details.received_parts : null)
            ? (details as { received_parts: unknown[] }).received_parts.length
            : null
      const expected =
        isRecord(details) && typeof details.expected_parts === 'number'
          ? details.expected_parts
          : Array.isArray(isRecord(details) ? details.expected_parts : null)
            ? (details as { expected_parts: unknown[] }).expected_parts.length
            : null
      if (received !== null && expected !== null) {
        return `分片尚未传完（已收 ${received} / 共 ${expected} 片），请补传缺失分片后重试`
      }
      return '分片尚未上传完整，请继续上传缺失分片后重试'
    }
    case 'ingest_upload_part_size_mismatch': {
      const partNo =
        isRecord(details) && typeof details.part_number === 'number' ? details.part_number : null
      return partNo
        ? `第 ${partNo} 分片大小与规则不符，请重传该分片后重新完成`
        : '存在分片大小不符，请重传异常分片后重新完成'
    }
    case 'ingest_file_size_mismatch':
      return '合并后的文件实际大小与声明大小不一致，任务已失败，请核对文件后重新创建任务'
    case 'ingest_file_upload_not_active':
    case 'ingest_file_upload_failed':
      return '上传会话已失效或任务已失败，请刷新任务详情并重新创建任务'
    case 'ingest_upload_progress_exceeds_declared':
      return '上传进度上报异常，已停止上报'
    case 'ingest_task_retry_not_allowed':
      return message || '当前任务不是检测失败状态或缺少可复用的原始文件，暂不支持重试检测'
    case 'ingest_task_retry_in_progress':
      return message || '上一轮检测作业仍在收尾中，请稍后刷新详情后再试'
    case 'ingest_task_delete_not_allowed': {
      const rawStatus =
        isRecord(details) && typeof details.status === 'string' ? details.status : null
      const statusLabel = rawStatus
        ? IngestTaskStatus.getLabel(rawStatus as IngestTaskStatus)
        : null
      return statusLabel
        ? `任务当前处于「${statusLabel}」状态，仅已完成或失败的任务可删除`
        : message || '任务仍在处理中，仅已完成或失败的任务可删除'
    }
    case 'ingest_task_delete_storage_failed':
      return message || '清理已上传的原始对象失败，任务尚未删除，请稍后重试'
    default:
      break
  }

  if (code) {
    if (code.endsWith('_auth_failed')) {
      return message || '对象存储鉴权失败，请检查存储源凭据或桶策略配置'
    }
    if (code.endsWith('_not_found')) {
      return message || '对象存储桶或路径不存在，请检查存储源与路径配置'
    }
    if (code.endsWith('_unavailable')) {
      return message || '对象存储服务暂不可用，请稍后重试'
    }
    if (code.startsWith('ingest_task_storage_usage_')) {
      return message || '存储容量统计失败，请稍后重试'
    }
    if (code.startsWith('ingest_task_preview_')) {
      return message || '预览失败，请检查存储源、桶名与路径配置后重试'
    }
    if (code.startsWith('ingest_upload_') || code.startsWith('ingest_file_download_')) {
      return message || '对象存储操作失败，请稍后重试'
    }
  }

  return message || fallback
}
