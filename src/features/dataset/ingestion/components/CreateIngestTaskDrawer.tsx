import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { App, Button, Drawer, Form, Input, Select } from 'antd'
import { CloudDownload, UploadCloud } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { ingestRuleQueryOptions } from '@/api/ingest-rules'
import {
  createLocalIngestTask,
  createObjectIngestTask,
  INGEST_TASKS_QUERY_KEY,
  ingestTaskBaseFormSchema,
  toLocalIngestCreateInput,
  toObjectIngestCreateInput,
} from '@/api/ingestion'
import { projectOptionsQueryOptions } from '@/api/projects'
import { STORAGE_SOURCES_QUERY_KEY } from '@/api/storage-sources'
import type { IngestSourceType } from '@/constants/enums'
import { zodRule } from '@/lib/form'
import { parseApiError } from '@/lib/http'
import { useAppStore } from '@/stores/app-store'
import { useIngestUploadStore } from '@/stores/ingest-upload-store'
import { formatIngestError } from '../ingest-error'
import { deriveTaskNameFromFile, validateLocalUploadFile } from '../ingest-helpers'
import { LocalUploadFormSection } from './LocalUploadFormSection'
import { ObjectStorageFormSection } from './ObjectStorageFormSection'

interface CreateIngestTaskDrawerProps {
  /** 是否打开 */
  open: boolean
  /** 关闭回调 */
  onClose: () => void
  /** 默认预选的项目 ID（可选） */
  defaultProjectId?: number
}

/** 抽屉表单字段集合 */
interface CreateIngestFormValues {
  project_id?: number
  name?: string
  description?: string
  source_storage_source_id?: number
  source_bucket?: string
  source_prefix?: string
  file_filters?: string[]
  concurrency_channels?: number
}

/**
 * 新建数据接入任务抽屉：支持「本地上传」与「对象存储拉取」两种接入来源
 * @param props - 抽屉开关、关闭回调与默认项目
 */
