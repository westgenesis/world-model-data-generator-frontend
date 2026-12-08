import { Form, Input } from 'antd'
import { FileText, FolderKanban, Globe, Lock } from 'lucide-react'
import type { ReactNode } from 'react'
import { useId } from 'react'
import type { AlertStrategyItem, AlertStrategySummary } from '@/api/alerts'
import { alertStrategyFormSchema } from '@/api/alerts'
import { EnumTag } from '@/components/EnumTag'
import { AlertScope, AlertStrategyStatus } from '@/constants/enums'
import { ProjectSelect } from '@/features/user-service/components/ProjectSelect'
import { zodRule } from '@/lib/form'
import { formatDateTime } from '@/lib/format'

/** 新建态生效范围可视化卡片元数据 */
const SCOPE_CARDS: {
  value: AlertScope
  label: string
  badge: string
  description: string
  icon: ReactNode
}[] = [
  {
    value: 'platform',
    label: '平台级',
    badge: '全平台生效',
    description: '监控全平台系统与运行告警事件，通知接收人可从全部用户中选择。',
    icon: <Globe size={16} strokeWidth={1.75} aria-hidden />,
  },
  {
    value: 'project',
    label: '项目级',
    badge: '指定项目生效',
    description: '绑定到指定项目并监控项目内任务与质检告警，通知接收人仅限该项目成员。',
    icon: <FolderKanban size={16} strokeWidth={1.75} aria-hidden />,
  },
]

interface ScopeRadioCardsProps {
  value?: AlertScope
  onChange?: (nextScope: AlertScope) => void
  onScopeChange?: (nextScope: AlertScope) => void
}

/**
 * 新建策略时的可视化生效范围单选卡片组：
 * 使用原生 fieldset + legend + input[type=radio]，通过 label 伪元素铺满整卡点击热区，
 * 同时通过 aria-describedby 关联补充说明，兼顾无障碍语义与卡片直觉交互。
 */
