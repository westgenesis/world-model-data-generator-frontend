import { App, Empty, Segmented } from 'antd'
import { ArrowUp, SquareDashed } from 'lucide-react'
import { useState } from 'react'
import {
  formatSignalLaneSummary,
  resolveTrafficLightBindings,
} from '../../core/opendrive/signal-lanes'
import { CrosswalkIcon, TrafficLightIcon } from '../../constants/road-icons'
import type { ResolvedRoadObject, RoadModel, SceneModel } from '../../hooks/use-scene-model'
import type { RoadItemSelection } from '../../stores/scene-editor-store'
import { useSceneEditorStore } from '../../stores/scene-editor-store'
import { TURN_ARROW_LABELS } from '../canvas/arrow-shapes'
import { ArrowProps, CrosswalkProps, RoadMarkProps } from './RoadObjectForms'
import { TrafficLightForm } from './TrafficLightForm'

type Filter = 'all' | 'crosswalk' | 'arrow' | 'roadMark' | 'signal'

interface ListRow {
  key: string
  selection: RoadItemSelection
  category: 'crosswalk' | 'arrow' | 'roadMark' | 'signal'
  label: string
  subLabel: string
  x: number
  y: number
}

/** 构造单条道路物体的列表行信息 */
const objectRow = (o: ResolvedRoadObject): ListRow => {
  const { semantic, id, name, arrowType, subtype } = o.object
  if (semantic === 'crosswalk') {
    return {
      key: `object:${o.roadId}:${id}`,
      selection: { kind: 'object', roadId: o.roadId, id },
      category: 'crosswalk',
      label: name || `斑马线 ${id}`,
      subLabel: `道路 ${o.roadId}`,
      x: o.centerX,
      y: o.centerY,
    }
  }
  if (semantic === 'arrow') {
    const typeLabel = TURN_ARROW_LABELS[arrowType ?? 'straight']
    return {
      key: `object:${o.roadId}:${id}`,
      selection: { kind: 'object', roadId: o.roadId, id },
      category: 'arrow',
      label: name || `${typeLabel}箭头 ${id}`,
      subLabel: `${typeLabel} · 道路 ${o.roadId}`,
      x: o.centerX,
      y: o.centerY,
    }
  }
  const sub = subtype && subtype.toLowerCase() !== 'other' ? subtype : '标线'
  return {
    key: `object:${o.roadId}:${id}`,
    selection: { kind: 'object', roadId: o.roadId, id },
    category: 'roadMark',
    label: name || `路面标线 ${id}`,
    subLabel: `${sub} · 道路 ${o.roadId}`,
    x: o.centerX,
    y: o.centerY,
  }
}

/**
 * 路网设施与标线面板：斑马线、转弯箭头、通用路面标线、红绿灯列表及属性与配时编辑
 */
