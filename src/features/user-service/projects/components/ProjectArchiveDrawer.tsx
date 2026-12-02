import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Form, Input, Skeleton } from 'antd'
import type { Project } from '@/api/projects'
import {
  archiveProject,
  projectArchiveImpactQueryOptions,
  PROJECTS_QUERY_KEY,
} from '@/api/projects'
import { FormDrawer } from '@/components/FormDrawer'
import { useActionMutation } from '@/hooks/use-action-mutation'
import { formatNumber } from '@/lib/format'
import { getErrorMessage } from '@/lib/http'

interface ProjectArchiveDrawerProps {
  open: boolean
  /** 待归档的项目；关闭动画期间可能为空 */
  project?: Project
  onClose: () => void
}

/** 归档确认表单值 */
interface ArchiveFormValues {
  /** 输入的项目名称，需与项目名一致 */
  confirm_name: string
}

/** 归档影响指标项 */
const ImpactItem = ({ label, value }: { label: string; value: string }) => (
  <>
    <dt className="text-fg-3">{label}</dt>
    <dd className="text-fg-2">{value}</dd>
  </>
)

/**
 * 归档项目抽屉（接口：GET /v1/projects/{id}/archive-impact、POST /v1/projects/{id}/archive）
 * @param props - 打开状态、项目与关闭回调
 */
export const ProjectArchiveDrawer = ({ open, project, onClose }: ProjectArchiveDrawerProps) => {
  const {
    data: impact,
    isPending,
    isError,
    error,
    refetch,
  } = useQuery(projectArchiveImpactQueryOptions(project?.id, open))

  const mutation = useActionMutation<ArchiveFormValues, Project>({
    mutationFn: (values) => {
      if (!project) return Promise.reject(new Error('项目不存在'))
      return archiveProject(project.id, values.confirm_name.trim())
    },
    successMessage: '项目已归档',
    invalidateKeys: [PROJECTS_QUERY_KEY],
    onSuccess: onClose,
  })

  return (
    <FormDrawer<ArchiveFormValues>
      open={open}
      title={`归档项目 · ${project?.name ?? ''}`}
      onClose={onClose}
      onSubmit={(values) => mutation.mutate(values)}
      submitting={mutation.isPending}
      submitText="确认归档"
      submitDisabled={!project || isPending || isError}
      header={
        <>
          <div className="mb-3 rounded-lg border border-line bg-sunken px-3.5 py-2.5 text-[13px] leading-relaxed text-fg-2">
            归档后项目内的任务不再新增，已有数据保留可查；需要时可恢复。
          </div>
          <div className="mb-4 rounded-lg border border-line bg-card px-4 py-3.5">
            <div className="text-[13px] font-medium text-fg-2">归档影响</div>
            {isPending ? (
              <Skeleton active title={false} paragraph={{ rows: 2 }} className="mt-2" />
            ) : isError ? (
              <Alert
                type="error"
                showIcon
                className="mt-2"
                title={getErrorMessage(error, '加载归档影响失败')}
                action={
                  <Button size="small" onClick={() => void refetch()}>
                    重试
                  </Button>
                }
              />
            ) : impact ? (
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
                <ImpactItem
                  label="在跑任务"
                  value={`${formatNumber(impact.active_task_count)} 个（将继续执行至结束）`}
                />
                <ImpactItem
                  label="项目成员"
                  value={`${formatNumber(impact.member_count)} 人（保留成员关系）`}
                />
                <ImpactItem
                  label="关联数据集"
                  value={`${formatNumber(impact.dataset_count)} 个（保持不变）`}
                />
              </dl>
            ) : null}
          </div>
        </>
      }
    >
      <Form.Item
        name="confirm_name"
        label="请输入项目名称以确认"
        required
        className="sm:col-span-2"
        rules={[
          { required: true, whitespace: true, message: '请输入项目名称以确认' },
          {
            validator: async (_rule, value: string | undefined) => {
              if (!value || value.trim() === project?.name) return
              throw new Error('输入的项目名称与当前项目不一致')
            },
          },
        ]}
      >
        <Input placeholder={project?.name} maxLength={128} />
      </Form.Item>
    </FormDrawer>
  )
}
