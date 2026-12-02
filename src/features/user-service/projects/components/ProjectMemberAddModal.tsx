import { Alert, DatePicker, Form, Input, Modal, Select } from 'antd'
import dayjs from 'dayjs'
import type { ProjectMemberAddFormValues, ProjectMemberAddResult } from '@/api/project-members'
import { addProjectMembers, projectMemberAddFormSchema } from '@/api/project-members'
import { PROJECTS_QUERY_KEY } from '@/api/projects'
import { ProjectDataRange } from '@/constants/enums'
import { UserMultiSelect } from '@/features/user-service/components/UserMultiSelect'
import { useActionMutation } from '@/hooks/use-action-mutation'
import { zodRule } from '@/lib/form'

interface ProjectMemberAddModalProps {
  open: boolean
  projectId: number
  /** 项目名称，用于弹窗标题 */
  projectName?: string
  onClose: () => void
}

/**
 * 批量添加项目成员弹窗（接口：POST /v1/projects/{id}/members）
 * @param props - 打开状态、项目与关闭回调
 */
export const ProjectMemberAddModal = ({
  open,
  projectId,
  projectName,
  onClose,
}: ProjectMemberAddModalProps) => {
  const [form] = Form.useForm<ProjectMemberAddFormValues>()
  const shape = projectMemberAddFormSchema.shape
  /** 已选用户数：随选择变化更新底部按钮文案 */
  const selectedUserIds = Form.useWatch('user_ids', form)
  const selectedCount = selectedUserIds?.length ?? 0

  const mutation = useActionMutation<ProjectMemberAddFormValues, ProjectMemberAddResult>({
    mutationFn: (values) => {
      const { user_ids, data_range, description } = projectMemberAddFormSchema.parse(values)
      return addProjectMembers(projectId, {
        user_ids,
        data_range,
        expired_at: values.expired_at?.toISOString() ?? null,
        description: description.trim() || null,
      })
    },
    successMessage: (result) => {
      if (result.added.length === 0) {
        return '所选用户均已是项目成员，无需重复添加'
      }
      const skipped = result.skipped.length > 0 ? `，${result.skipped.length} 人已是成员已跳过` : ''
      return `已添加 ${result.added.length} 名成员${skipped}`
    },
    invalidateKeys: [PROJECTS_QUERY_KEY],
    onSuccess: onClose,
  })

  return (
    <Modal
      open={open}
      title={projectName ? `批量添加成员 · ${projectName}` : '批量添加成员'}
      width={640}
      okText={selectedCount > 0 ? `确认添加（${selectedCount} 人）` : '确认添加'}
      cancelText="取消"
      confirmLoading={mutation.isPending}
      destroyOnHidden
      onOk={() => form.submit()}
      onCancel={onClose}
      afterClose={() => form.resetFields()}
    >
      <Alert
        type="info"
        showIcon
        className="mb-4"
        title="添加后立即生效；已是项目成员的用户会自动跳过。"
      />
      <Form<ProjectMemberAddFormValues>
        form={form}
        layout="vertical"
        requiredMark
        initialValues={{
          user_ids: [],
          data_range: ProjectDataRange.values[0],
          expired_at: null,
          description: '',
        }}
        onFinish={(values) => mutation.mutate(values)}
      >
        <Form.Item
          name="user_ids"
          label="选择用户"
          required
          rules={[zodRule(shape.user_ids)]}
          extra="支持按姓名 / 账号搜索；一次最多添加 100 人。"
        >
          <UserMultiSelect enabled={open} maxCount={100} />
        </Form.Item>

        <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
          <Form.Item
            name="data_range"
            label="数据范围"
            required
            rules={[zodRule(shape.data_range)]}
            extra="统一应用于本次添加的全部用户；与全局角色叠加时取较窄范围。"
          >
            <Select options={ProjectDataRange.options} />
          </Form.Item>
          <Form.Item name="expired_at" label="有效期" extra="留空表示长期有效。">
            <DatePicker
              className="w-full"
              showTime={{ format: 'HH:mm' }}
              format="YYYY-MM-DD HH:mm"
              placeholder="长期有效"
              disabledDate={(date) => date.isBefore(dayjs(), 'day')}
            />
          </Form.Item>
        </div>

        <Form.Item name="description" label="备注" rules={[zodRule(shape.description)]}>
          <Input.TextArea
            rows={2}
            maxLength={512}
            showCount
            placeholder="说明添加原因，便于审计追溯"
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}
