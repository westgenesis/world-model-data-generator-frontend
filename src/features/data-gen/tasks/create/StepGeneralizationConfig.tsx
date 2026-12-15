import { Alert } from 'antd'
import type { RefObject } from 'react'
import type { Seed } from '@/api/seeds'
import { SeedPicker } from '@/components/seed-picker'
import { GeneralizationRowsEditor } from './GeneralizationRowsEditor'
import { SeedOverviewCard } from './SeedOverviewCard'
import type { DraftConfigRow } from './types'

interface StepGeneralizationConfigProps {
  /** 当前任务所属项目 ID（用于过滤种子列表与种子数据集） */
  projectId: number | undefined
  /** 当前选中的种子 ID */
  seedId: number | null
  /** 已选种子对象（用于回显） */
  selectedSeed: Seed | null
  /** 泛化配置行列表 */
  configRows: DraftConfigRow[]
  /** 校验错误提示（如未选择种子或视角描述未填完） */
  validationError: string | null
  /** 是否在配置行内展示字段级必填错误态 */
  showRowValidation?: boolean
  /** 选中种子变化回调 */
  onSeedChange: (seedId: number | null, seed: Seed | null) => void
  /** 配置行变化回调 */
  onConfigRowsChange: (rows: DraftConfigRow[]) => void
  /** 步骤标题引用 */
  headingRef?: RefObject<HTMLHeadingElement | null>
}

/**
 * 第 3 步：增强泛化配置（单选处理完成的种子 + 种子概览指标卡 + 多行外观配置）
 * @param props - 项目 ID、已选种子、配置行及变更回调
 */
export const StepGeneralizationConfig = ({
  projectId,
  seedId,
  selectedSeed,
  configRows,
  validationError,
  showRowValidation = false,
  onSeedChange,
  onConfigRowsChange,
  headingRef,
}: StepGeneralizationConfigProps) => (
  <div className="space-y-6">
    <div>
      <h2 ref={headingRef} tabIndex={-1} className="text-base font-semibold text-fg outline-none">
        增强泛化配置
      </h2>
      <p className="mt-1 text-sm text-fg-2">
        选择 1 个当前项目下已处理完成的种子片段，并配置本次要泛化生成的环境外观参数行。
      </p>
    </div>

    {validationError && <Alert type="error" showIcon title={validationError} />}

    {/* 种子数据选择（单选，按当前项目过滤且锁定 status=registered，支持 scene / control 双 Tab） */}
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-fg">
            输入种子数据 <span className="text-danger">*</span>
          </h3>
          <p className="mt-0.5 text-xs text-fg-3">
            泛化任务单选 1 个已处理完成的种子片段作为输入原料；选中后自动展示种子核心构成摘要。
          </p>
        </div>
      </div>

      <SeedPicker
        mode="single"
        projectId={projectId}
        dataTypeFilter="scene"
        statusFilter="registered"
        lockStatusFilter
        value={seedId}
        initialSeeds={selectedSeed ? [selectedSeed] : []}
        placeholder="请选择 1 个当前项目下已处理完成的种子片段"
        modalTitle="选择泛化种子数据"
        onChange={onSeedChange}
      />

      {seedId !== null && <SeedOverviewCard seedId={seedId} />}
    </section>

    {/* 泛化配置行 */}
    <section className="border-t border-line pt-6">
      <GeneralizationRowsEditor
        rows={configRows}
        showValidation={showRowValidation}
        onChange={onConfigRowsChange}
      />
    </section>
  </div>
)
