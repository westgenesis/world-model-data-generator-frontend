import { DatePicker, Form, Input, Modal, Select } from 'antd'
import dayjs from 'dayjs'
import type { ProjectMember, ProjectMemberUpdateFormValues } from '@/api/project-members'
import { projectMemberUpdateFormSchema, updateProjectMember } from '@/api/project-members'
import { PROJECTS_QUERY_KEY } from '@/api/projects'
import { ProjectDataRange } from '@/constants/enums'
import { useActionMutation } from '@/hooks/use-action-mutation'
import { zodRule } from '@/lib/form'
import { formatDateTime } from '@/lib/format'

interface ProjectMemberEditModalProps {
  open: boolean
  projectId: number
  /** 待编辑的成员；关闭动画期间可能为空 */
  member?: ProjectMember
  onClose: () => void
}

/**
 * 修改项目成员弹窗（接口：PATCH /v1/projects/{id}/members/{user_id}）
 * @param props - 打开状态、成员与关闭回调
 */
export const ProjectMemberEditModal = ({
  open,
  projectId,
  member,
  onClose,
}: ProjectMemberEditModalProps) => {
  const [form] = Form.useForm<ProjectMemberUpdateFormValues>()
  const shape = projectMemberUpdateFormSchema.shape

  const mutation = useActionMutation<ProjectMemberUpdateFormValues, ProjectMember>({
    mutationFn: (values) => {
      if (!member) return Promise.reject(new Error('成员不存在'))
      const { data_range, description } = projectMemberUpdateFormSchema.parse(values)
      return updateProjectMember(projectId, member.user_id, {
        data_range,
        expired_at: values.expired_at?.toISOString() ?? null,
        description: description.trim() || null,
      })
    },
    successMessage: () => (member ? `已更新成员「${member.full_name}」` : '成员信息已更新'),
    invalidateKeys: [PROJECTS_QUERY_KEY],
    onSuccess: onClose,
  })

  return (
    <Modal
      open={open}
      title={member ? `编辑成员 · ${member.full_name}` : '编辑成员'}
      width={560}
      okText="保存"
      cancelText="取消"
      confirmLoading={mutation.isPending}
      okButtonProps={{ disabled: !member }}
      destroyOnHidden
      onOk={() => form.submit()}
      onCancel={onClose}
      afterClose={() => form.resetFields()}
    >
      <div className="mb-4 rounded-lg border border-line bg-sunken px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium text-fg">{member?.full_name ?? '—'}</span>
          <span className="font-mono text-xs text-fg-3">{member?.username}</span>
        </div>
        <p className="mt-1 text-xs text-fg-3">
          加入于 {formatDateTime(member?.joined_at)}
          {member?.last_login_at && ` · 最近活跃 ${formatDateTime(member.last_login_at)}`}
        </p>
      </div>

      <Form<ProjectMemberUpdateFormValues>
        form={form}
        layout="vertical"
        requiredMark
        initialValues={{
          data_range: member?.data_range ?? ProjectDataRange.values[0],
          expired_at: member?.expired_at ? dayjs(member.expired_at) : null,
          description: member?.description ?? '',
        }}
        onFinish={(values) => mutation.mutate(values)}
      >
        <Form.Item
          name="data_range"
          label="数据范围"
          required
          rules={[zodRule(shape.data_range)]}
          extra="与用户的全局角色叠加生效，取两者中较窄的范围。"
        >
          <Select options={ProjectDataRange.options} />
        </Form.Item>
        <Form.Item name="expired_at" label="有效期" extra="留空表示长期有效。">
          <DatePicker
            className="w-full"
            showTime={{ format: 'HH:mm' }}
            format="YYYY-MM-DD HH:mm"
            placeholder="长期有效"
          />
        </Form.Item>
        <Form.Item name="description" label="备注" rules={[zodRule(shape.description)]}>
          <Input.TextArea
            rows={2}
            maxLength={512}
            showCount
            placeholder="说明变更原因，便于审计追溯"
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}
