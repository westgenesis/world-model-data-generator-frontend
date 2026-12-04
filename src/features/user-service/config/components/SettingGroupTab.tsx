import { Button, Form, Input, InputNumber, Switch } from 'antd'
import { useEffect, useId, useMemo } from 'react'
import { AUDITS_QUERY_KEY } from '@/api/audits'
import type { SettingItem } from '@/api/settings'
import { SETTINGS_QUERY_KEY, updateSettings } from '@/api/settings'
import { SectionCard } from '@/components/SectionCard'
import { PERMISSION } from '@/constants/permissions'
import { useActionMutation } from '@/hooks/use-action-mutation'
import { usePermissions } from '@/hooks/use-permissions'
import type { SettingFieldMeta, SettingFormValues, SettingGroup } from '../setting-meta'
import {
  buildFieldRules,
  buildGroupFormValues,
  resolveFieldMeta,
  resolveGroupMeta,
  serializeGroupFormValues,
} from '../setting-meta'

interface SettingGroupTabProps {
  /** 当前分组及组内配置项 */
  settingGroup: SettingGroup
}

/**
 * 渲染单条配置项对应的表单控件
 * @param meta - 字段元数据
 */
const renderFieldControl = (meta: SettingFieldMeta) => {
  if (meta.kind === 'number') {
    return (
      <InputNumber
        className="w-full"
        min={meta.min}
        max={meta.max}
        precision={0}
        placeholder={`${meta.min} ~ ${meta.max}`}
      />
    )
  }

  if (meta.kind === 'boolean') {
    return <Switch checkedChildren="开启" unCheckedChildren="关闭" />
  }

  return (
    <Input
      allowClear
      maxLength={meta.maxLength ?? 255}
      placeholder={meta.placeholder}
      autoCorrect={meta.identifier ? 'off' : undefined}
      autoCapitalize={meta.identifier ? 'none' : undefined}
      spellCheck={meta.identifier ? false : undefined}
    />
  )
}

/**
 * 拼接配置项底部的持久化辅助说明（含数值区间提示，避免仅依赖 placeholder）
 * @param meta - 字段元数据
 * @returns 辅助说明文本
 */
const buildFieldExtra = (meta: SettingFieldMeta): string | undefined => {
  if (meta.kind === 'number') {
    const rangeHint = `取值范围：${meta.min} ~ ${meta.max}`
    return meta.description ? `${meta.description}（${rangeHint}）` : rangeHint
  }
  return meta.description
}

/**
 * 统一配置管理 · 单分组配置表单面板
 * @param props - 分组标识、分组名称及组内配置项
 */
export const SettingGroupTab = ({ settingGroup }: SettingGroupTabProps) => {
  const { group, groupName, items } = settingGroup
  const headingId = useId()
  const [form] = Form.useForm<SettingFormValues>()
  const { has } = usePermissions()
  const canUpdate = has(PERMISSION.settingUpdate)

  const groupMeta = resolveGroupMeta(group, groupName)
  const initialValues = useMemo(() => buildGroupFormValues(items), [items])

  useEffect(() => {
    if (!form.isFieldsTouched()) {
      form.setFieldsValue(initialValues)
    }
  }, [form, initialValues])

  const invalidateKeys = useMemo(
    () =>
      group === 'audit'
        ? [SETTINGS_QUERY_KEY, [...AUDITS_QUERY_KEY, 'statistics']]
        : [SETTINGS_QUERY_KEY],
    [group],
  )

  const save = useActionMutation<SettingFormValues, SettingItem[]>({
    mutationFn: (values) => updateSettings(serializeGroupFormValues(items, values)),
    successMessage: `${groupName}配置已保存`,
    invalidateKeys,
    onSuccess: (updatedItems) => {
      form.setFieldsValue(buildGroupFormValues(items, updatedItems))
    },
  })

  return (
    <SectionCard title={<span id={headingId}>{groupMeta.title}</span>} sub={groupMeta.sub}>
      <Form<SettingFormValues>
        form={form}
        aria-labelledby={headingId}
        layout="vertical"
        disabled={!canUpdate}
        initialValues={initialValues}
        scrollToFirstError={{ focus: true }}
        onFinish={(values) => save.mutate(values)}
      >
        <div className="grid gap-x-6 md:grid-cols-2">
          {items.map((item) => {
            const meta = resolveFieldMeta(item)
            const isRequired =
              meta.kind === 'number' || (meta.kind === 'text' && Boolean(meta.required))
            return (
              <Form.Item
                key={item.key}
                name={item.key}
                label={item.display}
                required={isRequired}
                valuePropName={meta.kind === 'boolean' ? 'checked' : 'value'}
                rules={buildFieldRules(item.display, meta)}
                extra={buildFieldExtra(meta)}
              >
                {renderFieldControl(meta)}
              </Form.Item>
            )
          })}
        </div>

        {canUpdate && (
          <div className="flex justify-end">
            <Button type="primary" htmlType="submit" loading={save.isPending}>
              保存
            </Button>
          </div>
        )}
      </Form>
    </SectionCard>
  )
}