export const RoadItemInspector = ({
  road,
  scene,
}: {
  road: RoadModel | undefined
  scene: SceneModel | undefined
}) => {
  const { message } = App.useApp()
  const selected = useSceneEditorStore((s) => s.selectedRoadItem)
  const selectRoadItem = useSceneEditorStore((s) => s.selectRoadItem)
  const setUi = useSceneEditorStore((s) => s.setUi)
  const [filter, setFilter] = useState<Filter>('all')

  if (!road) {
    return (
      <Empty
        className="mt-12"
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description="导入路网（.xodr）后显示斑马线、标线与红绿灯"
      />
    )
  }

  const run = (fn: () => void) => {
    try {
      fn()
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e))
    }
  }

  const rows: ListRow[] = [
    ...road.roadObjects.map(objectRow),
    ...road.trafficLights.map((tl): ListRow => {
      const bindings = resolveTrafficLightBindings(road.network, tl.roadId, tl.signal)
      const laneSummary = formatSignalLaneSummary(bindings.primary, bindings.references.length)
      return {
        key: `signal:${tl.roadId}:${tl.signal.id}`,
        selection: { kind: 'signal', roadId: tl.roadId, id: tl.signal.id },
        category: 'signal',
        label: tl.signal.name || `红绿灯 ${tl.signal.id}`,
        subLabel: `道路 ${tl.roadId} · ${laneSummary}`,
        x: tl.headX,
        y: tl.headY,
      }
    }),
  ]

  const filtered = rows.filter((r) => (filter === 'all' ? true : r.category === filter))
  const selectedObj =
    selected?.kind === 'object'
      ? road.roadObjects.find((o) => o.roadId === selected.roadId && o.object.id === selected.id)
      : undefined
  const selectedLight =
    selected?.kind === 'signal'
      ? road.trafficLights.find((t) => t.roadId === selected.roadId && t.signal.id === selected.id)
      : undefined

  return (
    <div className="flex flex-col">
      <section className="border-b border-line p-3">
        <div className="mb-2 flex flex-col gap-1.5">
          <h3 className="text-xs font-medium text-fg-3">路网设施（{rows.length}）</h3>
          <Segmented<Filter>
            size="small"
            block
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: '全部' },
              { value: 'crosswalk', label: '斑马线' },
              { value: 'arrow', label: '箭头' },
              { value: 'roadMark', label: '标线' },
              { value: 'signal', label: '红绿灯' },
            ]}
          />
        </div>

        {filtered.length === 0 ? (
          <p className="py-3 text-center text-xs text-fg-3">
            从左侧元件库拖入斑马线、转弯箭头或红绿灯
          </p>
        ) : (
          <ul className="-mx-1 max-h-48 space-y-0.5 overflow-y-auto">
            {filtered.map((row) => {
              const active =
                selected?.kind === row.selection.kind &&
                selected.roadId === row.selection.roadId &&
                selected.id === row.selection.id
              const Icon =
                row.category === 'crosswalk'
                  ? CrosswalkIcon
                  : row.category === 'signal'
                    ? TrafficLightIcon
                    : row.category === 'roadMark'
                      ? SquareDashed
                      : ArrowUp
              return (
                <li key={row.key}>
                  <button
                    type="button"
                    onClick={() => {
                      selectRoadItem(row.selection)
                      setUi({ canvasFocus: { x: row.x, y: row.y, nonce: Date.now() } })
                    }}
                    className={`flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-left text-[13px] transition-colors hover:bg-sunken focus-visible:outline-2 focus-visible:outline-primary ${
                      active ? 'bg-primary-soft text-primary' : 'text-fg'
                    }`}
                  >
                    <Icon size={15} strokeWidth={1.75} className="shrink-0" />
                    <span className="min-w-0 flex-1 truncate font-medium">{row.label}</span>
                    <span className="shrink-0 text-[11px] text-fg-3">{row.subLabel}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {selectedObj?.object.semantic === 'crosswalk' && (
        <CrosswalkProps
          key={`${selectedObj.roadId}/${selectedObj.object.id}`}
          item={selectedObj}
          run={run}
        />
      )}
      {selectedObj?.object.semantic === 'arrow' && (
        <ArrowProps
          key={`${selectedObj.roadId}/${selectedObj.object.id}`}
          item={selectedObj}
          run={run}
        />
      )}
      {selectedObj?.object.semantic === 'roadMark' && (
        <RoadMarkProps
          key={`${selectedObj.roadId}/${selectedObj.object.id}`}
          item={selectedObj}
          run={run}
        />
      )}
      {selectedLight && (
        <TrafficLightForm
          key={`${selectedLight.roadId}/${selectedLight.signal.id}`}
          item={selectedLight}
          road={road}
          scene={scene}
          run={run}
        />
      )}
      {!selectedObj && !selectedLight && (
        <p className="p-4 text-center text-xs text-fg-3">选择斑马线、标线或红绿灯以编辑属性</p>
      )}
    </div>
  )
}
