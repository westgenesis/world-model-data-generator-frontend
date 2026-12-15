import { useQuery } from '@tanstack/react-query'
import { Alert, Form, Modal, Select } from 'antd'
import { Tags } from 'lucide-react'
import { useMemo } from 'react'
import { SEEDS_QUERY_KEY } from '@/api/seeds'
import type { TagBatchFormValues } from '@/api/tag-sets'
import {
  batchTagSeeds,
  TAG_SETS_QUERY_KEY,
  tagBatchFormSchema,
  tagLabelListQueryOptions,
  tagSetListQueryOptions,
} from '@/api/tag-sets'
import { useActionMutation } from '@/hooks/use-action-mutation'
import { zodRule } from '@/lib/form'

/** 标签集拉取上限（后端单页上限） */
const TAG_SET_FETCH_SIZE = 200

interface SeedBatchTagModalProps {
  /** 是否打开弹窗 */
  open: boolean
  /** 待打标的种子 ID 列表 */
  seedIds: number[]
  /** 单条打标时可选传入片段名称用于标题回显 */
  targetLabel?: string
  /** 关闭弹窗回调 */
  onClose: () => void
  /** 打标成功后的回调（如清空勾选） */
  onSuccess?: () => void
}

/**
 * 种子数据批量 / 单条打标签弹窗（接口：POST /api/v1/cls/tags/batch）
 * 仅展示已启用且适用于种子数据（global / seeds_only）的标签集与已启用标签
 * @param props - 弹窗开关、目标种子 ID 列表及回调
 */
export const SeedBatchTagModal = ({
  open,
  seedIds,
  targetLabel,
  onClose,
  onSuccess,
}: SeedBatchTagModalProps) => {
  const [form] = Form.useForm<TagBatchFormValues>()
  const selectedTagSetId = Form.useWatch('tag_set_id', form)

  const { data: tagSetPage, isPending: tagSetsPending } = useQuery({
    ...tagSetListQueryOptions({ state: 'enabled', page: 1, pageSize: TAG_SET_FETCH_SIZE }),
    enabled: open,
  })

  /** 过滤出适用于种子数据的标签集 */
  const eligibleTagSets = useMemo(
    () => (tagSetPage?.items ?? []).filter((item) => item.scope !== 'synthetic_only'),
    [tagSetPage],
  )

  const { data: labels = [], isPending: labelsPending } = useQuery({
    ...tagLabelListQueryOptions(selectedTagSetId ?? 0),
    enabled: open && typeof selectedTagSetId === 'number' && selectedTagSetId > 0,
  })

  const enabledLabels = useMemo(() => labels.filter((item) => item.state === 'enabled'), [labels])

  const mutation = useActionMutation({
    mutationFn: batchTagSeeds,
    successMessage: (res) =>
      res.clipped > 0
        ? `打标签完成：更新 ${res.clipped} 个片段（写入 ${res.updated} 条标签）`
        : '所选片段均已包含该标签，无需重复写入',
    invalidateKeys: [SEEDS_QUERY_KEY, TAG_SETS_QUERY_KEY],
    onSuccess: () => {
      form.resetFields()
      onSuccess?.()
      onClose()
    },
  })

  const handleOk = async () => {
    try {
      const values = await form.validateFields()
      mutation.mutate({
        tag_set_id: values.tag_set_id,
        label_id: values.label_id,
        seed_ids: seedIds,
      })
    } catch {
      // 表单内自动展示校验错误
    }
  }

  const handleCancel = () => {
    form.resetFields()
    onClose()
  }

  const title =
    seedIds.length === 1 && targetLabel
      ? `打标签 · ${targetLabel}`
      : `批量打标签（已选 ${seedIds.length} 个片段）`

  return (
    <Modal
      open={open}
      title={
        <span className="inline-flex items-center gap-2">
          <Tags size={16} strokeWidth={1.75} className="text-primary" aria-hidden />
          <span className="truncate">{title}</span>
        </span>
      }
      width={480}
      destroyOnHidden
      okText="确认打标"
      cancelText="取消"
      confirmLoading={mutation.isPending}
      okButtonProps={{ disabled: seedIds.length === 0 }}
      onOk={() => void handleOk()}
      onCancel={handleCancel}
    >
      <div className="space-y-4 pt-2">
        <Alert
          type="info"
          showIcon
          title={`将为 ${seedIds.length} 个种子片段追加所选标签（已存在同值标签时自动跳过）。`}
        />

        <Form<TagBatchFormValues> form={form} layout="vertical" requiredMark="optional">
          <Form.Item
            name="tag_set_id"
            label="标签集"
            rules={[zodRule(tagBatchFormSchema.shape.tag_set_id)]}
          >
            <Select
              aria-label="标签集"
              placeholder="请选择适用于种子数据的标签集"
              loading={tagSetsPending}
              showSearch={{ optionFilterProp: 'label' }}
              options={eligibleTagSets.map((item) => ({
                value: item.id,
                label: item.name,
              }))}
              onChange={() => {
                form.setFieldValue('label_id', undefined)
              }}
            />
          </Form.Item>

          <Form.Item
            name="label_id"
            label="标签"
            rules={[zodRule(tagBatchFormSchema.shape.label_id)]}
          >
            <Select
              aria-label="标签"
              placeholder={selectedTagSetId ? '请选择标签' : '请先选择标签集'}
              disabled={!selectedTagSetId}
              loading={Boolean(selectedTagSetId) && labelsPending}
              showSearch={{ optionFilterProp: 'label' }}
              options={enabledLabels.map((item) => ({
                value: item.id,
                label: item.name,
              }))}
            />
          </Form.Item>
        </Form>
      </div>
    </Modal>
  )
}
