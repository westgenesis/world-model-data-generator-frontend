import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Button, Form, Steps } from 'antd'
import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import type { Dataset } from '@/api/datasets'
import { projectOptionsQueryOptions } from '@/api/projects'
import type { Seed } from '@/api/seeds'
import type { TaskBasicInfoValues } from '@/api/tasks'
import {
  createTask,
  TASKS_QUERY_KEY,
  taskRowCreateSchema,
  toGeneralizationTaskCreateInput,
} from '@/api/tasks'
import { PageHeader } from '@/components/PageHeader'
import { SectionCard } from '@/components/SectionCard'
import type { TaskType } from '@/constants/enums'
import { useActionMutation } from '@/hooks/use-action-mutation'
import { useAppStore } from '@/stores/app-store'
import { StepBasicInfo } from './StepBasicInfo'
import { StepGeneralizationConfig } from './StepGeneralizationConfig'
import { StepReviewSubmit } from './StepReviewSubmit'
import { StepTaskType } from './StepTaskType'
import type { DraftConfigRow, TaskCreateDraft, TaskCreateStep } from './types'
import { createDefaultConfigRow } from './types'

/** 4 步向导标题配置 */
const WIZARD_STEPS = [
  { title: '选择任务类型', content: '确定生成或泛化模式' },
  { title: '配置基础信息', content: '名称、项目与目标数据集' },
  { title: '增强泛化配置', content: '选择种子与外观参数行' },
  { title: '确认与提交', content: '核对配置并提交任务' },
]

