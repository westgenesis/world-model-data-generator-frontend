import { Button, Segmented, Select, Tooltip } from 'antd'
import { AlertTriangle, Check, Link2, RefreshCw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import {
  isDrivableLaneType,
  isLaneMatchingOrientation,
  laneTravelOrientation,
  resolveTrafficLightBindings,
  sectionLanesAt,
} from '../../core/opendrive/signal-lanes'
import type { Lane, Road, SignalValidity } from '../../core/opendrive/types'
import {
  addTrafficLightRoadReference,
  matchTrafficLightLanesToOrientation,
  removeTrafficLightRoadReference,
  setTrafficLightLaneMode,
  toggleTrafficLightLane,
} from '../../hooks/signal-lane-actions'
import type { ResolvedTrafficLight, RoadModel } from '../../hooks/use-scene-model'
import { useSceneEditorStore } from '../../stores/scene-editor-store'
import { Hint } from './fields'

/** 格式化 <validity> 区间标签 */
const formatValidityTag = (v: SignalValidity) =>
  v.fromLane === v.toLane ? `${v.fromLane}` : `${v.fromLane}..${v.toLane}`

/** 单条道路的车道选择条（按左→右空间排布，以中心参考线分隔） */
const LaneChipStrip = ({
  road,
  lanes,
  boundIds,
  orientation,
  mode,
  showAllTypes,
  onToggle,
}: {
  road: Road
  lanes: readonly Lane[]
  boundIds: ReadonlySet<number>
  orientation: '+' | '-' | 'none'
  mode: 'all' | 'explicit'
  showAllTypes: boolean
  onToggle: (laneId: number) => void
}) => {
  const visible = lanes.filter(
    (l) => showAllTypes || isDrivableLaneType(l.type) || boundIds.has(l.id),
  )
  const leftLanes = visible.filter((l) => l.id > 0)
  const rightLanes = visible.filter((l) => l.id < 0)

  const renderChip = (lane: Lane) => {
    const active = boundIds.has(lane.id)
    const dir = laneTravelOrientation(road, lane.id)
    const matchesDir = isLaneMatchingOrientation(road, lane.id, orientation)
    const drivable = isDrivableLaneType(lane.type)
    const tip = `车道 ${lane.id}（${lane.type}，${dir === '+' ? '顺参考线 +' : '逆参考线 -'}）${
      active && !matchesDir ? ' · 与当前生效方向相反' : ''
    }`
    return (
      <Tooltip key={lane.id} title={tip}>
        <button
          type="button"
          onClick={() => onToggle(lane.id)}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
            active
              ? !matchesDir
                ? 'border-warning bg-warning-soft text-warning'
                : mode === 'all'
                  ? 'border-primary/40 bg-primary-soft/70 text-primary'
                  : 'border-primary bg-primary-soft font-medium text-primary'
              : drivable
                ? 'border-line bg-card text-fg-2 hover:border-primary/50 hover:text-fg'
                : 'border-dashed border-line bg-sunken text-fg-3 hover:border-primary/40'
          }`}
        >
          {active && <Check size={11} strokeWidth={2.2} />}
          <span>{lane.id}</span>
        </button>
      </Tooltip>
    )
  }

  if (!visible.length) {
    return <span className="text-[11px] text-fg-3">当前车道段无可用车道</span>
  }

  return (
    <div className="flex flex-wrap items-center gap-1">
      {leftLanes.map(renderChip)}
      {leftLanes.length > 0 && rightLanes.length > 0 && (
        <Tooltip title="道路中心参考线（车道 0）">
          <span className="mx-0.5 h-4 w-px bg-line" />
        </Tooltip>
      )}
      {rightLanes.map(renderChip)}
    </div>
  )
}

/**
 * 红绿灯车道关联配置区（遵循 ASAM OpenDRIVE <validity> 与跨道路 <signalReference> 标准）
 * @param props.item - 当前选中的红绿灯
 * @param props.road - 路网派生模型
 * @param props.run - 统一错误捕获执行器
 */
export const TrafficLightLanes = ({
  item,
  road,
  run,
}: {
  item: ResolvedTrafficLight
  road: RoadModel
  run: (fn: () => void) => void
}) => {
  const lanePickMode = useSceneEditorStore((s) => s.lanePickMode)
  const setUi = useSceneEditorStore((s) => s.setUi)
  const [showNonDriving, setShowNonDriving] = useState(false)

  const { roadId, signal: sig } = item
  const primaryRoad = road.network.roads.find((r) => r.id === roadId)
  const bindings = resolveTrafficLightBindings(road.network, roadId, sig)
  const { primary, references } = bindings

  const sectionInfo = primaryRoad ? sectionLanesAt(primaryRoad, sig.s) : undefined
  const hasNonDriving = sectionInfo?.lanes.some((l) => !isDrivableLaneType(l.type)) ?? false
  const primaryBoundSet = new Set(primary?.laneIds ?? [])
  const hasWarning =
    (primary?.directionConflictLaneIds.length ?? 0) > 0 || (primary?.missingLaneIds.length ?? 0) > 0

  const referencedRoadIds = new Set([roadId, ...references.map((r) => r.roadId)])
  const availableRefRoads = road.network.roads
    .filter((r) => !referencedRoadIds.has(r.id) && r.laneSections.length > 0)
    .map((r) => ({
      value: r.id,
      label: r.name ? `道路 ${r.id} · ${r.name}` : `道路 ${r.id}`,
    }))

  return (
    <section className="flex flex-col gap-2.5 border-t border-line pt-3">
      <div className="flex items-center justify-between gap-1">
        <h3 className="flex items-center gap-1 text-xs font-medium text-fg-3">
          关联车道
          <Hint title="遵循 ASAM OpenDRIVE 标准：本道路写入 <signal>/<validity fromLane toLane>，跨道路写入目标道路的 <signalReference>/<validity>" />
        </h3>
        <Tooltip title={lanePickMode ? '退出画布点选模式（Esc）' : '在画布上直接点击车道切换关联'}>
          <Button
            size="small"
            type={lanePickMode ? 'primary' : 'default'}
            icon={<Link2 size={13} strokeWidth={1.75} />}
            onClick={() => setUi({ lanePickMode: !lanePickMode, tool: 'select' })}
          >
            {lanePickMode ? '点选中' : '画布点选'}
          </Button>
        </Tooltip>
      </div>

      <Segmented<'all' | 'explicit'>
        size="small"
        block
        value={sig.validities.length === 0 ? 'all' : 'explicit'}
        options={[
          { value: 'all', label: '按方向全车道' },
          { value: 'explicit', label: '指定车道' },
        ]}
        onChange={(mode) => run(() => setTrafficLightLaneMode(roadId, sig.id, mode))}
      />

      {primaryRoad && sectionInfo && (
        <div className="flex flex-col gap-1.5 rounded-lg border border-line bg-sunken/50 p-2">
          <div className="flex items-center justify-between gap-1 text-[11px] text-fg-3">
            <span>
              本道路 {roadId}
              {primaryRoad.name ? ` · ${primaryRoad.name}` : ''}
            </span>
            {hasNonDriving && (
              <button
                type="button"
                onClick={() => setShowNonDriving((v) => !v)}
                className="cursor-pointer text-primary hover:underline"
              >
                {showNonDriving ? '仅机动车道' : '显示全部车道'}
              </button>
            )}
          </div>

          <LaneChipStrip
            road={primaryRoad}
            lanes={sectionInfo.lanes}
            boundIds={primaryBoundSet}
            orientation={sig.orientation}
            mode={primary?.mode ?? 'all'}
            showAllTypes={showNonDriving}
            onToggle={(laneId) => run(() => toggleTrafficLightLane(roadId, sig.id, roadId, laneId))}
          />

          <div className="flex flex-wrap items-center gap-1 pt-0.5 font-mono text-[10px] text-fg-3">
            {sig.validities.length === 0 ? (
              <span>OpenDRIVE: 无 &lt;validity&gt;（对 {sig.orientation} 向全车道生效）</span>
            ) : (
              sig.validities.map((v, i) => (
                <span key={i} className="rounded bg-card px-1.5 py-0.5 text-fg-2">
                  validity {formatValidityTag(v)}
                </span>
              ))
            )}
          </div>
        </div>
      )}

      {hasWarning && (
        <div className="flex flex-col gap-1.5 rounded-lg border border-warning/40 bg-warning-soft px-2.5 py-2 text-[11px] text-warning">
          <div className="flex items-start gap-1.5">
            <AlertTriangle size={13} strokeWidth={1.75} className="mt-0.5 shrink-0" />
            <span>
              {primary?.missingLaneIds.length
                ? `包含不存在的车道（${primary.missingLaneIds.join(', ')}）`
                : `所选车道（${primary?.directionConflictLaneIds.join(', ')}）与生效方向（${sig.orientation}）相反`}
            </span>
          </div>
          <Button
            size="small"
            icon={<RefreshCw size={12} strokeWidth={1.75} />}
            onClick={() => run(() => matchTrafficLightLanesToOrientation(roadId, sig.id))}
          >
            按当前方向匹配同向车道
          </Button>
        </div>
      )}

      {/* 跨道路关联（OpenDRIVE <signalReference>） */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[11px] text-fg-3">
          <span className="flex items-center gap-1">
            跨道路关联
            <Hint title="当同一物理红绿灯同时控制路口内其他道路（如连接道或相邻进口道）时，按 OpenDRIVE 标准在目标道路写入 <signalReference>" />
          </span>
          {references.length > 0 && <span>{references.length} 条道路</span>}
        </div>

        {references.map(({ roadId: refRoadId, ref, binding }) => {
          const targetRoad = road.network.roads.find((r) => r.id === refRoadId)
          const refInfo = targetRoad ? sectionLanesAt(targetRoad, ref.s) : undefined
          if (!targetRoad || !refInfo) return null
          return (
            <div
              key={refRoadId}
              className="flex flex-col gap-1.5 rounded-lg border border-line bg-sunken/40 p-2"
            >
              <div className="flex items-center justify-between gap-1 text-[11px]">
                <span className="min-w-0 truncate font-medium text-fg-2">
                  道路 {refRoadId}
                  {targetRoad.name ? ` · ${targetRoad.name}` : ''}
                </span>
                <Tooltip title={`移除道路 ${refRoadId} 的跨道路关联`}>
                  <Button
                    type="text"
                    size="small"
                    danger
                    aria-label={`移除道路 ${refRoadId} 关联`}
                    icon={<Trash2 size={12} strokeWidth={1.75} />}
                    onClick={() => run(() => removeTrafficLightRoadReference(sig.id, refRoadId))}
                  />
                </Tooltip>
              </div>
              <LaneChipStrip
                road={targetRoad}
                lanes={refInfo.lanes}
                boundIds={new Set(binding.laneIds)}
                orientation={ref.orientation}
                mode={binding.mode}
                showAllTypes={false}
                onToggle={(laneId) =>
                  run(() => toggleTrafficLightLane(roadId, sig.id, refRoadId, laneId))
                }
              />
            </div>
          )
        })}

        {availableRefRoads.length > 0 && (
          <Select<string>
            size="small"
            showSearch
            optionFilterProp="label"
            placeholder="添加跨道路关联（signalReference）"
            value={null}
            options={availableRefRoads}
            onChange={(targetRoadId) =>
              run(() => addTrafficLightRoadReference(roadId, sig.id, targetRoadId))
            }
          />
        )}
      </div>
    </section>
  )
}