export const CreateIngestTaskDrawer = ({
  open,
  onClose,
  defaultProjectId,
}: CreateIngestTaskDrawerProps) => {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const startUpload = useIngestUploadStore((s) => s.startUpload)
  const globalProjectId = useAppStore((s) => s.currentProjectId)

  const [form] = Form.useForm<CreateIngestFormValues>()
  const [sourceType, setSourceType] = useState<IngestSourceType>('local_upload')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)

  const { data: projects = [], isPending: projectsLoading } = useQuery(projectOptionsQueryOptions)

  const initialProjectId = useMemo(() => {
    const candidate = defaultProjectId ?? (Number(globalProjectId) || undefined)
    if (candidate && projects.some((p) => p.id === candidate && !p.archived)) {
      return candidate
    }
    return projects.find((p) => !p.archived)?.id
  }, [defaultProjectId, globalProjectId, projects])

  const watchedProjectId = Form.useWatch('project_id', form)
  const activeProjectId = watchedProjectId ?? initialProjectId

  // 选中项目后读取接入规则，用于本地上传包大小预校验（项目未配置规则时回退平台默认值）
  const { data: ruleRes, isFetching: ruleLoading } = useQuery(
    ingestRuleQueryOptions(activeProjectId, open && sourceType === 'local_upload'),
  )
  const activeRule = ruleRes?.rule ?? ruleRes?.defaults

  // 打开抽屉时初始化默认值
  useEffect(() => {
    if (!open) return
    form.resetFields()
    form.setFieldsValue({
      project_id: initialProjectId,
      concurrency_channels: 8,
    })
  }, [open, initialProjectId, form])

  // 切换项目或规则加载完成时重新校验已选文件是否超限
  const resolvedFileError = useMemo(() => {
    if (fileError) return fileError
    if (!selectedFile) return null
    return validateLocalUploadFile(selectedFile, activeRule?.package_max_bytes)
  }, [fileError, selectedFile, activeRule?.package_max_bytes])

  const handleClose = () => {
    setSelectedFile(null)
    setFileError(null)
    setSourceType('local_upload')
    onClose()
  }

  const createMutation = useMutation({
    mutationFn: async (values: CreateIngestFormValues) => {
      if (sourceType === 'local_upload') {
        if (!selectedFile) {
          setFileError('请选择一个本地数据包文件')
          throw new Error('__LOCAL_FILE_MISSING__')
        }
        const checkError = validateLocalUploadFile(selectedFile, activeRule?.package_max_bytes)
        if (checkError) {
          setFileError(checkError)
          throw new Error('__LOCAL_FILE_INVALID__')
        }
        const payload = toLocalIngestCreateInput({
          project_id: values.project_id!,
          name: values.name!,
          description: values.description,
          original_filename: selectedFile.name,
          declared_size_bytes: selectedFile.size,
        })
        const created = await createLocalIngestTask(payload)
        return { created, file: selectedFile }
      }

      const payload = toObjectIngestCreateInput({
        project_id: values.project_id!,
        name: values.name!,
        description: values.description,
        source_storage_source_id: values.source_storage_source_id!,
        source_bucket: values.source_bucket!,
        source_prefix: values.source_prefix,
        file_filters: values.file_filters,
        concurrency_channels: values.concurrency_channels,
      })
      const created = await createObjectIngestTask(payload)
      return { created, file: null }
    },
    onSuccess: async ({ created, file }) => {
      await queryClient.invalidateQueries({ queryKey: INGEST_TASKS_QUERY_KEY })

      if (file && created.upload) {
        startUpload(created, file)
        message.info('已创建接入任务并开始分片上传，可在顶栏「上传任务」查看实时进度')
      } else {
        message.success('对象存储拉取任务已创建，当前处于待处理状态')
      }

      handleClose()
      void navigate({
        to: '/dataset/ingestion/$taskId',
        params: { taskId: String(created.id) },
      })
    },
    onError: (error) => {
      if (
        error instanceof Error &&
        (error.message === '__LOCAL_FILE_MISSING__' || error.message === '__LOCAL_FILE_INVALID__')
      ) {
        return
      }
      const parsed = parseApiError(error)
      if (parsed.code === 'storage_source_not_found') {
        void queryClient.invalidateQueries({ queryKey: STORAGE_SOURCES_QUERY_KEY })
      }
      message.error(formatIngestError(error, '创建接入任务失败'))
    },
  })

  const handleFileSelect = (file: File | null, error: string | null) => {
    setSelectedFile(file)
    setFileError(error)
    if (file && !error) {
      const currentName = (form.getFieldValue('name') as string | undefined)?.trim()
      if (!currentName) {
        form.setFieldValue('name', deriveTaskNameFromFile(file.name))
      }
    }
  }

  return (
    <Drawer
      open={open}
      title="新建接入任务"
      onClose={handleClose}
      size={680}
      destroyOnHidden
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-fg-3">
            {sourceType === 'local_upload'
              ? '提交后将按服务端分片会话自动直传，可在顶栏「上传任务」查看进度'
              : '提交后任务初始为「待处理」，文件拉取由后端异步执行'}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <Button onClick={handleClose}>取消</Button>
            <Button
              type="primary"
              loading={createMutation.isPending}
              disabled={sourceType === 'local_upload' && Boolean(resolvedFileError)}
              onClick={() => form.submit()}
            >
              {sourceType === 'local_upload' ? '开始上传' : '创建任务'}
            </Button>
          </div>
        </div>
      }
    >
      {/* 接入来源切换 */}
      <div className="mb-5 grid grid-cols-2 gap-3" role="radiogroup" aria-label="接入来源">
        <button
          type="button"
          role="radio"
          aria-checked={sourceType === 'local_upload'}
          onClick={() => setSourceType('local_upload')}
          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
            sourceType === 'local_upload'
              ? 'border-primary bg-primary-soft/60'
              : 'border-line bg-card hover:border-line-strong'
          }`}
        >
          <UploadCloud size={20} strokeWidth={1.75} className="mt-0.5 shrink-0 text-primary" />
          <div>
            <div className="text-sm font-medium text-fg">本地上传</div>
            <div className="mt-0.5 text-xs text-fg-2">
              选择单个数据包文件，按服务端会话分片直传对象存储
            </div>
          </div>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={sourceType === 'object_storage'}
          onClick={() => setSourceType('object_storage')}
          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
            sourceType === 'object_storage'
              ? 'border-primary bg-primary-soft/60'
              : 'border-line bg-card hover:border-line-strong'
          }`}
        >
          <CloudDownload size={20} strokeWidth={1.75} className="mt-0.5 shrink-0 text-purple" />
          <div>
            <div className="text-sm font-medium text-fg">对象存储</div>
            <div className="mt-0.5 text-xs text-fg-2">
              从已接入的平台存储源指定桶与前缀拉取数据，支持先预览
            </div>
          </div>
        </button>
      </div>

      <Form<CreateIngestFormValues>
        form={form}
        layout="vertical"
        onFinish={(values) => createMutation.mutate(values)}
        className="grid grid-cols-1 gap-x-4 sm:grid-cols-2"
      >
        <Form.Item
          name="project_id"
          label="所属项目"
          required
          rules={[zodRule(ingestTaskBaseFormSchema.shape.project_id)]}
        >
          <Select
            placeholder="请选择项目"
            loading={projectsLoading}
            showSearch={{ optionFilterProp: 'label' }}
            options={projects.map((project) => ({
              value: project.id,
              label: project.archived ? `${project.name}（已归档）` : project.name,
              disabled: project.archived,
            }))}
          />
        </Form.Item>

        <Form.Item
          name="name"
          label="任务名称"
          required
          rules={[zodRule(ingestTaskBaseFormSchema.shape.name)]}
        >
          <Input placeholder="例如 场景包-20261229" maxLength={64} />
        </Form.Item>

        <Form.Item
          name="description"
          label="任务描述"
          className="sm:col-span-2"
          rules={[zodRule(ingestTaskBaseFormSchema.shape.description)]}
        >
          <Input.TextArea
            rows={2}
            placeholder="选填，不超过 512 个字符"
            maxLength={512}
            showCount
          />
        </Form.Item>

        {sourceType === 'local_upload' ? (
          <LocalUploadFormSection
            rule={activeRule}
            ruleLoading={ruleLoading}
            selectedFile={selectedFile}
            fileError={resolvedFileError}
            onFileSelect={handleFileSelect}
          />
        ) : (
          <ObjectStorageFormSection form={form} />
        )}
      </Form>
    </Drawer>
  )
}