/** 新建任务引导页（独立页面：4 步向导，对接 POST /api/v1/tasks，当前开放增强泛化） */
export const TaskCreatePage = () => {
  const navigate = useNavigate()
  const currentProjectId = useAppStore((s) => s.currentProjectId)
  const defaultProjectId = Number(currentProjectId) || undefined

  const { data: projects = [], isPending: projectsLoading } = useQuery(projectOptionsQueryOptions)

  const [step, setStep] = useState<TaskCreateStep>(0)
  /** 用户已访问过的最高步骤，允许点击顶部步骤条回跳已填步骤 */
  const [maxVisitedStep, setMaxVisitedStep] = useState<TaskCreateStep>(0)
  const [step3Error, setStep3Error] = useState<string | null>(null)
  const [showStep3Validation, setShowStep3Validation] = useState(false)
  const [selectedDataset, setSelectedDataset] = useState<Dataset | null>(null)

  const [draft, setDraft] = useState<TaskCreateDraft>(() => ({
    task_type: 'generalization',
    name: '',
    project_id: defaultProjectId,
    priority: 'medium',
    dataset_id: undefined,
    description: '',
    seed_id: null,
    selectedSeed: null,
    config_rows: [createDefaultConfigRow()],
  }))

  const [basicForm] = Form.useForm<TaskBasicInfoValues>()
  const stepHeadingRef = useRef<HTMLHeadingElement | null>(null)

  /** 切换步骤并将焦点移至新步骤标题，确保键盘与屏幕阅读器体验连续 */
  const goToStep = (target: TaskCreateStep) => {
    setStep(target)
    setMaxVisitedStep((prev) => (target > prev ? target : prev))
    window.requestAnimationFrame(() => {
      stepHeadingRef.current?.focus()
    })
  }

  /** 将第 2 步表单当前已输入的值暂存回草稿，防止切换步骤丢失数据 */
  const saveBasicFormToDraft = () => {
    const values = basicForm.getFieldsValue()
    setDraft((prev) => ({
      ...prev,
      name: values.name ?? prev.name,
      project_id: values.project_id ?? prev.project_id,
      priority: values.priority ?? prev.priority,
      dataset_id: values.dataset_id ?? prev.dataset_id,
      description: values.description ?? prev.description,
    }))
  }

  /** 切换所属项目时联动清空数据集与已选种子，防止跨项目引用 */
  const handleProjectChange = (projectId: number) => {
    setDraft((prev) => {
      if (prev.project_id === projectId) return prev
      return {
        ...prev,
        project_id: projectId,
        dataset_id: undefined,
        seed_id: null,
        selectedSeed: null,
      }
    })
    setSelectedDataset(null)
  }

  /** 选中或清除种子片段 */
  const handleSeedChange = (seedId: number | null, seed: Seed | null) => {
    setDraft((prev) => ({
      ...prev,
      seed_id: seedId,
      selectedSeed: seed,
    }))
    if (seedId !== null) setStep3Error(null)
  }

  /** 更新泛化配置行 */
  const handleConfigRowsChange = (configRows: DraftConfigRow[]) => {
    setDraft((prev) => ({ ...prev, config_rows: configRows }))
    if (configRows.length > 0) setStep3Error(null)
  }

  /** 校验第 3 步泛化配置 */
  const validateStep3 = (): boolean => {
    setShowStep3Validation(true)
    if (draft.seed_id === null) {
      setStep3Error('请先选择 1 个已处理完成的种子片段作为泛化输入')
      return false
    }
    if (draft.config_rows.length === 0) {
      setStep3Error('请至少添加 1 条泛化配置行')
      return false
    }
    for (let i = 0; i < draft.config_rows.length; i++) {
      const parsed = taskRowCreateSchema.safeParse(draft.config_rows[i])
      if (!parsed.success) {
        setStep3Error(
          `配置行 ${i + 1} 参数不完整：${parsed.error.issues[0]?.message ?? '请检查配置'}`,
        )
        return false
      }
    }
    setStep3Error(null)
    return true
  }

  /** 点击「下一步」 */
  const handleNext = async () => {
    if (step === 0) {
      goToStep(1)
      return
    }

    if (step === 1) {
      try {
        const values = await basicForm.validateFields()
        setDraft((prev) => ({
          ...prev,
          name: values.name,
          project_id: values.project_id,
          priority: values.priority,
          dataset_id: values.dataset_id,
          description: values.description ?? '',
        }))
        goToStep(2)
      } catch {
        // 表单项自带行内错误提示与聚焦定位
      }
      return
    }

    if (step === 2) {
      if (validateStep3()) {
        goToStep(3)
      }
    }
  }

  /** 点击「上一步」 */
  const handlePrev = () => {
    if (step === 1) {
      saveBasicFormToDraft()
      goToStep(0)
      return
    }
    if (step === 2) {
      goToStep(1)
      return
    }
    if (step === 3) {
      goToStep(2)
    }
  }

  /** 点击顶部步骤条或第 4 步快捷修改按钮跳步 */
  const handleJumpStep = (target: TaskCreateStep) => {
    if (target === step) return
    if (step === 1) {
      saveBasicFormToDraft()
    }
    goToStep(target)
  }

  const createMutation = useActionMutation({
    mutationFn: createTask,
    successMessage: (created) => `任务创建成功（任务 ID ${created.task_id}）`,
    invalidateKeys: [TASKS_QUERY_KEY],
    onSuccess: (created) => {
      void navigate({
        to: '/data-gen/tasks/$taskId',
        params: { taskId: String(created.task_id) },
      })
    },
  })

  /** 最终提交新建增强泛化任务 */
  const handleSubmit = () => {
    if (
      draft.project_id === undefined ||
      draft.dataset_id === undefined ||
      draft.seed_id === null ||
      !validateStep3()
    ) {
      return
    }
    const payload = toGeneralizationTaskCreateInput({
      task_type: 'generalization',
      name: draft.name,
      project_id: draft.project_id,
      priority: draft.priority,
      dataset_id: draft.dataset_id,
      description: draft.description,
      seed_id: draft.seed_id,
      config_rows: draft.config_rows,
    })
    createMutation.mutate(payload)
  }

  const projectName = useMemo(
    () => projects.find((item) => item.id === draft.project_id)?.name ?? '',
    [projects, draft.project_id],
  )

  return (
    <div className="space-y-5">
      <div>
        <Link
          to="/data-gen/tasks"
          className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-fg-2 transition-colors hover:text-primary"
        >
          <ArrowLeft size={14} strokeWidth={1.75} aria-hidden />
          返回任务管理
        </Link>
        <PageHeader
          title="新建任务"
          description="按引导流程选择任务类型、完善基础信息并配置任务参数，确认后即可提交执行。"
        />
      </div>

      {/* 顶部 4 步进度指示条 */}
      <SectionCard>
        <Steps
          current={step}
          onChange={(nextIndex) => {
            const target = nextIndex as TaskCreateStep
            if (target <= maxVisitedStep) {
              handleJumpStep(target)
            }
          }}
          items={WIZARD_STEPS.map((item, idx) => ({
            title: item.title,
            content: item.content,
            disabled: idx > maxVisitedStep,
          }))}
        />
      </SectionCard>

      {/* 当前步骤主体内容（仅挂载当前激活步骤，避免非激活步骤进入键盘 Tab 顺序） */}
      <SectionCard>
        {step === 0 && (
          <StepTaskType
            value={draft.task_type}
            onChange={(taskType: TaskType) =>
              setDraft((prev) => ({ ...prev, task_type: taskType }))
            }
            headingRef={stepHeadingRef}
          />
        )}

        {step === 1 && (
          <StepBasicInfo
            form={basicForm}
            initialValues={{
              name: draft.name,
              project_id: draft.project_id,
              priority: draft.priority,
              dataset_id: draft.dataset_id,
              description: draft.description,
            }}
            projects={projects}
            projectsLoading={projectsLoading}
            onProjectChange={handleProjectChange}
            onDatasetChange={setSelectedDataset}
            headingRef={stepHeadingRef}
          />
        )}

        {step === 2 && (
          <StepGeneralizationConfig
            projectId={draft.project_id}
            seedId={draft.seed_id}
            selectedSeed={draft.selectedSeed}
            configRows={draft.config_rows}
            validationError={step3Error}
            showRowValidation={showStep3Validation}
            onSeedChange={handleSeedChange}
            onConfigRowsChange={handleConfigRowsChange}
            headingRef={stepHeadingRef}
          />
        )}

        {step === 3 && (
          <StepReviewSubmit
            draft={draft}
            projectName={projectName}
            selectedDataset={selectedDataset}
            onJumpStep={handleJumpStep}
            headingRef={stepHeadingRef}
          />
        )}

        {/* 底部统一操作条 */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <Button onClick={() => void navigate({ to: '/data-gen/tasks' })}>取消</Button>

          <div className="flex items-center gap-2.5">
            {step > 0 && (
              <Button icon={<ArrowLeft size={15} strokeWidth={1.75} />} onClick={handlePrev}>
                上一步
              </Button>
            )}

            {step < 3 ? (
              <Button
                type="primary"
                icon={<ArrowRight size={15} strokeWidth={1.75} />}
                iconPlacement="end"
                onClick={() => void handleNext()}
              >
                {step === 0
                  ? '下一步：基础信息'
                  : step === 1
                    ? '下一步：泛化配置'
                    : '下一步：确认与提交'}
              </Button>
            ) : (
              <Button
                type="primary"
                loading={createMutation.isPending}
                icon={<Check size={15} strokeWidth={1.75} />}
                onClick={handleSubmit}
              >
                确认并提交任务
              </Button>
            )}
          </div>
        </div>
      </SectionCard>
    </div>
  )
}
