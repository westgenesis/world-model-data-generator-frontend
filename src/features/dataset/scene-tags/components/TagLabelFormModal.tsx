import { Form, Input, Modal } from 'antd'
import { useEffect, useMemo } from 'react'
import type { TagLabel, TagLabelFormValues } from '@/api/tag-sets'
import {
  TAG_SETS_QUERY_KEY,
  createTagLabel,
  tagLabelFormSchema,
  toTagLabelCreateInput,
  toTagLabelUpdateInput,
  updateTagLabel,
} from '@/api/tag-sets'
import { useActionMutation } from '@/hooks/use-action-mutation'
import { zodRule } from '@/lib/form'

interface TagLabelFormModalProps {
  open: boolean
  /** 所属标签集 ID */
  tagSetId: number
  /** 所属标签集名称，用于弹窗标题 */
  tagSetName: string
  /** 待编辑的标签；为空时为新增 */
  label?: TagLabel
  onClose: () => void
}

/** 新增标签默认表单值 */
const CREATE_DEFAULTS: TagLabelFormValues = {
  name: '',
  description: '',
}

/**
 * 新增 / 编辑标签弹窗（接口：POST / PUT /v1/cls/tag-sets/{tag_set_id}/tags）
 * @param props - 打开状态、所属标签集、编辑对象与关闭回调
 */
export const TagLabelFormModal = ({
  open,
  tagSetId,
  tagSetName,
  label,
  onClose,
}: TagLabelFormModalProps) => {
  const [form] = Form.useForm<TagLabelFormValues>()
  const isEdit = Boolean(label)
  const shape = tagLabelFormSchema.shape

  const initialValues = useMemo<TagLabelFormValues>(
    () =>
      label
        ? {
            name: label.name,
            description: label.description ?? '',
          }
        : CREATE_DEFAULTS,
    [label],
  )

  useEffect(() => {
    if (!open) return
    form.setFieldsValue(initialValues)
  }, [open, initialValues, form])

  const mutation = useActionMutation({
    mutationFn: (values: TagLabelFormValues) =>
      label
        ? updateTagLabel(tagSetId, label.id, toTagLabelUpdateInput(values))
        : createTagLabel(tagSetId, toTagLabelCreateInput(values)),
    successMessage: isEdit ? '标签已更新' : '标签已新增',
    invalidateKeys: [TAG_SETS_QUERY_KEY],
    onSuccess: onClose,
  })

  return (
    <Modal
      open={open}
      title={isEdit ? `编辑标签 · ${label?.name}` : `新增标签 · ${tagSetName}`}
      width={480}
      okText={isEdit ? '保存' : '新增'}
      cancelText="取消"
      confirmLoading={mutation.isPending}
      destroyOnHidden
      onOk={() => form.submit()}
      onCancel={onClose}
      afterClose={() => form.resetFields()}
    >
      <Form<TagLabelFormValues>
        form={form}
        layout="vertical"
        preserve={false}
        scrollToFirstError={{ focus: true }}
        initialValues={initialValues}
        onFinish={(values) => mutation.mutate(tagLabelFormSchema.parse(values))}
      >
        <Form.Item
          name="name"
          label="标签名称"
          required
          rules={[zodRule(shape.name)]}
          extra={
            isEdit
              ? '修改名称将同步更新存量片段上的该标签值，同一标签集内不可重名。'
              : '同一标签集内标签名称不可重复。'
          }
        >
          <Input placeholder="例如：雨天、夜间、跟车行驶" maxLength={64} showCount />
        </Form.Item>

        <Form.Item name="description" label="说明" rules={[zodRule(shape.description)]}>
          <Input.TextArea
            rows={3}
            maxLength={255}
            showCount
            placeholder="选填，说明该标签描述什么场景属性"
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}
