import type { FormInstance } from 'antd'
import { Button, Drawer, Form } from 'antd'
import type { ReactNode } from 'react'

interface FormDrawerProps<V> {
  /** 是否打开 */
  open: boolean
  /** 抽屉标题 */
  title: ReactNode
  /** 关闭抽屉 */
  onClose: () => void
  /** 校验通过后提交，返回 Promise 时按钮显示加载中 */
  onSubmit: (values: V) => unknown
  /** 外部表单实例（需要 useWatch 等联动时传入） */
  form?: FormInstance<V>
  /** 表单初始值，每次打开时生效 */
  initialValues?: Partial<V>
  /** 提交中 */
  submitting?: boolean
  /** 提交按钮文案 */
  submitText?: ReactNode
  /** 禁用提交按钮 */
  submitDisabled?: boolean
  /** 抽屉宽度 */
  width?: number
  /** 表单前的提示等内容 */
  header?: ReactNode
  /** 表单后的提示等内容 */
  footer?: ReactNode
  /** 抽屉底栏左侧附加信息（如实时配置摘要） */
  footerExtra?: ReactNode
  /** 自定义表单容器类名（默认两列网格） */
  formClassName?: string
  /** 抽屉关闭后是否保留字段值（含 Form.List 子项），默认不保留 */
  preserve?: boolean
  /** 表单项；默认两列网格，整行项加 `sm:col-span-2` */
  children: ReactNode
}

/**
 * 表单抽屉：统一的标题、底部「取消 / 保存」按钮与表单布局。
 * 关闭时销毁表单，重新打开以 initialValues 为准。
 * @param props - 抽屉与表单配置
 */
export const FormDrawer = <V extends object>({
  open,
  title,
  onClose,
  onSubmit,
  form: outerForm,
  initialValues,
  submitting,
  submitText = '保存',
  submitDisabled,
  width = 560,
  header,
  footer,
  footerExtra,
  formClassName = 'grid grid-cols-1 gap-x-4 sm:grid-cols-2',
  preserve = false,
  children,
}: FormDrawerProps<V>) => {
  const [innerForm] = Form.useForm<V>()
  const form = outerForm ?? innerForm

  return (
    <Drawer
      open={open}
      title={title}
      onClose={onClose}
      size={width}
      destroyOnHidden
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 text-xs text-fg-3">{footerExtra}</div>
          <div className="ms-auto flex items-center gap-2">
            <Button htmlType="button" onClick={onClose}>
              取消
            </Button>
            <Button
              type="primary"
              htmlType="button"
              loading={submitting}
              disabled={submitDisabled}
              onClick={() => form.submit()}
            >
              {submitText}
            </Button>
          </div>
        </div>
      }
    >
      {header}
      <Form<V>
        form={form}
        layout="vertical"
        initialValues={initialValues}
        scrollToFirstError={{ focus: true }}
        onFinish={onSubmit}
        preserve={preserve}
        className={formClassName}
      >
        {children}
      </Form>
      {footer}
    </Drawer>
  )
}
