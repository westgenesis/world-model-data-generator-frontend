import { useQuery } from '@tanstack/react-query'
import { Button, Tag } from 'antd'
import { Plus, RefreshCw, Sprout, Trash2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Seed } from '@/api/seeds'
import { seedDetailQueryOptions } from '@/api/seeds'
import { EnumTag } from '@/components/EnumTag'
import type { SeedStatus } from '@/constants/enums'
import { SeedDataType, SeedStatus as SeedStatusEnum } from '@/constants/enums'
import { EMPTY_TEXT, formatBytes } from '@/lib/format'
import { SeedPickerModal } from './SeedPickerModal'
import {
  formatSeedDurationAndFrames,
  getSeedDisplayName,
  isKnownSeedDataType,
} from './seed-display'

export interface SeedPickerCommonProps {
  /** 限定所属项目 ID */
  projectId?: number
  /** 默认 / 限定的种子状态（如仅允许已注册 'registered'） */
  statusFilter?: SeedStatus
  /** 是否锁定状态筛选（锁定后弹窗内不可切换状态） */
  lockStatusFilter?: boolean
  /** 是否禁用 */
  disabled?: boolean
  /** 空态占位说明 */
  placeholder?: string
  /** 触发按钮文案 */
  triggerText?: string
  /** 弹窗标题 */
  modalTitle?: string
  /** 外部预先提供的种子对象缓存（用于回显） */
  initialSeeds?: Seed[]
}

export interface SingleSeedPickerProps extends SeedPickerCommonProps {
  /** 单选模式 */
  mode: 'single'
  /** 已选种子 ID */
  value?: number | null
  /** 选中变化回调 */
  onChange?: (value: number | null, selectedSeed: Seed | null) => void
}

export interface MultipleSeedPickerProps extends SeedPickerCommonProps {
  /** 多选模式 */
  mode: 'multiple'
  /** 已选种子 ID 列表 */
  value?: number[]
  /** 最多可选条数 */
  maxCount?: number
  /** 选中变化回调 */
  onChange?: (value: number[], selectedSeeds: Seed[]) => void
}

export type SeedPickerProps = SingleSeedPickerProps | MultipleSeedPickerProps

/**
 * 通用种子数据选择组件：支持单选（mode="single"）与多选（mode="multiple"），
 * 表单内展示已选种子摘要卡片，点击打开带数据集与多维筛选的宽弹窗选择器
 * @param props - 选择模式、受控值、项目与状态筛选约束及变更回调
 */
