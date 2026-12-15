import { Descriptions } from 'antd'
import { ArrowRight, Check } from 'lucide-react'
import { Fragment } from 'react'
import type { SeedCallStats, SeedLineage } from '@/api/seeds'
import { SectionCard } from '@/components/SectionCard'
import { EMPTY_TEXT, formatDateTime, formatNumber } from '@/lib/format'

interface SeedStatsAndLineageCardsProps {
  /** 调用统计卡数据 */
  callStats: SeedCallStats
  /** 血缘追踪卡数据 */
  lineage: SeedLineage
}

/** 血缘链路节点配置 */
const LINEAGE_NODES = [
  { key: 'raw', label: '原始资产', state: 'done' as const },
  { key: 'ingest', label: '接入任务', state: 'done' as const },
  { key: 'process', label: '数据处理', state: 'done' as const },
  { key: 'current', label: '本片段（种子）', state: 'current' as const },
  { key: 'downstream', label: '切片 / 生成任务', state: 'next' as const },
  { key: 'synthetic', label: '合成数据', state: 'next' as const },
]

/**
 * 种子详情页第 3 行两卡：调用统计 + 血缘追踪
 * @param props - callStats 与 lineage 数据
 */
export const SeedStatsAndLineageCards = ({ callStats, lineage }: SeedStatsAndLineageCardsProps) => {
  const hasUpstream = lineage.upstream.length > 0
  const hasDownstream = lineage.downstream.length > 0

  return (
    <>
      <SectionCard title="调用统计" sub="被引用次数含关联生成任务与切片" className="h-full">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-line bg-sunken/50 p-3.5">
            <div className="text-xs text-fg-3">被引用次数</div>
            <div className="mt-1.5 text-2xl font-semibold text-fg tabular-nums">
              {formatNumber(callStats.reference_count)}
            </div>
          </div>

          <div className="rounded-xl border border-line bg-sunken/50 p-3.5">
            <div className="text-xs text-fg-3">关联生成任务</div>
            <div className="mt-1.5 text-2xl font-semibold text-primary tabular-nums">
              {formatNumber(callStats.gen_task_count)}
            </div>
          </div>

          <div className="rounded-xl border border-line bg-sunken/50 p-3.5">
            <div className="text-xs text-fg-3">关联场景资源</div>
            <div className="mt-1.5 text-2xl font-semibold text-purple tabular-nums">
              {formatNumber(callStats.gen_scene_count)}
            </div>
          </div>

          <div className="rounded-xl border border-line bg-sunken/50 p-3.5">
            <div className="text-xs text-fg-3">最近调用</div>
            <div className="mt-2 text-sm font-medium text-fg tabular-nums">
              {formatDateTime(callStats.last_called_at)}
            </div>
          </div>
        </div>
      </SectionCard>

      <SectionCard title="血缘追踪" sub="系统在各环节自动写入，无需人工维护" className="h-full">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {LINEAGE_NODES.map((node, index) => {
              const isDone = node.state === 'done' && hasUpstream
              const isCurrent = node.state === 'current'
              const isNextActive = node.state === 'next' && hasDownstream

              const nodeClass = isCurrent
                ? 'border-primary/40 bg-primary-soft font-medium text-primary'
                : isDone
                  ? 'border-success/35 bg-success-soft text-success'
                  : isNextActive
                    ? 'border-purple/35 bg-purple-soft text-purple'
                    : 'border-line bg-sunken text-fg-3'

              return (
                <Fragment key={node.key}>
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs ${nodeClass}`}
                  >
                    {isDone && <Check size={12} strokeWidth={2.2} aria-hidden />}
                    {node.label}
                  </span>
                  {index < LINEAGE_NODES.length - 1 && (
                    <ArrowRight size={13} strokeWidth={1.75} className="text-fg-3" aria-hidden />
                  )}
                </Fragment>
              )
            })}
          </div>

          <Descriptions column={1} size="small" styles={{ label: { width: 64 } }}>
            <Descriptions.Item label="上游">
              {hasUpstream ? (
                <span className="break-all text-fg-2">{lineage.upstream.join(' · ')}</span>
              ) : (
                <span className="text-fg-3">{EMPTY_TEXT}</span>
              )}
            </Descriptions.Item>
            <Descriptions.Item label="下游">
              {hasDownstream ? (
                <span className="break-all text-fg-2">{lineage.downstream.join(' · ')}</span>
              ) : (
                <span className="text-fg-3">暂无下游引用</span>
              )}
            </Descriptions.Item>
          </Descriptions>
        </div>
      </SectionCard>
    </>
  )
}
