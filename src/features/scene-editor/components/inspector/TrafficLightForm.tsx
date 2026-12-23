import { Button, Popconfirm, Segmented, Select, Tooltip } from 'antd'
import { Code2, Copy, Plus, Trash2 } from 'lucide-react'
import type { TrafficLightKind, TrafficLightMount } from '../../core/opendrive/types'
import type { SimpleSignalPhase } from '../../core/openscenario/signals'
import {
  DEFAULT_SIGNAL_PHASES,
  findSignalTiming,
  SIGNAL_LAMP_LABELS,
  SIGNAL_TIMING_PRESETS,
  signalStateAt,
} from '../../core/openscenario/signals'
import type { SignalLampState } from '../../core/openscenario/types'
import {
  deleteRoadItem,
  duplicateRoadItem,
  patchRoadSignal,
  updateTrafficLightTiming,
} from '../../hooks/road-actions'
import type { ResolvedTrafficLight, RoadModel, SceneModel } from '../../hooks/use-scene-model'
import { useSceneEditorStore } from '../../stores/scene-editor-store'
import { Field, Hint, NumberField, TextField } from './fields'
import { TrafficLightLanes } from './TrafficLightLanes'

const deg = (r: number) => (r * 180) / Math.PI
const rad = (d: number) => (d * Math.PI) / 180

const LIGHT_KIND_OPTIONS: { value: TrafficLightKind; label: string }[] = [
  { value: 'standard', label: '标准三灯' },
  { value: 'straight', label: '直行箭头灯' },
  { value: 'left', label: '左转箭头灯' },
  { value: 'right', label: '右转箭头灯' },
]

const ORIENTATION_OPTIONS: { value: '+' | '-' | 'none'; label: string }[] = [
  { value: '+', label: '顺参考线 (+)' },
  { value: '-', label: '逆参考线 (-)' },
  { value: 'none', label: '双向 (none)' },
]

const LAMP_COLOR: Record<SignalLampState, string> = {
  red: '#ef4444',
  yellow: '#f59e0b',
  green: '#22c55e',
  'red-yellow': '#f97316',
  'flashing-yellow': '#eab308',
  off: '#94a3b8',
}

const LAMP_OPTIONS: { value: SignalLampState; label: string }[] = (
  ['green', 'yellow', 'red', 'red-yellow', 'flashing-yellow', 'off'] as SignalLampState[]
).map((value) => ({ value, label: SIGNAL_LAMP_LABELS[value] }))

/** 底部公共操作：复制 + XML 定位 + 删除 */
export const RoadItemFooter = ({
  kind,
  roadId,
  id,
  name,
  run,
  onLocateXodr,
  onLocateXosc,
}: {
  kind: 'object' | 'signal'
  roadId: string
  id: string
  name: string
  run: (fn: () => void) => void
  onLocateXodr: () => void
  onLocateXosc?: () => void
}) => (
  <div className="flex flex-col gap-2 border-t border-line pt-3">
    <div className="flex flex-wrap gap-1.5">
      <Button
        size="small"
        icon={<Copy size={13} strokeWidth={1.75} />}
        onClick={() => run(() => duplicateRoadItem({ kind, roadId, id }))}
      >
        复制
      </Button>
      <Button size="small" icon={<Code2 size={13} strokeWidth={1.75} />} onClick={onLocateXodr}>
        XODR 定位
      </Button>
      {onLocateXosc && (
        <Button size="small" icon={<Code2 size={13} strokeWidth={1.75} />} onClick={onLocateXosc}>
          配时 XML
        </Button>
      )}
    </div>
    <Popconfirm
      title={`删除 ${name}？`}
      description={kind === 'signal' ? '将同步移除该红绿灯配时，可撤销恢复' : '可通过撤销恢复'}
      onConfirm={() => run(() => deleteRoadItem({ kind, roadId, id }))}
    >
      <Button danger size="small" icon={<Trash2 size={14} strokeWidth={1.75} />}>
        删除
      </Button>
    </Popconfirm>
  </div>
)

