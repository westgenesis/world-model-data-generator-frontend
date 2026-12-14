import { Tag } from 'antd'
import { CheckCircle2, Clapperboard, Lock, Sparkles } from 'lucide-react'
import type { RefObject } from 'react'
import type { TaskType } from '@/constants/enums'

interface StepTaskTypeProps {
  /** 当前选中的任务类型 */
  value: TaskType
  /** 切换任务类型回调 */
  onChange: (taskType: TaskType) => void
  /** 步骤标题引用（切换步骤时用于聚焦） */
  headingRef?: RefObject<HTMLHeadingElement | null>
}

/**
 * 第 1 步：选择任务类型（当前开放「增强泛化」，「场景生成」置灰占位）
 * @param props - 当前选中类型、切换回调与标题聚焦引用
 */
export const StepTaskType = ({ value, onChange, headingRef }: StepTaskTypeProps) => {
  const isGeneralization = value === 'generalization'

  return (
    <div className="space-y-5">
      <div>
        <h2 ref={headingRef} tabIndex={-1} className="text-base font-semibold text-fg outline-none">
          选择任务类型
        </h2>
        <p className="mt-1 text-sm text-fg-2">
          不同任务类型对应不同的数据来源与参数结构，请先选择本次要创建的任务类型。
        </p>
      </div>

      <div role="radiogroup" aria-label="任务类型" className="grid gap-4 md:grid-cols-2">
        {/* 增强泛化（可用） */}
        <button
          type="button"
          role="radio"
          aria-checked={isGeneralization}
          onClick={() => onChange('generalization')}
          className={`group relative flex flex-col rounded-xl border p-5 text-left transition-all focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:outline-none ${
            isGeneralization
              ? 'border-primary bg-primary-soft/50 shadow-card'
              : 'border-line bg-card hover:border-primary/50'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <span
              className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${
                isGeneralization ? 'bg-primary text-white' : 'bg-purple-soft text-purple'
              }`}
            >
              <Sparkles size={20} strokeWidth={1.75} aria-hidden />
            </span>
            <div className="flex items-center gap-2">
              <Tag color="purple" className="me-0">
                泛化
              </Tag>
              {isGeneralization && (
                <CheckCircle2 size={20} strokeWidth={2} className="text-primary" aria-hidden />
              )}
            </div>
          </div>

          <div className="mt-4 text-base font-semibold text-fg">增强泛化</div>
          <p className="mt-1.5 text-sm leading-relaxed text-fg-2">
            基于单个已注册种子片段，通过配置多组时段、天气、强度与地域场景等外观参数，批量产出多样化的泛化合成片段。
          </p>

          <div className="mt-4 flex flex-wrap gap-1.5 pt-2">
            <Tag className="me-0">单选种子输入</Tag>
            <Tag className="me-0">多行外观组合</Tag>
            <Tag className="me-0">保留几何与真值</Tag>
          </div>
        </button>

        {/* 场景生成（置灰禁用） */}
        <div
          role="radio"
          aria-checked={false}
          aria-disabled="true"
          className="relative flex cursor-not-allowed flex-col rounded-xl border border-line bg-sunken/70 p-5 text-left opacity-65 select-none"
        >
          <div className="flex items-start justify-between gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-card text-fg-3">
              <Clapperboard size={20} strokeWidth={1.75} aria-hidden />
            </span>
            <div className="flex items-center gap-1.5">
              <Tag className="me-0">生成</Tag>
              <Tag
                icon={<Lock size={11} strokeWidth={1.75} className="me-1 inline" />}
                className="me-0"
              >
                暂未开放
              </Tag>
            </div>
          </div>

          <div className="mt-4 text-base font-semibold text-fg-2">场景生成</div>
          <p className="mt-1.5 text-sm leading-relaxed text-fg-3">
            基于场景编辑器构建或导入的场景资源生成全新仿真片段；当前版本暂未开放，敬请期待后续支持。
          </p>

          <div className="mt-4 flex flex-wrap gap-1.5 pt-2">
            <Tag className="me-0">场景资源输入</Tag>
            <Tag className="me-0">全流程仿真渲染</Tag>
          </div>
        </div>
      </div>
    </div>
  )
}
