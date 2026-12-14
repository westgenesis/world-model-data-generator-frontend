import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { FormInstance } from 'antd'
import { Alert, Form, Input, Radio, Select } from 'antd'
import { ExternalLink } from 'lucide-react'
import type { RefObject } from 'react'
import { useMemo } from 'react'
import type { Dataset } from '@/api/datasets'
import { datasetListQueryOptions } from '@/api/datasets'
import type { ProjectOption } from '@/api/projects'
import type { TaskBasicInfoValues } from '@/api/tasks'
import { taskBasicInfoSchema } from '@/api/tasks'
import { TaskPriority } from '@/constants/enums'
import { formatNumber } from '@/lib/format'
import { zodRule } from '@/lib/form'

/** 目标数据集拉取上限 */
const DATASET_FETCH_SIZE = 200

/** 优先级补充说明 */
const PRIORITY_HINTS: Record<TaskPriority, string> = {
  high: '优先抢占调度队列，适合紧急交付任务',
  medium: '默认调度优先级，均衡分配集群算力',
  low: '空闲算力时执行，适合常规批量补数',
}

interface StepBasicInfoProps {
  /** AntD Form 实例（由父级向导持有以便在点击下一步时统一校验） */
  form: FormInstance<TaskBasicInfoValues>
  /** 进入该步骤时的初始表单值（由草稿带入，回退后保留已填数据） */
  initialValues: Partial<TaskBasicInfoValues>
  /** 可选项目列表 */
  projects: ProjectOption[]
  /** 项目列表是否正在加载 */
  projectsLoading: boolean
  /** 切换项目回调（父级用于联动清空数据集与已选种子） */
  onProjectChange: (projectId: number) => void
  /** 切换目标数据集回调（父级用于记录已选数据集对象以便第 4 步回显） */
  onDatasetChange: (dataset: Dataset | null) => void
  /** 步骤标题引用 */
  headingRef?: RefObject<HTMLHeadingElement | null>
}

/**
 * 第 2 步：配置任务基础信息（任务名称、所属项目、优先级、目标数据集、任务描述）
 * @param props - 表单实例、初始值、项目列表与联动回调
 */