/** 红绿灯实时状态、车道关联与配时属性表单 */
export const TrafficLightForm = ({
  item,
  road,
  scene,
  run,
}: {
  item: ResolvedTrafficLight
  road: RoadModel
  scene: SceneModel | undefined
  run: (fn: () => void) => void
}) => {
  const time = useSceneEditorStore((s) => s.time)
  const setUi = useSceneEditorStore((s) => s.setUi)
  const { roadId, signal: sig } = item
  const controllers = scene?.scenario.trafficSignalControllers ?? []
  const plan = findSignalTiming(controllers, sig.id)
  const state = signalStateAt(controllers, scene?.scenario.initSignalStates, sig.id, time)

  const commitPhases = (phases: SimpleSignalPhase[], delay = plan?.delay ?? 0) => {
    run(() => updateTrafficLightTiming(sig.id, phases, delay))
  }

  return (
    <div className="flex flex-col gap-4 p-3">
      <section className="grid grid-cols-2 gap-x-2 gap-y-2.5">
        <div className="col-span-full flex items-center justify-between gap-1">
          <h3 className="text-xs font-medium text-fg-3">红绿灯属性</h3>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sunken px-2 py-0.5 text-[11px] font-medium text-fg">
            <span
              className="inline-block size-2 rounded-full"
              style={{ backgroundColor: state.lit ? LAMP_COLOR[state.lamp] : LAMP_COLOR.off }}
            />
            {SIGNAL_LAMP_LABELS[state.lamp]}
            {state.hasTiming && (
              <span className="text-fg-3 tabular-nums">{state.remaining.toFixed(1)}s</span>
            )}
          </span>
        </div>

        <Field label="名称" wide>
          <TextField
            value={sig.name}
            placeholder={`红绿灯 ${sig.id}`}
            onCommit={(name) =>
              run(() => patchRoadSignal(roadId, sig.id, { name }, '修改红绿灯名称'))
            }
          />
        </Field>

        <Field label="灯型" wide>
          <Select<TrafficLightKind>
            size="small"
            value={sig.lightKind}
            options={LIGHT_KIND_OPTIONS}
            onChange={(lightKind) =>
              run(() => patchRoadSignal(roadId, sig.id, { lightKind }, '修改信号灯类型'))
            }
          />
        </Field>

        <Field label="安装方式" wide>
          <Segmented<TrafficLightMount>
            size="small"
            block
            value={sig.mount}
            options={[
              { value: 'cantilever', label: '悬臂式' },
              { value: 'pole', label: '立柱式' },
            ]}
            onChange={(mount) =>
              run(() =>
                patchRoadSignal(
                  roadId,
                  sig.id,
                  {
                    mount,
                    zOffset: mount === 'cantilever' ? 5.2 : 3.0,
                    armLength: mount === 'cantilever' ? sig.armLength || 4.5 : 0,
                  },
                  '修改信号灯安装方式',
                ),
              )
            }
          />
        </Field>

        {sig.mount === 'cantilever' && (
          <Field label="悬臂长 m" hint="正值向所控车流左侧伸出，负值向右侧伸出">
            <NumberField
              value={sig.armLength}
              min={-15}
              max={15}
              step={0.5}
              onCommit={(armLength) =>
                run(() => patchRoadSignal(roadId, sig.id, { armLength }, '修改红绿灯悬臂长'))
              }
            />
          </Field>
        )}
        <Field label="安装高度 m" wide={sig.mount !== 'cantilever'}>
          <NumberField
            value={sig.zOffset}
            min={0}
            max={15}
            step={0.2}
            onCommit={(zOffset) =>
              run(() => patchRoadSignal(roadId, sig.id, { zOffset }, '修改红绿灯安装高度'))
            }
          />
        </Field>

        <Field label="生效方向" hint="决定信号灯面向哪一侧驶来的车流">
          <Select<'+' | '-' | 'none'>
            size="small"
            value={sig.orientation}
            options={ORIENTATION_OPTIONS}
            onChange={(orientation) =>
              run(() => patchRoadSignal(roadId, sig.id, { orientation }, '修改红绿灯朝向'))
            }
          />
        </Field>
        <Field label="角度微调 °">
          <NumberField
            value={deg(sig.hOffset)}
            step={5}
            precision={1}
            onCommit={(d) =>
              run(() => patchRoadSignal(roadId, sig.id, { hOffset: rad(d) }, '修改红绿灯偏航角'))
            }
          />
        </Field>

        <Field label={`道路 ${roadId} · s m`}>
          <NumberField
            value={sig.s}
            min={0}
            step={0.5}
            onCommit={(s) => run(() => patchRoadSignal(roadId, sig.id, { s }, '修改红绿灯位置'))}
          />
        </Field>
        <Field label="横向 t m">
          <NumberField
            value={sig.t}
            step={0.25}
            onCommit={(t) => run(() => patchRoadSignal(roadId, sig.id, { t }, '修改红绿灯位置'))}
          />
        </Field>
      </section>

      <TrafficLightLanes item={item} road={road} run={run} />

      <section className="flex flex-col gap-2 border-t border-line pt-3">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1 text-xs font-medium text-fg-3">
            配时方案
            <Hint title="写入 OpenSCENARIO RoadNetwork/TrafficSignals，播放时间轴时实时切换灯色" />
          </h3>
          {plan && (
            <span className="text-[11px] text-fg-3 tabular-nums">
              周期 {plan.cycleDuration.toFixed(1)} s
            </span>
          )}
        </div>

        <Select
          size="small"
          placeholder="套用配时预设"
          value={null}
          options={SIGNAL_TIMING_PRESETS.map((p, i) => ({ value: i, label: p.label }))}
          onChange={(i: number) => commitPhases(SIGNAL_TIMING_PRESETS[i].phases)}
        />

        {plan ? (
          <>
            {plan.cycleDuration > 0 && (
              <div className="relative flex h-3 w-full overflow-hidden rounded-full bg-sunken">
                {plan.phases.map((p, i) => (
                  <Tooltip key={i} title={`${SIGNAL_LAMP_LABELS[p.lamp]} · ${p.duration} s`}>
                    <div
                      style={{
                        width: `${(Math.max(0, p.duration) / plan.cycleDuration) * 100}%`,
                        backgroundColor: LAMP_COLOR[p.lamp],
                      }}
                      className="h-full border-r border-card/50 last:border-r-0"
                    />
                  </Tooltip>
                ))}
                <div
                  className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-fg shadow"
                  style={{ left: `${(state.cycleTime / plan.cycleDuration) * 100}%` }}
                />
              </div>
            )}

            <Field label="起始延迟 s" hint="相位周期整体延后开始的秒数">
              <NumberField
                value={plan.delay}
                min={0}
                max={300}
                step={1}
                precision={1}
                onCommit={(delay) => commitPhases(plan.phases, delay)}
              />
            </Field>

            <div className="flex flex-col gap-1.5">
              {plan.phases.map((phase, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: LAMP_COLOR[phase.lamp] }}
                  />
                  <Select<SignalLampState>
                    size="small"
                    className="min-w-0 flex-1"
                    value={phase.lamp}
                    options={LAMP_OPTIONS}
                    onChange={(lamp) => {
                      const next = plan.phases.map((p, i) =>
                        i === idx ? { ...p, lamp, name: lamp } : p,
                      )
                      commitPhases(next)
                    }}
                  />
                  <div className="w-20 shrink-0">
                    <NumberField
                      value={phase.duration}
                      min={0.5}
                      max={600}
                      step={1}
                      precision={1}
                      suffix="s"
                      onCommit={(duration) => {
                        const next = plan.phases.map((p, i) => (i === idx ? { ...p, duration } : p))
                        commitPhases(next)
                      }}
                    />
                  </div>
                  <Button
                    type="text"
                    size="small"
                    danger
                    aria-label="删除相位"
                    disabled={plan.phases.length <= 1}
                    icon={<Trash2 size={13} strokeWidth={1.75} />}
                    onClick={() => commitPhases(plan.phases.filter((_, i) => i !== idx))}
                  />
                </div>
              ))}
            </div>

            <Button
              size="small"
              type="dashed"
              block
              icon={<Plus size={13} strokeWidth={1.75} />}
              onClick={() => {
                const last = plan.phases.at(-1)?.lamp
                const nextLamp: SignalLampState =
                  last === 'green' ? 'yellow' : last === 'yellow' ? 'red' : 'green'
                const nextDur = nextLamp === 'yellow' ? 3 : 12
                commitPhases([
                  ...plan.phases,
                  { name: nextLamp, duration: nextDur, lamp: nextLamp },
                ])
              }}
            >
              添加相位
            </Button>
          </>
        ) : (
          <div className="flex flex-col gap-2 rounded-lg border border-dashed border-line p-2.5 text-xs text-fg-3">
            <span>该红绿灯尚未配置动态配时方案</span>
            <Button
              size="small"
              type="primary"
              ghost
              onClick={() => commitPhases(DEFAULT_SIGNAL_PHASES, 0)}
            >
              启用默认配时（绿15 / 黄3 / 红12）
            </Button>
          </div>
        )}
      </section>

      <RoadItemFooter
        kind="signal"
        roadId={roadId}
        id={sig.id}
        name={sig.name || `红绿灯 ${sig.id}`}
        run={run}
        onLocateXodr={() =>
          setUi({
            xmlOpen: true,
            xmlTab: 'xodr',
            xmlFocus: { kind: 'xodr', needle: `id="${sig.id}"`, nonce: Date.now() },
          })
        }
        onLocateXosc={
          plan
            ? () =>
                setUi({
                  xmlOpen: true,
                  xmlTab: 'xosc',
                  xmlFocus: {
                    kind: 'xosc',
                    needle: `trafficSignalId="${sig.id}"`,
                    nonce: Date.now(),
                  },
                })
            : undefined
        }
      />
    </div>
  )
}
