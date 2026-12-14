import { Input, Tag } from 'antd'
import { Camera } from 'lucide-react'
import type { TaskRowCaptions } from '@/api/tasks'
import type { TaskCameraKey } from '@/constants/enums'
import { TaskCameraKey as TaskCameraKeyEnum } from '@/constants/enums'
import { countFilledCaptions } from './types'

interface CameraCaptionsEditorProps {
  /** 配置行序号（从 1 开始，用于生成无障碍标签） */
  rowNumber: number
  /** 当前 6 路相机视角英文描述 */
  value: TaskRowCaptions
  /** 是否展示必填校验错误态（用户点击下一步校验未通过后开启） */
  showValidation?: boolean
  /** 单路相机描述变化回调 */
  onChange: (key: TaskCameraKey, text: string) => void
}

/**
 * 6 路固定相机视角英文描述编辑器：每键必填、无默认值，仅描述视角可见内容
 * @param props - 配置行序号、当前描述对象、校验态与变更回调
 */
export const CameraCaptionsEditor = ({
  rowNumber,
  value,
  showValidation = false,
  onChange,
}: CameraCaptionsEditorProps) => {
  const filledCount = countFilledCaptions(value)
  const totalCount = TaskCameraKeyEnum.items.length
  const allFilled = filledCount === totalCount

  return (
    <div className="mt-4 border-t border-line pt-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-fg-2">
          <Camera size={14} strokeWidth={1.75} className="text-fg-3" aria-hidden />
          <span>
            6 路相机视角英文描述 <span className="text-danger">*</span>
          </span>
          <span className="font-normal text-fg-3">
            （请用英文描述各视角可见画面内容，无需重复写入时段、天气与地域）
          </span>
        </div>
        <Tag color={allFilled ? 'success' : showValidation ? 'error' : 'default'} className="me-0">
          已填 {filledCount} / {totalCount}
        </Tag>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {TaskCameraKeyEnum.items.map((camera) => {
          const text = value[camera.value] ?? ''
          const hasError = showValidation && text.trim().length === 0
          const inputId = `row-${rowNumber}-caption-${camera.value}`
          const errorId = `${inputId}-error`

          return (
            <div
              key={camera.value}
              className={`rounded-lg border p-3 transition-colors ${
                hasError ? 'border-danger/60 bg-danger-soft/30' : 'border-line bg-sunken/40'
              }`}
            >
              <label
                htmlFor={inputId}
                className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-xs"
              >
                <span className="font-medium text-fg">
                  {camera.label} <span className="text-danger">*</span>
                </span>
                <span className="font-mono text-[11px] text-fg-3">{camera.value}</span>
              </label>

              <Input.TextArea
                id={inputId}
                aria-label={`配置行 ${rowNumber} ${camera.label}`}
                aria-invalid={hasError || undefined}
                aria-describedby={hasError ? errorId : undefined}
                rows={2}
                autoSize={{ minRows: 2, maxRows: 4 }}
                status={hasError ? 'error' : undefined}
                value={text}
                placeholder="请用英文描述该视角可见的道路、车辆与环境画面"
                onChange={(event) => onChange(camera.value, event.target.value)}
              />

              {hasError && (
                <p id={errorId} className="mt-1 text-xs text-danger">
                  请输入「{camera.label}」视角英文描述
                </p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