export const StepBasicInfo = ({
  form,
  initialValues,
  projects,
  projectsLoading,
  onProjectChange,
  onDatasetChange,
  headingRef,
}: StepBasicInfoProps) => {
  const selectedProjectId = Form.useWatch('project_id', form)

  /** 仅拉取当前所选项目下「合成数据集（synthetic）」且「启用（enabled）」的目标数据集 */
  const datasetQuery = useQuery({
    ...datasetListQueryOptions({
      page: 1,
      pageSize: DATASET_FETCH_SIZE,
      project_id: selectedProjectId,
      type: 'synthetic',
      state: 'enabled',
    }),
    enabled: selectedProjectId !== undefined,
  })

  const datasets = useMemo(() => datasetQuery.data?.items ?? [], [datasetQuery.data])

  const projectOptions = useMemo(
    () =>
      projects.map((project) => ({
        value: project.id,
        label: project.archived ? `${project.name}（已归档）` : project.name,
        disabled: project.archived,
      })),
    [projects],
  )

  const datasetOptions = useMemo(
    () =>
      datasets.map((dataset) => ({
        value: dataset.id,
        label: `${dataset.name}（ID ${dataset.id} · ${formatNumber(dataset.member_count)} 片段）`,
      })),
    [datasets],
  )

  const showNoDatasetTip =
    selectedProjectId !== undefined &&
    !datasetQuery.isPending &&
    !datasetQuery.isError &&
    datasets.length === 0

  return (
    <div className="space-y-5">
      <div>
        <h2 ref={headingRef} tabIndex={-1} className="text-base font-semibold text-fg outline-none">
          配置基础信息
        </h2>
        <p className="mt-1 text-sm text-fg-2">
          确定任务归属项目、调度优先级及产出入库的目标合成数据集。
        </p>
      </div>

      <Form<TaskBasicInfoValues>
        form={form}
        initialValues={initialValues}
        layout="vertical"
        requiredMark
        className="max-w-3xl"
      >
        <div className="grid gap-x-5 md:grid-cols-2">
          <Form.Item
            name="name"
            label="任务名称"
            required
            rules={[zodRule(taskBasicInfoSchema.shape.name)]}
          >
            <Input
              placeholder="例如：高速晴天段-雨夜泛化-01"
              maxLength={64}
              showCount
              autoComplete="off"
            />
          </Form.Item>

          <Form.Item
            name="project_id"
            label="所属项目"
            required
            rules={[zodRule(taskBasicInfoSchema.shape.project_id)]}
            extra="切换项目将重置目标数据集与已选种子"
          >
            <Select
              aria-label="所属项目"
              placeholder="请选择所属项目"
              showSearch
              optionFilterProp="label"
              loading={projectsLoading}
              options={projectOptions}
              onChange={(value: number) => {
                form.setFieldValue('dataset_id', undefined)
                onDatasetChange(null)
                onProjectChange(value)
              }}
            />
          </Form.Item>
        </div>

        <Form.Item
          name="priority"
          label="优先级"
          required
          rules={[zodRule(taskBasicInfoSchema.shape.priority)]}
        >
          <Radio.Group className="grid w-full gap-3 md:grid-cols-3">
            {TaskPriority.items.map((item) => (
              <Radio
                key={item.value}
                value={item.value}
                className="m-0 flex items-start rounded-lg border border-line bg-card px-3.5 py-2.5 transition-colors hover:border-primary/50"
              >
                <div className="ms-1">
                  <div className="text-sm font-medium text-fg">{item.label}优先级</div>
                  <div className="mt-0.5 text-xs text-fg-3">{PRIORITY_HINTS[item.value]}</div>
                </div>
              </Radio>
            ))}
          </Radio.Group>
        </Form.Item>

        <Form.Item
          name="dataset_id"
          label="目标数据集"
          required
          rules={[zodRule(taskBasicInfoSchema.shape.dataset_id)]}
        >
          <Select
            aria-label="目标数据集"
            placeholder={
              selectedProjectId === undefined ? '请先选择所属项目' : '请选择产出入库的合成数据集'
            }
            disabled={selectedProjectId === undefined}
            showSearch
            optionFilterProp="label"
            loading={datasetQuery.isFetching}
            options={datasetOptions}
            notFoundContent={
              selectedProjectId === undefined
                ? '请先选择所属项目'
                : '当前项目下暂无已启用的合成数据集'
            }
            onChange={(value: number) => {
              const matched = datasets.find((item) => item.id === value) ?? null
              onDatasetChange(matched)
            }}
          />
        </Form.Item>

        {datasetQuery.isError && (
          <Alert type="error" showIcon className="mb-4" title="目标数据集加载失败，请稍后重试" />
        )}

        {showNoDatasetTip && (
          <Alert
            type="warning"
            showIcon
            className="mb-4"
            title="当前项目下暂无可用的合成数据集"
            description={
              <span className="text-xs text-fg-2">
                请先前往「数据集管理 → 数据分类」新建并启用合成数据集，再回到此页选择。
                <Link
                  to="/dataset/categories"
                  className="ms-1.5 inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  去创建合成数据集
                  <ExternalLink size={12} strokeWidth={1.75} aria-hidden />
                </Link>
              </span>
            }
          />
        )}

        <Form.Item
          name="description"
          label="任务描述"
          rules={[zodRule(taskBasicInfoSchema.shape.description)]}
        >
          <Input.TextArea
            rows={3}
            maxLength={255}
            showCount
            placeholder="选填，说明本批泛化数据的目标场景、用途或验收口径"
          />
        </Form.Item>
      </Form>
    </div>
  )
}
