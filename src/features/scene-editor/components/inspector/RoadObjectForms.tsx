import { Button, Select, Tag } from 'antd'
import { Compass, Maximize2, RefreshCw } from 'lucide-react'
import { DEFAULT_CROSSWALK_STYLE } from '../../core/opendrive/parse'
import type { TurnArrowType } from '../../core/opendrive/types'
import {
  alignArrowToLane,
  flipArrowDirection,
  patchRoadObject,
  refitCrosswalkWidth,
} from '../../hooks/road-actions'
import type { ResolvedRoadObject } from '../../hooks/use-scene-model'
import { useSceneEditorStore } from '../../stores/scene-editor-store'
import { TURN_ARROW_OPTIONS } from '../canvas/arrow-shapes'
import { Field, NumberField, TextField } from './fields'
import { RoadItemFooter } from './TrafficLightForm'

const deg = (r: number) => (r * 180) / Math.PI
const rad = (d: number) => (d * Math.PI) / 180

const MARKING_COLOR_LABELS: Record<string, string> = {
  white: '白色',
  standard: '白色',
  yellow: '黄色',
  red: '红色',
  green: '绿色',
  blue: '蓝色',
  orange: '橙色',
}

/** 斑马线属性表单 */
export const CrosswalkProps = ({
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
            道路 {roadId} · {obj.id}
          </Tag>
        </div>

        <Field label="名称" wide>
          <TextField
            value={obj.name}
            placeholder={`斑马线 ${obj.id}`}
            onCommit={(name) =>
              run(() => patchRoadObject(roadId, obj.id, { name }, '修改斑马线名称'))
            }
          />
        </Field>

        <Field label="长度 m" hint="沿局部 u 轴尺寸（条纹自动沿长轴重复排列）">
          <NumberField
            value={length}
            min={0.5}
            max={100}
            step={0.5}
            onCommit={(v) =>
              run(() => patchRoadObject(roadId, obj.id, { length: v, width }, '修改斑马线长度'))
            }
          />
        </Field>
        <Field label="宽度 m" hint="沿局部 v 轴尺寸（条纹自动沿长轴重复排列）">
          <NumberField
            value={width}
            min={0.5}
            max={100}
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
        name={obj.name || `斑马线 ${obj.id}`}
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
export const ArrowProps = ({
  item,
  run,
}: {
  item: ResolvedRoadObject
  run: (fn: () => void) => void
}) => {
  const setUi = useSceneEditorStore((s) => s.setUi)
  const { roadId, object: obj, length, width } = item

  return (
    <div className="flex flex-col gap-4 p-3">
      <section className="grid grid-cols-2 gap-x-2 gap-y-2.5">
        <div className="col-span-full flex items-center justify-between">
          <h3 className="text-xs font-medium text-fg-3">转弯箭头属性</h3>
          <Tag variant="filled" className="me-0!">
            道路 {roadId} · {obj.id}
          </Tag>
        </div>

        <Field label="名称" wide>
          <TextField
            value={obj.name}
            placeholder={`箭头 ${obj.id}`}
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
              run(() =>
                patchRoadObject(
                  roadId,
                  obj.id,
                  obj.outlines?.length ? { arrowType, length, width } : { arrowType },
                  '修改导向箭头类型',
                ),
              )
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
        name={obj.name || `箭头 ${obj.id}`}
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

/** 通用路面标线属性表单（如 type="roadMark" subtype="other"） */
export const RoadMarkProps = ({
  item,
  run,
}: {
  item: ResolvedRoadObject
  run: (fn: () => void) => void
}) => {
  const setUi = useSceneEditorStore((s) => s.setUi)
  const { roadId, object: obj, length, width } = item
  const colorLabel = obj.markingColor
    ? (MARKING_COLOR_LABELS[obj.markingColor] ?? obj.markingColor)
    : '白色'

  return (
    <div className="flex flex-col gap-4 p-3">
      <section className="grid grid-cols-2 gap-x-2 gap-y-2.5">
        <div className="col-span-full flex items-center justify-between">
          <h3 className="text-xs font-medium text-fg-3">路面标线属性</h3>
          <Tag variant="filled" className="me-0!">
            道路 {roadId} · {obj.id}
          </Tag>
        </div>

        <Field label="名称" wide>
          <TextField
            value={obj.name}
            placeholder={`路面标线 ${obj.id}`}
            onCommit={(name) =>
              run(() => patchRoadObject(roadId, obj.id, { name }, '修改路面标线名称'))
            }
          />
        </Field>

        <div className="col-span-full flex flex-wrap items-center gap-1.5 text-xs text-fg-2">
          <Tag variant="filled" className="me-0!">
            子类型：{obj.subtype || '未指定'}
          </Tag>
          <Tag variant="filled" className="me-0!">
            颜色：{colorLabel}
          </Tag>
          {obj.outlines && obj.outlines.length > 0 && (
            <Tag variant="filled" className="me-0!">
              轮廓：{obj.outlines.length} 组
            </Tag>
          )}
        </div>

        <Field label="长度 m">
          <NumberField
            value={length}
            min={0.2}
            max={50}
            step={0.5}
            onCommit={(v) =>
              run(() => patchRoadObject(roadId, obj.id, { length: v, width }, '修改路面标线尺寸'))
            }
          />
        </Field>
        <Field label="宽度 m">
          <NumberField
            value={width}
            min={0.2}
            max={50}
            step={0.1}
            onCommit={(v) =>
              run(() => patchRoadObject(roadId, obj.id, { length, width: v }, '修改路面标线尺寸'))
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
            onCommit={(s) => run(() => patchRoadObject(roadId, obj.id, { s }, '修改路面标线位置'))}
          />
        </Field>
        <Field label="t m">
          <NumberField
            value={obj.t}
            step={0.25}
            onCommit={(t) => run(() => patchRoadObject(roadId, obj.id, { t }, '修改路面标线位置'))}
          />
        </Field>
        <Field label="角度 °" hint="相对道路参考线切线的偏转角">
          <NumberField
            value={deg(obj.hdg)}
            step={15}
            precision={1}
            onCommit={(d) =>
              run(() => patchRoadObject(roadId, obj.id, { hdg: rad(d) }, '修改路面标线角度'))
            }
          />
        </Field>
        <div className="col-span-full">
          <Button
            size="small"
            block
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
        name={obj.name || `路面标线 ${obj.id}`}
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
