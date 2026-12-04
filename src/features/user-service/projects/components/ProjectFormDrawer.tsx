import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { App, Form, Input, InputNumber, Radio, Select } from 'antd'
import { CircleCheck } from 'lucide-react'
import { useId } from 'react'
import type { Project, ProjectFormValues } from '@/api/projects'
import {
  createProject,
  projectFormSchema,
  PROJECTS_QUERY_KEY,
  toProjectCreateInput,
  updateProject,
} from '@/api/projects'
import { userOptionsQueryOptions } from '@/api/users'
import { FormDrawer } from '@/components/FormDrawer'
import { ProjectVisibility } from '@/constants/enums'
import { useActionMutation } from '@/hooks/use-action-mutation'
import { zodRule } from '@/lib/form'

interface ProjectFormDrawerProps {
  open: boolean
  /** 编辑的项目；为空时为新建 */
  project?: Project
  onClose: () => void
}

/** 新建项目的表单默认值（可见范围按接口默认值取「成员可见」） */
const CREATE_DEFAULTS: Partial<ProjectFormValues> = {
  description: '',
  visibility: 'member',
  storage_ref_tb: null,
  gpu_ref_hours: null,
}

/**
 * 新建 / 编辑项目抽屉（字段对应后端 ProjectCreate / ProjectUpdate）
 * @param props - 打开状态、编辑对象与关闭回调
 */
export const ProjectFormDrawer = ({ open, project, onClose }: ProjectFormDrawerProps) => {
  const { modal } = App.useApp()
  const navigate = useNavigate()
  const isEdit = Boolean(project)
  const shape = projectFormSchema.shape
  /** 参考值说明 id：两个数值输入共用，便于读屏软件读到同一条提示 */
  const refHintId = useId()
  const { data: users = [], isPending: usersLoading } = useQuery({
    ...userOptionsQueryOptions,
    enabled: open,
  })

  const mutation = useActionMutation<ProjectFormValues, Project>({
    mutationFn: (values) => {
      const input = toProjectCreateInput(values)
      return project ? updateProject(project.id, input) : createProject(input)
    },
    successMessage: isEdit ? '项目已更新' : false,
    invalidateKeys: [PROJECTS_QUERY_KEY],
    onSuccess: (saved) => {
      onClose()
      if (!isEdit) {
        modal.confirm({
          icon: (
            <CircleCheck
              size={20}
              strokeWidth={1.75}
              className="me-2 shrink-0 text-success"
              aria-hidden
            />
          ),
          title: `项目「${saved.name}」已创建`,
          content: '可在项目详情中配置项目成员和告警策略。',
          okText: '前往项目详情',
          cancelText: '稍后配置',
          onOk: () =>
            navigate({
              to: '/user-service/projects/$projectId',
              params: { projectId: String(saved.id) },
            }),
        })
      }
    },
  })

  return (
    <FormDrawer<ProjectFormValues>
      open={open}
      title={isEdit ? `编辑项目 · ${project?.name}` : '新建项目'}
      onClose={onClose}
      onSubmit={(values) => mutation.mutate(projectFormSchema.parse(values))}
      submitting={mutation.isPending}
      initialValues={
        project
          ? {
              name: project.name,
              owner_id: project.owner_id,
              description: project.description ?? '',
              visibility: project.visibility,
              storage_ref_tb: project.storage_ref_tb,
              gpu_ref_hours: project.gpu_ref_hours,
            }
          : CREATE_DEFAULTS
      }
      width={600}
    >
      <Form.Item
        name="name"
        label="项目名称"
        required
        rules={[zodRule(shape.name)]}
        className="sm:col-span-2"
      >
        <Input placeholder="例如：雨天场景数据生产" maxLength={128} showCount />
      </Form.Item>
      <Form.Item
        name="owner_id"
        label="负责人"
        required
        rules={[zodRule(shape.owner_id)]}
        extra="负责人必须为启用用户"
      >
        <Select
          placeholder="请选择"
          loading={usersLoading}
          showSearch={{ optionFilterProp: 'label' }}
          options={users.map((u) => ({ value: Number(u.id), label: `${u.name}（${u.account}）` }))}
        />
      </Form.Item>
      <Form.Item name="visibility" label="可见范围" required>
        <Radio.Group options={ProjectVisibility.options} />
      </Form.Item>
      <Form.Item
        name="description"
        label="项目描述"
        rules={[zodRule(shape.description)]}
        className="sm:col-span-2"
      >
        <Input.TextArea rows={2} placeholder="说明项目目标与数据用途" maxLength={512} showCount />
      </Form.Item>

      {/* 参考值只用于提醒，合并为一组并共用一条说明，避免两列重复提示 */}
      <div className="mb-3 pt-4 sm:col-span-2">
        <h3 className="text-[13px] font-medium text-fg-2">资源参考值</h3>
        <p id={refHintId} className="mt-1 text-xs leading-5 text-fg-3">
          仅用于用量提醒，不限制、不扣减；留空表示不设置。
        </p>
      </div>
      <Form.Item name="storage_ref_tb" label="存储参考值" rules={[zodRule(shape.storage_ref_tb)]}>
        <InputNumber
          className="w-full"
          min={0}
          suffix="TB"
          placeholder="不设置"
          aria-describedby={refHintId}
        />
      </Form.Item>
      <Form.Item name="gpu_ref_hours" label="算力参考值" rules={[zodRule(shape.gpu_ref_hours)]}>
        <InputNumber
          className="w-full"
          min={0}
          suffix="卡时/月"
          placeholder="不设置"
          aria-describedby={refHintId}
        />
      </Form.Item>
    </FormDrawer>
  )
}