export const SeedPicker = (props: SeedPickerProps) => {
  const {
    mode,
    projectId,
    statusFilter,
    lockStatusFilter = false,
    disabled = false,
    placeholder,
    triggerText,
    modalTitle,
    initialSeeds = [],
  } = props

  const [modalOpen, setModalOpen] = useState(false)
  const [seedCache, setSeedCache] = useState<Map<number, Seed>>(
    () => new Map(initialSeeds.map((seed) => [seed.id, seed])),
  )

  const selectedIds = useMemo(() => {
    if (mode === 'single') {
      return props.value !== null && props.value !== undefined ? [props.value] : []
    }
    return props.value ?? []
  }, [mode, props.value])

  /** 单选模式下若本地缓存无对应种子详情，自动查接口补全回显 */
  const singleIdToFetch =
    mode === 'single' && selectedIds[0] !== undefined && !seedCache.has(selectedIds[0])
      ? selectedIds[0]
      : undefined

  const { data: fetchedSingleSeed } = useQuery(
    seedDetailQueryOptions(singleIdToFetch, singleIdToFetch !== undefined),
  )

  /** 合并初始缓存、交互缓存与单选兜底详情 */
  const knownSeeds = useMemo(() => {
    const next = new Map<number, Seed>()
    for (const seed of initialSeeds) next.set(seed.id, seed)
    for (const [id, seed] of seedCache.entries()) next.set(id, seed)
    if (fetchedSingleSeed) next.set(fetchedSingleSeed.id, fetchedSingleSeed)
    return next
  }, [initialSeeds, seedCache, fetchedSingleSeed])

  /** 弹窗确认选择 */
  const handleConfirm = (ids: number[], seeds: Seed[]) => {
    setSeedCache((prev) => {
      const next = new Map(prev)
      for (const seed of seeds) next.set(seed.id, seed)
      return next
    })
    setModalOpen(false)
    if (mode === 'single') {
      const firstId = ids[0] ?? null
      const firstSeed = firstId !== null ? (seeds.find((s) => s.id === firstId) ?? null) : null
      props.onChange?.(firstId, firstSeed)
    } else {
      props.onChange?.(ids, seeds)
    }
  }

  /** 移除单条已选种子 */
  const handleRemoveOne = (targetId: number) => {
    if (disabled) return
    if (mode === 'single') {
      props.onChange?.(null, null)
      return
    }
    const nextIds = selectedIds.filter((id) => id !== targetId)
    const nextSeeds = nextIds
      .map((id) => knownSeeds.get(id))
      .filter((item): item is Seed => item !== undefined)
    props.onChange?.(nextIds, nextSeeds)
  }

  /** 清空全部已选种子 */
  const handleClearAll = () => {
    if (disabled) return
    if (mode === 'single') {
      props.onChange?.(null, null)
    } else {
      props.onChange?.([], [])
    }
  }

  const defaultPlaceholder =
    placeholder ??
    (mode === 'single' ? '尚未选择种子片段，请点击右侧按钮挑选' : '尚未选择种子片段，支持多选')

  const defaultTriggerText =
    triggerText ??
    (selectedIds.length > 0 ? (mode === 'single' ? '更换种子' : '继续选择') : '选择种子')

  const singleSeed =
    mode === 'single' && selectedIds[0] !== undefined ? knownSeeds.get(selectedIds[0]) : undefined

  return (
    <div className="space-y-2">
      {selectedIds.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-line-strong bg-sunken/50 px-4 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-card text-fg-3 shadow-card">
              <Sprout size={18} strokeWidth={1.75} aria-hidden />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-medium text-fg-2">{defaultPlaceholder}</div>
              {statusFilter && lockStatusFilter && (
                <div className="mt-0.5 text-xs text-fg-3">
                  仅支持选择「{SeedStatusEnum.getLabel(statusFilter)}」状态的种子片段
                </div>
              )}
            </div>
          </div>
          <Button
            type="primary"
            ghost
            disabled={disabled}
            icon={<Plus size={16} strokeWidth={1.75} />}
            onClick={() => setModalOpen(true)}
          >
            {defaultTriggerText}
          </Button>
        </div>
      ) : mode === 'single' ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary-soft/40 px-4 py-3.5">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
              <Sprout size={18} strokeWidth={1.75} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-sm font-semibold text-fg">
                  {singleSeed ? getSeedDisplayName(singleSeed) : `种子 ${selectedIds[0]}`}
                </span>
                <span className="font-mono text-xs text-fg-3 tabular-nums">{selectedIds[0]}</span>
                {singleSeed && <EnumTag enumDef={SeedStatusEnum} value={singleSeed.status} />}
                {singleSeed &&
                  (isKnownSeedDataType(singleSeed.data_type) ? (
                    <EnumTag enumDef={SeedDataType} value={singleSeed.data_type} />
                  ) : (
                    <Tag className="me-0">{singleSeed.data_type || EMPTY_TEXT}</Tag>
                  ))}
              </div>
              {singleSeed && (
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-2 tabular-nums">
                  <span>
                    时长 / 帧数：
                    {formatSeedDurationAndFrames(singleSeed.duration_sec, singleSeed.frames)}
                  </span>
                  <span>体积：{formatBytes(singleSeed.size_bytes)}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              size="small"
              disabled={disabled}
              icon={<RefreshCw size={14} strokeWidth={1.75} />}
              onClick={() => setModalOpen(true)}
            >
              {defaultTriggerText}
            </Button>
            <Button
              size="small"
              type="text"
              danger
              disabled={disabled}
              icon={<Trash2 size={14} strokeWidth={1.75} />}
              onClick={handleClearAll}
            >
              清除
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-line bg-card p-3.5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-fg-2">
              已选择 <strong className="text-fg tabular-nums">{selectedIds.length}</strong> 条种子
              {props.maxCount !== undefined ? `（最多 ${props.maxCount} 条）` : ''}
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="small"
                disabled={disabled}
                icon={<Plus size={14} strokeWidth={1.75} />}
                onClick={() => setModalOpen(true)}
              >
                {defaultTriggerText}
              </Button>
              <Button size="small" type="text" danger disabled={disabled} onClick={handleClearAll}>
                清空
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {selectedIds.map((id) => {
              const seed = knownSeeds.get(id)
              return (
                <div
                  key={id}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-line bg-sunken px-2.5 py-1 text-xs"
                >
                  <Sprout
                    size={13}
                    strokeWidth={1.75}
                    className="shrink-0 text-primary"
                    aria-hidden
                  />
                  <span className="max-w-44 truncate font-medium text-fg">
                    {seed ? getSeedDisplayName(seed) : `种子 ${id}`}
                  </span>
                  <span className="font-mono text-fg-3 tabular-nums">{id}</span>
                  {!disabled && (
                    <button
                      type="button"
                      aria-label={`移除种子 ${id}`}
                      onClick={() => handleRemoveOne(id)}
                      className="ms-0.5 inline-flex items-center rounded p-0.5 text-fg-3 transition-colors hover:bg-card hover:text-danger"
                    >
                      <X size={12} strokeWidth={2} />
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {modalOpen && (
        <SeedPickerModal
          title={modalTitle}
          mode={mode}
          projectId={projectId}
          statusFilter={statusFilter}
          lockStatusFilter={lockStatusFilter}
          maxCount={mode === 'multiple' ? props.maxCount : undefined}
          selectedIds={selectedIds}
          knownSeeds={knownSeeds}
          onConfirm={handleConfirm}
          onCancel={() => setModalOpen(false)}
        />
      )}
    </div>
  )
}
