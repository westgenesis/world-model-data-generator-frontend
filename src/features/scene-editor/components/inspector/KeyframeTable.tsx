import { App, Button, Pagination, Tag, Tooltip } from 'antd'
import { Plus, Trash2 } from 'lucide-react'
import { memo, useMemo, useState } from 'react'
import type { Keyframe } from '../../core/openscenario/edit'
import { clearAffectedHeadings } from '../../core/openscenario/edit'
import type { EntityMotion } from '../../core/openscenario/motion'
import { headingToDeg, poseAt, segmentSpeeds, snapToFrame } from '../../core/openscenario/motion'
import { bakeSimulatedTrajectory, commitKeyframes, deleteKeyframe } from '../../hooks/scene-actions'
import { useSceneEditorStore } from '../../stores/scene-editor-store'
import { NumberField } from './fields'

interface KeyframeTableProps {
  name: string
  motion: EntityMotion
}

const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳'

/** 超过该帧数时启用分页，避免密集轨迹一次挂载数百个 InputNumber */
const PAGE_SIZE = 50

/**
 * 在播放头处记录关键帧按钮：独立订阅吸附后的帧下标，播放时不触发整张关键帧表重渲染
 */
const RecordKeyframeButton = ({ name, keys }: { name: string; keys: Required<Keyframe>[] }) => {
  const { message } = App.useApp()
  const fps = useSceneEditorStore((s) => s.fps)
  const frameIndex = useSceneEditorStore((s) => Math.max(0, Math.round(s.time * s.fps)))
  const snappedTime = frameIndex / fps

  const recordAtPlayhead = () => {
    const t = snapToFrame(useSceneEditorStore.getState().time, fps)
    if (keys.some((k) => Math.abs(k.t - t) < 1e-6)) {
      message.info(`t=${t.toFixed(2)}s 已有关键帧`)
      return
    }
    const pose = poseAt(keys, t)
    if (!pose) return
    const next: Keyframe[] = [
      ...keys.map((k) => ({ ...k })),
      { t, x: pose.x, y: pose.y, h: pose.hdg },
    ]
    commitKeyframes(name, next, `${name} 记录关键帧`)
  }

  return (
    <Button size="small" icon={<Plus size={14} strokeWidth={1.75} />} onClick={recordAtPlayhead}>
      在 t={snappedTime.toFixed(1)}s 记录关键帧
    </Button>
  )
}

/**
 * 关键帧表：时刻 / X / Y 可直接编辑，显示各帧朝向与段速度（突变高亮）
 * @param props.name - 实体名
 * @param props.motion - 实体运动
 */
