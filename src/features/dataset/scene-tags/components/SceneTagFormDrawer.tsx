import { Alert, Form, Input, Radio } from 'antd'
import { useEffect, useMemo } from 'react'
import type { TagSet, TagSetFormValues } from '@/api/tag-sets'
import {
  TAG_SETS_QUERY_KEY,
  createTagSet,
  tagSetFormSchema,
  toTagSetCreateInput,
  toTagSetUpdateInput,
  updateTagSet,
} from '@/api/tag-sets'
import { FormDrawer } from '@/components/FormDrawer'
import { TagScope, TagWay } from '@/constants/enums'
import { useActionMutation } from '@/hooks/use-action-mutation'
import { zodRule } from '@/lib/form'

interface SceneTagFormDrawerProps {
  open: boolean
  /** 编辑的标签集；为空时为新建 */
  tagSet?: TagSet
  onClose: () => void
}

/** 新建标签集默认值（与接口默认值保持一致） */
const CREATE_DEFAULTS: TagSetFormValues = {
  name: '',
  description: '',
  tag_way: 'auto_rule_manual',
  scope: 'global',
}

/**
 * 新建 / 编辑标签集抽屉（平台级公用，不关联数据集）
 * @param props - 打开状态、编辑对象与关闭回调
 */
export const SceneTagFormDrawer = ({ open, tagSet, onClose }: SceneTagFormDrawerProps) => {
  const [form] = Form.useForm<TagSetFormValues>()
  const isEdit = Boolean(tagSet)
  const shape = tagSetFormSchema.shape

  const initialValues = useMemo<TagSetFormValues>(
    () =>
      tagSet
        ? {
            name: tagSet.name,
            description: tagSet.description ?? '',
            tag_way: tagSet.tag_way,
            scope: tagSet.scope,
          }
        : CREATE_DEFAULTS,
    [tagSet],
  )

  useEffect(() => {
    if (!open) return
    form.setFieldsValue(initialValues)
  }, [open, initialValues, form])

  const mutation = useActionMutation({
    mutationFn: (values: TagSetFormValues) =>
      tagSet
        ? updateTagSet(tagSet.id, toTagSetUpdateInput(values))
        : createTagSet(toTagSetCreateInput(values)),
    successMessage: isEdit ? '标签集已更新' : '标签集已创建，可在详情中继续新增标签',
    invalidateKeys: [TAG_SETS_QUERY_KEY],
    onSuccess: onClose,
  })

  return (
    <FormDrawer<TagSetFormValues>
      open={open}
      form={form}
      title={isEdit ? `编辑标签集 · ${tagSet?.name}` : '新建标签集'}
      onClose={onClose}
      onSubmit={(values) => mutation.mutate(tagSetFormSchema.parse(values))}
      submitting={mutation.isPending}
      initialValues={initialValues}
      submitText={isEdit ? '保存' : '创建'}
      footer={
        !isEdit && (
          <Alert
            type="info"
            showIcon
            title="标签集名称本身不是标签；创建后可在标签集详情中继续新增标签。标签集全局可用，不归属任何数据集。"
          />
        )
      }
    >
      <Form.Item
        name="name"
        label="标签集名称"
        required
        rules={[zodRule(shape.name)]}
        className="sm:col-span-2"
      >
        <Input placeholder="例如：天气 / 目标物行为" maxLength={64} showCount />
      </Form.Item>

      <Form.Item
        name="description"
        label="用途说明"
        rules={[zodRule(shape.description)]}
        className="sm:col-span-2"
      >
        <Input.TextArea
          placeholder="选填，说明这一组标签描述什么属性"
          maxLength={255}
          showCount
          rows={3}
        />
      </Form.Item>

      <Form.Item
        name="tag_way"
        label="打标方式"
        required
        rules={[zodRule(shape.tag_way)]}
        className="sm:col-span-2"
      >
        <Radio.Group options={TagWay.options} />
      </Form.Item>

      <Form.Item
        name="scope"
        label="适用范围"
        required
        rules={[zodRule(shape.scope)]}
        className="sm:col-span-2"
      >
        <Radio.Group options={TagScope.options} />
      </Form.Item>
    </FormDrawer>
  )
}
