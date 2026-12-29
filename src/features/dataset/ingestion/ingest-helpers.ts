import { formatBytes } from '@/lib/format'

/** 存储容量输入单位 */
export type ByteUnit = 'MB' | 'GB' | 'TB'

/** 字节单位换算基数（1024 进制） */
export const BYTE_UNIT_FACTOR: Record<ByteUnit, number> = {
  MB: 1024 ** 2,
  GB: 1024 ** 3,
  TB: 1024 ** 4,
}

/** 单位下拉选项 */
export const BYTE_UNIT_OPTIONS: { label: ByteUnit; value: ByteUnit }[] = [
  { label: 'MB', value: 'MB' },
  { label: 'GB', value: 'GB' },
  { label: 'TB', value: 'TB' },
]

/**
 * 将字节数拆分为友好展示的数值与单位（优先取能整除的最大单位）
 * @param bytes - 字节数
 * @returns `{ value, unit }`
 */
export const bytesToUnitValue = (bytes: number): { value: number; unit: ByteUnit } => {
  if (bytes >= BYTE_UNIT_FACTOR.TB && bytes % BYTE_UNIT_FACTOR.TB === 0) {
    return { value: bytes / BYTE_UNIT_FACTOR.TB, unit: 'TB' }
  }
  if (bytes >= BYTE_UNIT_FACTOR.GB && bytes % BYTE_UNIT_FACTOR.GB === 0) {
    return { value: bytes / BYTE_UNIT_FACTOR.GB, unit: 'GB' }
  }
  if (bytes >= BYTE_UNIT_FACTOR.MB) {
    return { value: Math.round((bytes / BYTE_UNIT_FACTOR.MB) * 100) / 100, unit: 'MB' }
  }
  return { value: Math.max(1, Math.round(bytes / BYTE_UNIT_FACTOR.MB)), unit: 'MB' }
}

/**
 * 将表单中的数值与单位换算为整数字节数
 * @param value - 数值
 * @param unit - 单位
 * @returns 整数字节数
 */
export const unitValueToBytes = (value: number, unit: ByteUnit): number =>
  Math.round(value * BYTE_UNIT_FACTOR[unit])

/** 控制字符与路径分隔符正则（对接文档 4.2：original_filename 不能包含 /、\、控制字符） */
// eslint-disable-next-line no-control-regex
const INVALID_FILENAME_RE = /[/\\\x00-\x1f\x7f]/

/**
 * 校验本地上传数据包文件名与大小是否合法
 * @param file - 浏览器选择的文件
 * @param packageMaxBytes - 项目规则单包上限（字节），未加载完成时可不传
 * @returns 校验不通过返回错误原因，通过返回 null
 */
export const validateLocalUploadFile = (file: File, packageMaxBytes?: number): string | null => {
  if (!file.name || INVALID_FILENAME_RE.test(file.name)) {
    return '文件名不能包含 /、\\ 或控制字符'
  }
  if (file.size <= 0) {
    return '所选文件为空或为目录，请选择打包后的单个非空数据包文件'
  }
  if (packageMaxBytes !== undefined && file.size > packageMaxBytes) {
    return `文件大小（${formatBytes(file.size)}）超过当前项目单包上限（${formatBytes(packageMaxBytes)}），请压缩拆分或先调整接入规则`
  }
  return null
}

/**
 * 检测拖拽事件中是否包含目录（本地上传仅支持单个数据包文件）
 * @param dataTransfer - 拖拽事件的 DataTransfer 对象
 * @returns 是否包含目录
 */
export const hasDirectoryInDrop = (dataTransfer: DataTransfer | null | undefined): boolean => {
  if (!dataTransfer?.items) return false
  for (const item of Array.from(dataTransfer.items)) {
    const webkitEntry = (
      item as DataTransferItem & { webkitGetAsEntry?: () => { isDirectory?: boolean } | null }
    ).webkitGetAsEntry?.()
    if (webkitEntry?.isDirectory) return true
  }
  return false
}

/**
 * 根据文件名生成默认任务名称（去掉过长部分，不超过 64 字符）
 * @param fileName - 原始文件名
 * @returns 建议的任务名称
 */
export const deriveTaskNameFromFile = (fileName: string): string => {
  const withoutExt = fileName.replace(/\.[^.]+$/, '').trim()
  const base = withoutExt || fileName.trim()
  return base.slice(0, 64)
}
