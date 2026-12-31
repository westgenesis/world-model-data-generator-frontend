import { Alert, Button } from 'antd'
import { FileArchive, ShieldCheck, Trash2, UploadCloud } from 'lucide-react'
import type { DragEvent } from 'react'
import { useRef, useState } from 'react'
import type { IngestRuleFields } from '@/api/ingest-rules'
import { formatBytes } from '@/lib/format'
import { hasDirectoryInDrop, validateLocalUploadFile } from '../ingest-helpers'

interface LocalUploadFormSectionProps {
  /** 当前所选项目的生效规则或平台默认值（用于包大小预校验与提示） */
  rule?: IngestRuleFields
  /** 规则是否正在加载 */
  ruleLoading: boolean
  /** 当前已选择的本地数据包文件 */
  selectedFile: File | null
  /** 外部校验错误（如超限或拖拽了目录） */
  fileError: string | null
  /** 文件选择变更回调 */
  onFileSelect: (file: File | null, error: string | null) => void
}

/**
 * 本地上传表单区：单文件选择/拖拽、目录拦截、文件名与项目规则包上限实时预校验
 * （对接文档 4.2：本地上传不显示存储源选择，仅支持单个数据包文件）
 * @param props - 规则、当前文件与回调
 */
export const LocalUploadFormSection = ({
  rule,
  ruleLoading,
  selectedFile,
  fileError,
  onFileSelect,
}: LocalUploadFormSectionProps) => {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const handleCandidateFile = (file: File | null) => {
    if (!file) {
      onFileSelect(null, null)
      return
    }
    const error = validateLocalUploadFile(file, rule?.package_max_bytes)
    onFileSelect(file, error)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)

    if (hasDirectoryInDrop(event.dataTransfer)) {
      onFileSelect(null, '本地上传仅支持单个数据包文件，请先将目录打包为单个文件后再上传')
      return
    }

    const files = event.dataTransfer.files
    if (!files || files.length === 0) return
    if (files.length > 1) {
      onFileSelect(null, '单次仅支持上传 1 个数据包文件，请重新选择单个文件')
      return
    }
    handleCandidateFile(files[0] ?? null)
  }

  return (
    <div className="mt-2 space-y-4 sm:col-span-2">
      {/* 项目接入规则摘要 */}
      {rule && (
        <div className="rounded-xl border border-line bg-sunken/50 px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5 font-medium text-fg">
              <ShieldCheck size={14} strokeWidth={1.75} className="text-primary" />
              当前项目接入规则
            </span>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-fg-2 tabular-nums">
              <span>
                单包上限{' '}
                <strong className="font-semibold text-fg">
                  {formatBytes(rule.package_max_bytes)}
                </strong>
              </span>
              <span className="text-line-strong">|</span>
              <span>
                单文件上限{' '}
                <strong className="font-semibold text-fg">
                  {formatBytes(rule.file_max_bytes)}
                </strong>
              </span>
            </div>
          </div>

          {rule.allowed_formats.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-line/70 pt-2">
              <span className="me-0.5 text-fg-3">允许格式</span>
              {rule.allowed_formats.map((fmt) => (
                <span
                  key={fmt}
                  className="rounded bg-card px-1.5 py-0.5 font-mono text-[11px] font-medium text-fg-2 uppercase ring-1 ring-line"
                >
                  {fmt}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 文件选择区 */}
      <div>
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-medium text-fg">
            <span className="me-1 text-danger">*</span>选择数据包文件
          </span>
          <span className="text-xs text-fg-3">
            {ruleLoading ? '正在加载项目规则…' : '支持大文件分片直传，仅限单个文件'}
          </span>
        </div>

        <input
          ref={inputRef}
          type="file"
          aria-label="选择本地数据包文件"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0] ?? null
            handleCandidateFile(file)
            // 清空 value 以便重选同名文件
            event.target.value = ''
          }}
        />

        {!selectedFile ? (
          <div
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                inputRef.current?.click()
              }
            }}
            onDragOver={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`group flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-6 py-8 text-center transition-all ${
              dragging
                ? 'border-primary bg-primary-soft'
                : 'border-line-strong bg-sunken/50 hover:border-primary hover:bg-primary-soft/35'
            }`}
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary-soft text-primary transition-transform group-hover:scale-105">
              <UploadCloud size={22} strokeWidth={1.75} />
            </div>
            <p className="mt-3 text-sm font-medium text-fg">点击选择或拖拽单个数据包文件到此处</p>
            <p className="mt-1 text-xs text-fg-3">
              不支持直接上传目录；所有文件统一使用服务端分片会话直传对象存储
            </p>
          </div>
        ) : (
          <div
            className={`flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-card ${
              fileError ? 'border-danger/50' : 'border-line'
            }`}
          >
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                fileError ? 'bg-danger-soft text-danger' : 'bg-primary-soft text-primary'
              }`}
            >
              <FileArchive size={20} strokeWidth={1.75} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-fg" title={selectedFile.name}>
                {selectedFile.name}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-fg-2 tabular-nums">
                <span>大小：{formatBytes(selectedFile.size)}</span>
                {rule && (
                  <>
                    <span className="text-fg-3">·</span>
                    <span className={fileError ? 'text-danger' : 'text-fg-3'}>
                      单包上限 {formatBytes(rule.package_max_bytes)}
                    </span>
                  </>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button size="small" onClick={() => inputRef.current?.click()}>
                更换文件
              </Button>
              <Button
                size="small"
                type="text"
                danger
                aria-label="移除所选文件"
                icon={<Trash2 size={15} strokeWidth={1.75} />}
                onClick={() => onFileSelect(null, null)}
              />
            </div>
          </div>
        )}
      </div>

      {fileError && <Alert type="error" showIcon title={fileError} />}
    </div>
  )
}