const ScopeRadioCards = ({ value = 'platform', onChange, onScopeChange }: ScopeRadioCardsProps) => {
  const groupId = useId()

  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-2 block text-sm font-normal text-fg">
        生效范围
        <span aria-hidden="true" className="ms-1 text-danger">
          *
        </span>
      </legend>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {SCOPE_CARDS.map((card) => {
          const checked = value === card.value
          const radioId = `${groupId}-${card.value}`
          const descId = `${radioId}-desc`

          return (
            <div
              key={card.value}
              className={`relative flex items-start gap-3 rounded-xl border p-3.5 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary motion-reduce:transition-none ${
                checked
                  ? 'border-primary bg-card shadow-2xs ring-1 ring-primary/15'
                  : 'border-line bg-card/75 hover:border-line-strong hover:bg-card'
              }`}
            >
              <input
                id={radioId}
                type="radio"
                name={`${groupId}-scope`}
                value={card.value}
                checked={checked}
                aria-describedby={descId}
                onChange={() => {
                  onChange?.(card.value)
                  onScopeChange?.(card.value)
                }}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                  checked ? 'bg-primary text-white' : 'bg-sunken text-fg-2'
                }`}
              >
                {card.icon}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor={radioId}
                      className="text-xs font-semibold text-fg after:absolute after:inset-0 after:cursor-pointer"
                    >
                      {card.label}
                    </label>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        checked ? 'bg-primary-soft text-primary' : 'bg-sunken text-fg-3'
                      }`}
                    >
                      {card.badge}
                    </span>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`flex size-4 shrink-0 items-center justify-center rounded-full border ${
                      checked ? 'border-primary bg-primary' : 'border-line-strong bg-card'
                    }`}
                  >
                    {checked && <span className="size-1.5 rounded-full bg-white" />}
                  </span>
                </div>
                <p id={descId} className="mt-1 text-[11px] leading-relaxed text-fg-3">
                  {card.description}
                </p>
              </div>
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}

export interface AlertStrategyBasicSectionProps {
  /** 区块锚点 ID */
  sectionId?: string
  /** 编辑目标策略（为空时为新建） */
  strategy?: AlertStrategySummary | AlertStrategyItem
  /** 当前表单生效范围 */
  currentScope: AlertScope
  /** 是否隐藏生效范围与所属项目输入（项目详情内联配置时固定为当前项目） */
  hideScope?: boolean
  /** 是否启用所属项目下拉选项查询 */
  projectSelectEnabled?: boolean
  /** 策略名称占位文案 */
  namePlaceholder?: string
  /** 切换生效范围回调 */
  onScopeChange?: (nextScope: AlertScope) => void
  /** 切换所属项目回调 */
  onProjectChange?: (nextProjectId: number | undefined) => void
}

/**
 * 策略表单 · 区块 1：基础信息（名称、生效范围、所属项目与只读元信息、描述；启用停用仅在列表中操作）
 */
export const AlertStrategyBasicSection = ({
  sectionId,
  strategy,
  currentScope,
  hideScope = false,
  projectSelectEnabled = true,
  namePlaceholder = '例如：平台安全基线告警策略',
  onScopeChange,
  onProjectChange,
}: AlertStrategyBasicSectionProps) => {
  const isEdit = Boolean(strategy)
  const shape = alertStrategyFormSchema.shape

  const strategyKindLabel =
    strategy?.scope === 'project'
      ? strategy.project_name
        ? `所属项目：${strategy.project_name}`
        : strategy.project_id
          ? `所属项目：#${strategy.project_id}`
          : '项目策略'
      : '平台运行策略'

  return (
    <section
      id={sectionId}
      className="scroll-mt-16 rounded-2xl border border-line bg-sunken/45 p-4 sm:col-span-2 sm:p-5"
    >
      <div className="mb-4 flex items-start gap-2.5">
        <span
          aria-hidden="true"
          className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary"
        >
          <FileText size={16} strokeWidth={1.75} />
        </span>
        <div>
          <h3 className="text-sm font-semibold text-fg">基础信息</h3>
          <p className="mt-0.5 text-xs text-fg-3">
            定义策略名称与运维职责说明，便于团队识别与审计追踪。
          </p>
        </div>
      </div>

      {/* 编辑态且未隐藏范围时：展示只读策略元信息卡 */}
      {isEdit && strategy && !hideScope && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-card px-4 py-3 shadow-2xs">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <EnumTag enumDef={AlertScope} value={strategy.scope} />
              <span className="rounded-md bg-sunken px-2 py-0.5 text-xs font-medium text-fg-2">
                {strategyKindLabel}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-fg-3">
                <Lock size={11} strokeWidth={2} aria-hidden />
                {strategy.scope === 'project'
                  ? '生效范围与所属项目创建后不可修改'
                  : '生效范围创建后不可修改'}
              </span>
            </div>
            <span className="text-[11px] text-fg-3 tabular-nums">
              最近更新：{formatDateTime(strategy.updated_at)}
            </span>
          </div>

          <EnumTag
            enumDef={AlertStrategyStatus}
            value={strategy.enabled ? 'enabled' : 'disabled'}
          />
        </div>
      )}

      {(isEdit || hideScope) && (
        <>
          <Form.Item name="scope" hidden>
            <Input />
          </Form.Item>
          <Form.Item name="project_id" hidden>
            <Input />
          </Form.Item>
        </>
      )}

      <Form.Item
        name="name"
        label="策略名称"
        required
        rules={[zodRule(shape.name)]}
        className="mb-3.5"
      >
        <Input placeholder={namePlaceholder} maxLength={128} showCount />
      </Form.Item>

      {!isEdit && !hideScope && (
        <Form.Item name="scope" rules={[zodRule(shape.scope)]} className="mb-3.5">
          <ScopeRadioCards onScopeChange={onScopeChange} />
        </Form.Item>
      )}

      {!isEdit && !hideScope && currentScope === 'project' && (
        <Form.Item
          name="project_id"
          label="所属项目"
          required
          rules={[{ required: true, message: '请选择所属项目' }]}
          className="mb-3.5"
          extra="选择该策略生效的项目；通知接收人将自动限制为所选项目的成员。"
        >
          <ProjectSelect
            enabled={projectSelectEnabled}
            allowClear
            placeholder="请选择所属项目"
            onProjectChange={onProjectChange}
          />
        </Form.Item>
      )}

      <Form.Item
        name="description"
        label="策略描述"
        rules={[zodRule(shape.description)]}
        className="mb-0"
      >
        <Input.TextArea
          rows={2}
          placeholder="说明该策略的监控范围、适用场景与值班处置职责（选填）"
          maxLength={500}
          showCount
        />
      </Form.Item>
    </section>
  )
}
