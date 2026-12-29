import dayjs from 'dayjs'

/** 空值占位符 */
export const EMPTY_TEXT = '—'

/**
 * 格式化时间
 * @param value - ISO 时间字符串
 * @param pattern - dayjs 格式，默认 `YYYY-MM-DD HH:mm`
 * @returns 格式化后的时间；空值返回占位符
 */
export const formatDateTime = (
  value: string | null | undefined,
  pattern = 'YYYY-MM-DD HH:mm',
): string => (value ? dayjs(value).format(pattern) : EMPTY_TEXT)

/**
 * 格式化日期（YYYY-MM-DD）
 * @param value - ISO 时间字符串
 * @returns 格式化后的日期；空值返回占位符
 */
export const formatDate = (value: string | null | undefined): string =>
  formatDateTime(value, 'YYYY-MM-DD')

/**
 * 格式化数字（千分位）
 * @param value - 数值
 * @param fractionDigits - 最多保留的小数位数，默认 0
 * @returns 格式化后的数字；空值返回占位符
 */
export const formatNumber = (value: number | null | undefined, fractionDigits = 0): string =>
  value === null || value === undefined
    ? EMPTY_TEXT
    : value.toLocaleString('zh-CN', { maximumFractionDigits: fractionDigits })

/**
 * 格式化带符号的百分比
 * @param ratio - 小数比例，如 0.18
 * @returns 如 `+18%`、`-4%`；空值返回占位符
 */
export const formatSignedPercent = (ratio: number | null | undefined): string => {
  if (ratio === null || ratio === undefined) return EMPTY_TEXT
  const percent = Math.round(ratio * 100)
  return `${percent > 0 ? '+' : ''}${percent}%`
}

/**
 * 计算占比百分比（0–100，向下取整，超出参考值时封顶 100）
 * @param used - 已用量
 * @param total - 参考值
 * @returns 百分比
 */
export const toPercent = (used: number, total: number): number =>
  total > 0 ? Math.min(100, Math.floor((used / total) * 100)) : 0

/** 字节单位，按 1024 进制向上换算 */
const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'] as const

/**
 * 格式化字节数
 * @param bytes - 字节数
 * @returns 如 `512 B`、`2.4 GB`；空值返回占位符
 */
export const formatBytes = (bytes: number | null | undefined): string => {
  if (bytes === null || bytes === undefined) return EMPTY_TEXT
  if (bytes < 1024) return `${bytes} B`
  let value = bytes
  let unitIndex = 0
  while (value >= 1024 && unitIndex < BYTE_UNITS.length - 1) {
    value /= 1024
    unitIndex += 1
  }
  return `${formatNumber(value, value >= 100 ? 0 : 1)} ${BYTE_UNITS[unitIndex]}`
}

/**
 * 格式化传输速率（字节/秒 → 如 `12.5 MB/s`）
 * @param bytesPerSecond - 每秒字节数
 * @returns 格式化后的速率；空值或非法值返回占位符
 */
export const formatSpeed = (bytesPerSecond: number | null | undefined): string => {
  if (
    bytesPerSecond === null ||
    bytesPerSecond === undefined ||
    !Number.isFinite(bytesPerSecond) ||
    bytesPerSecond < 0
  ) {
    return EMPTY_TEXT
  }
  return `${formatBytes(Math.round(bytesPerSecond))}/s`
}

/**
 * 格式化时长（秒 → MM:SS 或 HH:MM:SS）
 * @param seconds - 时长（秒）
 * @returns 如 `02:47`、`01:05:12`；空值或负数返回占位符
 */
export const formatDuration = (seconds: number | null | undefined): string => {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return EMPTY_TEXT
  }
  const total = Math.round(seconds)
  const hrs = Math.floor(total / 3600)
  const mins = Math.floor((total % 3600) / 60)
  const secs = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`
}
