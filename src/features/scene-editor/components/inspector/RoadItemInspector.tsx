import { App, Button, Empty, Segmented, Select, Tag } from 'antd'
import { ArrowUp, Compass, Maximize2, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { DEFAULT_CROSSWALK_STYLE } from '../../core/opendrive/parse'
import type { TurnArrowType } from '../../core/opendrive/types'
import { CrosswalkIcon, TrafficLightIcon } from '../../constants/road-icons'
import {
  alignArrowToLane,
  flipArrowDirection,
  patchRoadObject,
  refitCrosswalkWidth,
} from '../../hooks/road-actions'
import type { ResolvedRoadObject, RoadModel, SceneModel } from '../../hooks/use-scene-model'
import type { RoadItemSelection } from '../../stores/scene-editor-store'
import { useSceneEditorStore } from '../../stores/scene-editor-store'
import { TURN_ARROW_LABELS, TURN_ARROW_OPTIONS } from '../canvas/arrow-shapes'
import { Field, NumberField, TextField } from './fields'
import { RoadItemFooter, TrafficLightForm } from './TrafficLightForm'

type Filter = 'all' | 'crosswalk' | 'arrow' | 'signal'

const deg = (r: number) => (r * 180) / Math.PI
const rad = (d: number) => (d * Math.PI) / 180

interface ListRow {
  key: string
  selection: RoadItemSelection
  category: 'crosswalk' | 'arrow' | 'signal'
  label: string
  subLabel: string
  x: number
  y: number
}

/**
 * 路网设施与标线面板：斑马线、转弯箭头、红绿灯列表及属性与配时编辑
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
        description="导入路网（.xodr）后显示斑马线、箭头与红绿灯"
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
    ...road.roadObjects.map((o): ListRow => ({
      key: `object:${o.roadId}:${o.object.id}`,
      selection: { kind: 'object', roadId: o.roadId, id: o.object.id },
      category: o.object.semantic === 'crosswalk' ? 'crosswalk' : 'arrow',
      label:
        o.object.name ||
        (o.object.semantic === 'crosswalk'
          ? `斑马线 #${o.object.id}`
          : `${TURN_ARROW_LABELS[o.object.arrowType ?? 'straight']}箭头 #${o.object.id}`),
      subLabel:
        o.object.semantic === 'crosswalk'
          ? `道路 ${o.roadId}`
          : `${TURN_ARROW_LABELS[o.object.arrowType ?? 'straight']} · 道路 ${o.roadId}`,
      x: o.x,
      y: o.y,
    })),
    ...road.trafficLights.map((tl): ListRow => ({
      key: `signal:${tl.roadId}:${tl.signal.id}`,
      selection: { kind: 'signal', roadId: tl.roadId, id: tl.signal.id },
      category: 'signal',
      label: tl.signal.name || `红绿灯 #${tl.signal.id}`,
      subLabel: `ID ${tl.signal.id} · 道路 ${tl.roadId}`,
      x: tl.headX,
      y: tl.headY,
    })),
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
        <div className="mb-2 flex items-center justify-between gap-1">
          <h3 className="text-xs font-medium text-fg-3">路网设施（{rows.length}）</h3>
          <Segmented<Filter>
            size="small"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: '全部' },
              { value: 'crosswalk', label: '斑马线' },
              { value: 'arrow', label: '箭头' },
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
      {selectedLight && (
        <TrafficLightForm
          key={`${selectedLight.roadId}/${selectedLight.signal.id}`}
          item={selectedLight}
          scene={scene}
          run={run}
        />
      )}
      {!selectedObj && !selectedLight && (
        <p className="p-4 text-center text-xs text-fg-3">选择斑马线、箭头或红绿灯以编辑属性</p>
      )}
    </div>
  )
}

/** 斑马线属性表单 */
const CrosswalkProps = ({
  item,
  run,
}: {
  item: ResolvedRoadObject
  run: (fn: () => void) => void
}) => {
  const setUi = useSceneEditorStore((s) => s.setUi)
  const { roadId, object: obj, length, width } = item
  const style = obj.crosswalkStyle ?? DEFAULT_CROSSWALK_STYLE

  return (
    <div className="flex flex-col gap-4 p-3">
      <section className="grid grid-cols-2 gap-x-2 gap-y-2.5">
        <div className="col-span-full flex items-center justify-between">
          <h3 className="text-xs font-medium text-fg-3">斑马线属性</h3>
          <Tag variant="filled" className="me-0!">
            道路 {roadId} · #{obj.id}
          </Tag>
        </div>

        <Field label="名称" wide>
          <TextField
            value={obj.name}
            placeholder={`斑马线 #${obj.id}`}
            onCommit={(name) =>
              run(() => patchRoadObject(roadId, obj.id, { name }, '修改斑马线名称'))
            }
          />
        </Field>

        <Field label="长度 m" hint="沿行车方向的纵深">
          <NumberField
            value={length}
            min={0.5}
            max={30}
            step={0.5}
            onCommit={(v) =>
              run(() => patchRoadObject(roadId, obj.id, { length: v, width }, '修改斑马线长度'))
            }
          />
        </Field>
        <Field label="宽度 m" hint="横跨道路的总宽度">
          <NumberField
            value={width}
            min={1}
            max={80}
            step={0.5}
            onCommit={(v) =>
              run(() => patchRoadObject(roadId, obj.id, { length, width: v }, '修改斑马线宽度'))
            }
          />
        </Field>

        <div className="col-span-full">
          <Button
            size="small"
            block
            icon={<Maximize2 size={13} strokeWidth={1.75} />}
            onClick={() => run(() => refitCrosswalkWidth(roadId, obj.id))}
          >
            自适应道路宽度
          </Button>
        </div>

        <Field label="条纹宽 m">
          <NumberField
            value={style.stripeWidth}
            min={0.15}
            max={2}
            step={0.05}
            onCommit={(stripeWidth) =>
              run(() =>
                patchRoadObject(
                  roadId,
                  obj.id,
                  { crosswalkStyle: { stripeWidth } },
                  '修改斑马线条纹宽',
                ),
              )
            }
          />
        </Field>
        <Field label="条纹间距 m">
          <NumberField
            value={style.stripeGap}
            min={0.1}
            max={2}
            step={0.05}
            onCommit={(stripeGap) =>
              run(() =>
                patchRoadObject(
                  roadId,
                  obj.id,
                  { crosswalkStyle: { stripeGap } },
                  '修改斑马线条纹间距',
                ),
              )
            }
          />
        </Field>
      </section>

      <section className="grid grid-cols-3 gap-2">
        <h3 className="col-span-full text-xs font-medium text-fg-3">道路坐标</h3>
        <Field label="s m">
          <NumberField
            value={obj.s}
            min={0}
            step={0.5}
            onCommit={(s) => run(() => patchRoadObject(roadId, obj.id, { s }, '修改斑马线位置'))}
          />
        </Field>
        <Field label="t m">
          <NumberField
            value={obj.t}
            step={0.25}
            onCommit={(t) => run(() => patchRoadObject(roadId, obj.id, { t }, '修改斑马线位置'))}
          />
        </Field>
        <Field label="角度 °" hint="相对道路参考线切线的偏转角">
          <NumberField
            value={deg(obj.hdg)}
            step={5}
            precision={1}
            onCommit={(d) =>
              run(() => patchRoadObject(roadId, obj.id, { hdg: rad(d) }, '修改斑马线角度'))
            }
          />
        </Field>
      </section>

      <RoadItemFooter
        kind="object"
        roadId={roadId}
        id={obj.id}
        name={obj.name || `斑马线 #${obj.id}`}
        run={run}
        onLocateXodr={() =>
          setUi({
            xmlOpen: true,
            xmlTab: 'xodr',
            xmlFocus: { kind: 'xodr', needle: `id="${obj.id}"`, nonce: Date.now() },
          })
        }
      />
    </div>
  )
}

/** 转弯箭头属性表单 */
const ArrowProps = ({ item, run }: { item: ResolvedRoadObject; run: (fn: () => void) => void }) => {
  const setUi = useSceneEditorStore((s) => s.setUi)
  const { roadId, object: obj, length, width } = item

  return (
    <div className="flex flex-col gap-4 p-3">
      <section className="grid grid-cols-2 gap-x-2 gap-y-2.5">
        <div className="col-span-full flex items-center justify-between">
          <h3 className="text-xs font-medium text-fg-3">转弯箭头属性</h3>
          <Tag variant="filled" className="me-0!">
            道路 {roadId} · #{obj.id}
          </Tag>
        </div>

        <Field label="名称" wide>
          <TextField
            value={obj.name}
            placeholder={`箭头 #${obj.id}`}
            onCommit={(name) =>
              run(() => patchRoadObject(roadId, obj.id, { name }, '修改箭头名称'))
            }
          />
        </Field>

        <Field label="箭头类型" wide>
          <Select<TurnArrowType>
            size="small"
            value={obj.arrowType ?? 'straight'}
            options={TURN_ARROW_OPTIONS}
            onChange={(arrowType) =>
              run(() => patchRoadObject(roadId, obj.id, { arrowType }, '修改导向箭头类型'))
            }
          />
        </Field>

        <Field label="长度 m">
          <NumberField
            value={length}
            min={1}
            max={20}
            step={0.5}
            onCommit={(v) =>
              run(() => patchRoadObject(roadId, obj.id, { length: v, width }, '修改箭头尺寸'))
            }
          />
        </Field>
        <Field label="宽度 m">
          <NumberField
            value={width}
            min={0.5}
            max={10}
            step={0.1}
            onCommit={(v) =>
              run(() => patchRoadObject(roadId, obj.id, { length, width: v }, '修改箭头尺寸'))
            }
          />
        </Field>
      </section>

      <section className="grid grid-cols-3 gap-2">
        <h3 className="col-span-full text-xs font-medium text-fg-3">道路坐标与朝向</h3>
        <Field label="s m">
          <NumberField
            value={obj.s}
            min={0}
            step={0.5}
            onCommit={(s) => run(() => patchRoadObject(roadId, obj.id, { s }, '修改箭头位置'))}
          />
        </Field>
        <Field label="t m">
          <NumberField
            value={obj.t}
            step={0.25}
            onCommit={(t) => run(() => patchRoadObject(roadId, obj.id, { t }, '修改箭头位置'))}
          />
        </Field>
        <Field label="角度 °">
          <NumberField
            value={deg(obj.hdg)}
            step={15}
            precision={1}
            onCommit={(d) =>
              run(() => patchRoadObject(roadId, obj.id, { hdg: rad(d) }, '修改箭头角度'))
            }
          />
        </Field>
        <div className="col-span-full flex gap-1.5">
          <Button
            size="small"
            className="flex-1"
            icon={<Compass size={13} strokeWidth={1.75} />}
            onClick={() => run(() => alignArrowToLane(roadId, obj.id))}
          >
            对齐车道
          </Button>
          <Button
            size="small"
            className="flex-1"
            icon={<RefreshCw size={13} strokeWidth={1.75} />}
            onClick={() => run(() => flipArrowDirection(roadId, obj.id))}
          >
            反向 180°
          </Button>
        </div>
      </section>

      <RoadItemFooter
        kind="object"
        roadId={roadId}
        id={obj.id}
        name={obj.name || `箭头 #${obj.id}`}
        run={run}
        onLocateXodr={() =>
          setUi({
            xmlOpen: true,
            xmlTab: 'xodr',
            xmlFocus: { kind: 'xodr', needle: `id="${obj.id}"`, nonce: Date.now() },
          })
        }
      />
    </div>
  )
}
