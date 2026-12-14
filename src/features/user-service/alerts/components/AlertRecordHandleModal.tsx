import { Form, Input, Modal, Radio } from 'antd'
import { useEffect, useMemo } from 'react'
import type { AlertHandleFormValues, AlertRecordListItem } from '@/api/alerts'
import { ALERTS_QUERY_KEY, alertHandleFormSchema, handleAlertRecord } from '@/api/alerts'
import { EnumTag } from '@/components/EnumTag'
import type { AlertHandleAction } from '@/constants/enums'
import { AlertHandling, AlertLevel, AlertRecordStatus } from '@/constants/enums'
import { useActionMutation } from '@/hooks/use-action-mutation'
import { zodRule } from '@/lib/form'

interface AlertRecordHandleModalProps {
  open: boolean
  /** 待处置的告警记录（关闭时保留，避免关闭动画期间内容闪变） */
  record?: Pick<
    AlertRecordListItem,
    'record_id' | 'title' | 'level' | 'status' | 'handling' | 'strategy_name'
  >
  onClose: () => void
}

/** 处置动作选项及说明 */
const ACTION_OPTIONS: { value: AlertHandleAction; label: string; description: string }[] = [
  {
    value: 'ack',
    label: '确认',
    description: '标记已知晓该告警，进入人工跟进处理阶段',
  },
  {
    value: 'close',
    label: '关闭',
    description: '确认问题已解决，完成并关闭该条告警记录',
  },
  {
    value: 'ignore',
    label: '忽略',
    description: '确认为误报或无需处理，忽略该条告警记录',
  },
]

/** 处置成功提示文案 */
const ACTION_SUCCESS_MESSAGE: Record<AlertHandleAction, string> = {
  ack: '告警记录已确认',
  close: '告警记录已关闭',
  ignore: '告警记录已忽略',
}

/**
 * 处置告警记录弹窗（接口：POST /api/v1/alerts/records/{record_id}/handle）
 * @param props - 打开状态、目标告警记录与关闭回调
 */
export const AlertRecordHandleModal = ({ open, record, onClose }: AlertRecordHandleModalProps) => {
  const [form] = Form.useForm<AlertHandleFormValues>()
  const shape = alertHandleFormSchema.shape

  const initialValues = useMemo<AlertHandleFormValues>(
    () => ({
      action: record?.handling === 'ack' ? 'close' : 'ack',
      note: '',
    }),
    [record?.handling],
  )

  useEffect(() => {
    if (!open) return
    form.setFieldsValue(initialValues)
  }, [open, initialValues, form])

  const mutation = useActionMutation({
    mutationFn: (values: AlertHandleFormValues) => {
      if (!record) return Promise.reject(new Error('未选择要处置的告警记录'))
      const trimmedNote = values.note.trim()
      return handleAlertRecord(record.record_id, {
        action: values.action,
        note: trimmedNote || null,
      })
    },
    successMessage: (_, values) => ACTION_SUCCESS_MESSAGE[values.action],
    invalidateKeys: [ALERTS_QUERY_KEY],
    onSuccess: onClose,
  })

  return (
    <Modal
      open={open && Boolean(record)}
      title={record ? `处置告警 · ${record.record_id}` : '处置告警'}
      width={520}
      okText="提交处置"
      cancelText="取消"
      confirmLoading={mutation.isPending}
      destroyOnHidden
      onOk={() => form.submit()}
      onCancel={onClose}
      afterClose={() => form.resetFields()}
    >
      {record && (
        <div className="mb-4 rounded-xl border border-line bg-sunken/50 p-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <EnumTag enumDef={AlertLevel} value={record.level} />
            <EnumTag enumDef={AlertRecordStatus} value={record.status} />
            <EnumTag enumDef={AlertHandling} value={record.handling} />
          </div>
          <p className="mt-2 text-sm font-medium break-words text-fg">{record.title}</p>
          {record.strategy_name && (
            <p className="mt-1 text-xs text-fg-3">所属策略：{record.strategy_name}</p>
          )}
        </div>
      )}

      <Form<AlertHandleFormValues>
        form={form}
        layout="vertical"
        preserve={false}
        scrollToFirstError={{ focus: true }}
        initialValues={initialValues}
        onFinish={(values) => mutation.mutate(alertHandleFormSchema.parse(values))}
      >
        <Form.Item name="action" label="处置动作" required rules={[zodRule(shape.action)]}>
          <Radio.Group className="flex! w-full flex-col gap-2">
            {ACTION_OPTIONS.map((option) => (
              <Radio
                key={option.value}
                value={option.value}
                className="me-0! flex items-start rounded-lg border border-line px-3 py-2.5 transition-colors hover:border-line-strong"
              >
                <div className="flex flex-col">
                  <span className="text-[13px] font-medium text-fg">{option.label}</span>
                  <span className="text-xs text-fg-3">{option.description}</span>
                </div>
              </Radio>
            ))}
          </Radio.Group>
        </Form.Item>

        <Form.Item name="note" label="处置备注" rules={[zodRule(shape.note)]}>
          <Input.TextArea
            rows={4}
            maxLength={500}
            showCount
            placeholder="填写排查结论、处理方式或忽略原因（选填，最多 500 字）"
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}