export const KeyframeTable = memo(function KeyframeTable({ name, motion }: KeyframeTableProps) {
  const { message } = App.useApp()
  const selectedKey = useSceneEditorStore((s) => s.selectedKey)
  const fps = useSceneEditorStore((s) => s.fps)
  const select = useSceneEditorStore((s) => s.select)
  const setUi = useSceneEditorStore((s) => s.setUi)
  const keys = motion.keyframes
  const speeds = useMemo(() => segmentSpeeds(keys), [keys])

  const totalPages = Math.max(1, Math.ceil(keys.length / PAGE_SIZE))
  const [page, setPage] = useState(1)
  const [trackedSelected, setTrackedSelected] = useState(selectedKey)

  // 从时间轴或画布选中关键帧时，自动跳转到对应页
  if (selectedKey !== trackedSelected) {
    setTrackedSelected(selectedKey)
    if (selectedKey !== undefined && keys.length > PAGE_SIZE) {
      const targetPage = Math.floor(selectedKey / PAGE_SIZE) + 1
      if (targetPage !== page) setPage(targetPage)
    }
  }

  const currentPage = Math.min(page, totalPages)
  const start = keys.length > PAGE_SIZE ? (currentPage - 1) * PAGE_SIZE : 0
  const pageKeys = keys.length > PAGE_SIZE ? keys.slice(start, start + PAGE_SIZE) : keys

  /** 改一个关键帧的某个字段 */
  const update = (index: number, patch: Partial<Keyframe>) => {
    let next: Keyframe[] = keys.map((k) => ({ ...k }))
    next[index] = { ...next[index], ...patch }
    if (
      patch.t !== undefined &&
      next.some((k, i) => i !== index && Math.abs(k.t - patch.t!) < 1e-6)
    ) {
      message.warning('该时刻已有关键帧')
      return
    }
    if (patch.x !== undefined || patch.y !== undefined) {
      next = clearAffectedHeadings(next, index)
    }
    commitKeyframes(name, next, `修改 ${name} 关键帧`)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full text-xs">
          <thead className="bg-sunken text-fg-3">
            <tr>
              <th className="w-6 py-1.5 font-normal">#</th>
              <th className="min-w-13 py-1.5 font-normal">时刻 s</th>
              <th className="min-w-13 py-1.5 font-normal">X m</th>
              <th className="min-w-13 py-1.5 font-normal">Y m</th>
              <th className="w-12 py-1.5 font-normal whitespace-nowrap">朝向 °</th>
              <th className="w-11 py-1.5 font-normal whitespace-nowrap">速度</th>
              <th className="w-6" />
            </tr>
          </thead>
          <tbody>
            {pageKeys.map((k, offset) => {
              const i = start + offset
              const seg = speeds[i - 1]
              const active = i === selectedKey
              const deg = headingToDeg(k.h)
              return (
                <tr
                  key={i}
                  className={`cursor-pointer border-t border-line transition-colors ${active ? 'bg-primary-soft' : 'hover:bg-sunken'}`}
                  onClick={() => {
                    select(name, i)
                    setUi({ time: k.t })
                  }}
                >
                  <td className={`text-center ${active ? 'text-primary' : 'text-fg-3'}`}>
                    {CIRCLED[i] ?? i + 1}
                  </td>
                  <td className="p-0.5">
                    <NumberField
                      value={k.t}
                      step={1 / fps}
                      min={0}
                      disabled={i === 0}
                      onCommit={(t) => update(i, { t: snapToFrame(t, fps) })}
                    />
                  </td>
                  <td className="p-0.5">
                    <NumberField value={k.x} onCommit={(x) => update(i, { x })} />
                  </td>
                  <td className="p-0.5">
                    <NumberField value={k.y} onCommit={(y) => update(i, { y })} />
                  </td>
                  <td className="px-1 text-center whitespace-nowrap text-fg-2 tabular-nums">
                    <Tooltip title={`朝向 ${deg.toFixed(1)}°`}>
                      <span>{deg.toFixed(1)}°</span>
                    </Tooltip>
                  </td>
                  <td
                    className={`px-1 text-center whitespace-nowrap tabular-nums ${seg?.jump ? 'font-medium text-warning' : 'text-fg-2'}`}
                  >
                    <Tooltip
                      title={
                        seg?.jump
                          ? '与上一段速度相差超过 15%，可能导致加速度突变'
                          : seg
                            ? '段平均速度（m/s）'
                            : undefined
                      }
                    >
                      <span>
                        {seg ? (Number.isFinite(seg.speed) ? seg.speed.toFixed(1) : '∞') : '—'}
                      </span>
                    </Tooltip>
                  </td>
                  <td>
                    {i > 0 && (
                      <Tooltip title="删除关键帧">
                        <Button
                          type="text"
                          size="small"
                          aria-label="删除关键帧"
                          icon={<Trash2 size={13} strokeWidth={1.75} />}
                          onClick={(e) => {
                            e.stopPropagation()
                            try {
                              deleteKeyframe(name, i)
                            } catch (err) {
                              message.warning(err instanceof Error ? err.message : String(err))
                            }
                          }}
                        />
                      </Tooltip>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {keys.length > PAGE_SIZE && (
        <div className="flex items-center justify-between text-xs text-fg-3">
          <span>共 {keys.length} 帧</span>
          <Pagination
            size="small"
            simple
            current={currentPage}
            pageSize={PAGE_SIZE}
            total={keys.length}
            onChange={setPage}
          />
        </div>
      )}
      <RecordKeyframeButton name={name} keys={keys} />
    </div>
  )
})

/** 行为预仿真轨迹摘要卡：展示触发的事件列表（点击可跳至触发时刻），支持一键烘焙为可手工编辑的关键帧 */
export const SimulatedMotionCard = ({ name, motion }: { name: string; motion: EntityMotion }) => {
  const { message } = App.useApp()
  const setUi = useSceneEditorStore((s) => s.setUi)
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line bg-sunken/50 p-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-fg-2">Storyboard 行为预仿真</span>
        <Tag variant="filled" color="cyan" className="me-0!">
          实时计算
        </Tag>
      </div>
      {motion.simEvents && motion.simEvents.length > 0 ? (
        <ul className="-mx-1 space-y-0.5 text-fg-3">
          {motion.simEvents.map((ev, idx) => (
            <li key={idx}>
              <button
                type="button"
                title="点击将播放头跳到该事件触发时刻"
                onClick={() =>
                  setUi({
                    time: ev.t,
                    playing: false,
                    canvasFocus: { name, nonce: Date.now() },
                  })
                }
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded px-1.5 py-0.5 text-left transition-colors hover:bg-card hover:text-primary"
              >
                <span className="truncate text-fg-2">{ev.name}</span>
                <span className="shrink-0 font-mono tabular-nums">{ev.t.toFixed(1)} s</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-fg-3">按初始速度沿道路/车道拓扑自动巡航</p>
      )}
      <Button
        size="small"
        onClick={() => {
          try {
            bakeSimulatedTrajectory(name)
          } catch (e) {
            message.error(e instanceof Error ? e.message : String(e))
          }
        }}
      >
        转为可编辑关键帧
      </Button>
    </div>
  )
}
