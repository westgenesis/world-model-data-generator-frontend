import { Button, Divider, Select, Switch, Tooltip } from 'antd'
import { Pause, Play, SkipBack, StepBack, StepForward, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { updateStopTime } from '../hooks/scene-actions'
import { useSceneEditorStore } from '../stores/scene-editor-store'

/**
 * 播放时刻读数：直接订阅 store 并更新 DOM 文本，播放时零 React 重渲染
 */
const TimeReadout = () => {
  const spanRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const sync = (t: number) => {
      if (spanRef.current) spanRef.current.textContent = `t = ${t.toFixed(2)} s`
    }
    sync(useSceneEditorStore.getState().time)
    return useSceneEditorStore.subscribe((state, prev) => {
      if (state.time !== prev.time) sync(state.time)
    })
  }, [])

  return (
    <span ref={spanRef} className="ms-1 w-28 font-mono text-xs text-fg-2 tabular-nums">
      t = {useSceneEditorStore.getState().time.toFixed(2)} s
    </span>
  )
}

interface TimelineToolbarProps {
  zoom: number
  maxZoom: number
  onFrameStep: (dir: number) => void
  onZoomIn: () => void
  onZoomOut: () => void
  onZoomReset: () => void
}

/**
 * 时间轴顶部工具栏：播放控制、倍速/时长、时间轴缩放与自动记帧开关
 */
export const TimelineToolbar = ({
  zoom,
  maxZoom,
  onFrameStep,
  onZoomIn,
  onZoomOut,
  onZoomReset,
}: TimelineToolbarProps) => {
  const playing = useSceneEditorStore((s) => s.playing)
  const rate = useSceneEditorStore((s) => s.rate)
  const duration = useSceneEditorStore((s) => s.duration)
  const autoKey = useSceneEditorStore((s) => s.autoKey)
  const setUi = useSceneEditorStore((s) => s.setUi)

  const zoomLabel = zoom < 10 ? `${zoom.toFixed(1).replace(/\.0$/, '')}×` : `${Math.round(zoom)}×`
  const durationOptions = useMemo(() => {
    const preset = new Set([10, 20, 25, 30, 60, 120])
    if (duration > 0) preset.add(duration)
    return [...preset].sort((a, b) => a - b).map((v) => ({ value: v, label: `${v} s` }))
  }, [duration])

  return (
    <div className="flex shrink-0 items-center gap-1.5 border-b border-line px-3 py-1.5">
      <Tooltip title="回到开头">
        <Button
          type="text"
          size="small"
          aria-label="回到开头"
          icon={<SkipBack size={15} strokeWidth={1.75} />}
          onClick={() => setUi({ time: 0 })}
        />
      </Tooltip>
      <Tooltip title="上一帧（←）">
        <Button
          type="text"
          size="small"
          aria-label="上一帧"
          icon={<StepBack size={15} strokeWidth={1.75} />}
          onClick={() => onFrameStep(-1)}
        />
      </Tooltip>
      <Button
        type="primary"
        size="small"
        icon={playing ? <Pause size={14} strokeWidth={2} /> : <Play size={14} strokeWidth={2} />}
        onClick={() => setUi({ playing: !playing })}
      >
        {playing ? '暂停' : '播放'}
      </Button>
      <Tooltip title="下一帧（→）">
        <Button
          type="text"
          size="small"
          aria-label="下一帧"
          icon={<StepForward size={15} strokeWidth={1.75} />}
          onClick={() => onFrameStep(1)}
        />
      </Tooltip>
      <TimeReadout />
      <Select
        size="small"
        value={rate}
        onChange={(v) => setUi({ rate: v })}
        options={[0.5, 1, 2, 4].map((v) => ({ value: v, label: `${v}×` }))}
        className="w-18"
      />
      <Select
        size="small"
        value={duration}
        onChange={(v) => updateStopTime(v)}
        options={durationOptions}
        className="w-20"
      />

      <Divider orientation="vertical" className="mx-0.5! h-4!" />

      <div className="flex items-center gap-0.5">
        <Tooltip title="缩小时间轴（Ctrl/⌘ + 滚轮或在标尺上滚轮）">
          <Button
            type="text"
            size="small"
            aria-label="缩小时间轴"
            disabled={zoom <= 1.001}
            icon={<ZoomOut size={14} strokeWidth={1.75} />}
            onClick={onZoomOut}
          />
        </Tooltip>
        <Tooltip
          title={zoom > 1.001 ? '点击重置为适应全部' : '时间轴缩放（Ctrl/⌘ + 滚轮或在标尺上滚轮）'}
        >
          <Button
            type="text"
            size="small"
            aria-label="重置时间轴缩放"
            disabled={zoom <= 1.001}
            onClick={onZoomReset}
            className="min-w-10 px-1! font-mono text-xs! tabular-nums"
          >
            {zoomLabel}
          </Button>
        </Tooltip>
        <Tooltip title="放大时间轴（Ctrl/⌘ + 滚轮或在标尺上滚轮）">
          <Button
            type="text"
            size="small"
            aria-label="放大时间轴"
            disabled={zoom >= maxZoom - 0.01}
            icon={<ZoomIn size={14} strokeWidth={1.75} />}
            onClick={onZoomIn}
          />
        </Tooltip>
      </div>

      <Tooltip title="开启后，在非 0 时刻拖动目标物会在播放头处新增 / 更新关键帧">
        <label className="ms-auto flex cursor-pointer items-center gap-1.5 text-xs whitespace-nowrap text-fg-2">
          自动记帧
          <Switch size="small" checked={autoKey} onChange={(v) => setUi({ autoKey: v })} />
        </label>
      </Tooltip>
    </div>
  )
}
