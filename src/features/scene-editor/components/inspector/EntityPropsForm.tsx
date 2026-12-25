import { Alert, App, Button, Popconfirm, Select, Tag, Tooltip } from 'antd'
import { Crosshair, Trash2 } from 'lucide-react'
import {
  CATEGORY_OPTIONS,
  ROLE_OPTIONS,
  SIZE_PRESETS,
  UPGRADE_NOTICE,
} from '../../constants/elements'
import type { OscEntity } from '../../core/openscenario/types'
import { setEgoVehicle } from '../../hooks/ego-actions'
import {
  commitKeyframes,
  convertToInline,
  renameSelected,
  updateEntityProps,
  updateInitPose,
  updateInitSpeed,
} from '../../hooks/scene-actions'
import type { SceneModel } from '../../hooks/use-scene-model'
import { useSceneEditorStore } from '../../stores/scene-editor-store'
import { Field, Hint, NumberField, TextField } from './fields'
import { KeyframeTable, SimulatedMotionCard } from './KeyframeTable'

/** 位置写法的中文名 */
const POSITION_LABEL: Record<string, string> = {
  world: '世界坐标',
  lane: '车道坐标',
  road: '道路坐标',
  relativeObject: '相对实体',
  relativeWorld: '相对世界',
  relativeLane: '相对车道',
  relativeRoad: '相对道路',
}

interface EntityPropsFormProps {
  entity: OscEntity
  scene: SceneModel
  run: (fn: () => void) => void
  onRemove: (name: string) => void
}

/**
 * 选中实体的属性与轨迹表单（遵循 OpenSCENARIO 1.2 规范：role 仅用于 Vehicle）
 * @param props - 实体、场景与操作回调
 */
export const EntityPropsForm = ({ entity, scene, run, onRemove }: EntityPropsFormProps) => {
  const { message } = App.useApp()
  const drawSpeed = useSceneEditorStore((s) => s.drawSpeed)
  const setUi = useSceneEditorStore((s) => s.setUi)
  const pose = scene.poses.get(entity.name)
  const position = scene.scenario.initPositions.get(entity.name)
  const motion = scene.motions.get(entity.name)
  const speed = scene.scenario.initSpeeds.get(entity.name)
  const isCatalog = !!entity.catalog
  const hasTrajectory = (motion?.keyframes.length ?? 0) >= 2
  const deg = (r: number) => (r * 180) / Math.PI

  return (
    <div className="flex flex-col gap-4 p-3">
      <section className="grid grid-cols-2 gap-x-2 gap-y-2.5">
        <div className="col-span-full flex h-6 items-center gap-2">
          <h3 className="text-xs font-medium text-fg-3">属性</h3>
          {entity.kind === 'vehicle' &&
            (entity.ego ? (
              <>
                <Tag variant="filled" color="geekblue" className="me-0!">
                  自车
                </Tag>
                <Button
                  type="link"
                  size="small"
                  className="ms-auto px-0!"
                  onClick={() => setUi({ inspectorTab: 'ego' })}
                >
                  配置传感器
                </Button>
              </>
            ) : (
              <Tooltip title={isCatalog ? '目录引用的车辆需先转为内联' : undefined}>
                <Button
                  type="link"
                  size="small"
                  className="ms-auto px-0!"
                  disabled={isCatalog}
                  onClick={() => run(() => setEgoVehicle(entity.name))}
                >
                  设为自车
                </Button>
              </Tooltip>
            ))}
        </div>
        <Field label="名称" wide>
          <TextField
            value={entity.name}
            onCommit={(v) => run(() => renameSelected(entity.name, v))}
          />
        </Field>
        {isCatalog && (
          <Alert
            className="col-span-full px-2! py-1.5! text-xs!"
            type="info"
            showIcon={false}
            title={
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1">
                  <span className="truncate">目录引用：{entity.catalog?.entryName}</span>
                  <Hint
                    title={`目录 ${entity.catalog?.catalogName} 未加载，尺寸为估算值；转为内联定义后可编辑`}
                  />
                </span>
                <Button
                  size="small"
                  type="link"
                  className="px-0!"
                  onClick={() => run(() => convertToInline(entity))}
                >
                  转为内联
                </Button>
              </div>
            }
          />
        )}
        <Field label="类别" wide>
          <Select
            size="small"
            value={entity.category}
            disabled={isCatalog}
            options={CATEGORY_OPTIONS[entity.kind]}
            onChange={(category) => run(() => updateEntityProps(entity.name, { category }))}
          />
        </Field>
        {entity.kind === 'vehicle' && (
          <Field
            label="角色"
            hint="OpenSCENARIO 1.2 Vehicle 属性（警车、救护车、施工车等）；设置后场景会升级到 1.2"
            wide
          >
            <Select
              size="small"
              value={entity.role ?? ''}
              disabled={isCatalog}
              options={ROLE_OPTIONS}
              onChange={(role) =>
                run(() => {
                  if (updateEntityProps(entity.name, { role })) message.info(UPGRADE_NOTICE)
                })
              }
            />
          </Field>
        )}
        <Field label="尺寸预设" wide>
          <Select
            size="small"
            placeholder="选择预设"
            disabled={isCatalog}
            value={null}
            options={SIZE_PRESETS.map((p, i) => ({ value: i, label: p.label }))}
            onChange={(i: number) => {
              const { length, width, height } = SIZE_PRESETS[i]
              run(() => updateEntityProps(entity.name, { length, width, height }))
            }}
          />
        </Field>
        <div className="col-span-full grid grid-cols-3 gap-2">
          <Field label="长 m">
            <NumberField
              value={entity.length}
              min={0.01}
              disabled={isCatalog}
              onCommit={(length) => run(() => updateEntityProps(entity.name, { length }))}
            />
          </Field>
          <Field label="宽 m">
            <NumberField
              value={entity.width}
              min={0.01}
              disabled={isCatalog}
              onCommit={(width) => run(() => updateEntityProps(entity.name, { width }))}
            />
          </Field>
          <Field label="高 m">
            <NumberField
              value={entity.height}
              min={0.01}
              disabled={isCatalog}
              onCommit={(height) => run(() => updateEntityProps(entity.name, { height }))}
            />
          </Field>
        </div>
      </section>

      <section className="grid grid-cols-3 gap-2">
        <h3 className="col-span-full flex items-center gap-2 text-xs font-medium text-fg-3">
          初始状态
          {position && position.kind !== 'unsupported' && (
            <Tooltip
              title={
                position.kind === 'lane'
                  ? `道路 ${position.roadId} · 车道 ${position.laneId} · s=${position.s.toFixed(1)}；修改坐标后改为世界坐标`
                  : undefined
              }
            >
              <Tag variant="filled" className="me-0!">
                {POSITION_LABEL[position.kind]}
              </Tag>
            </Tooltip>
          )}
        </h3>
        <Field label="X m">
          <NumberField
            value={pose?.x}
            onCommit={(x) =>
              pose &&
              run(() => updateInitPose(entity.name, { kind: 'world', x, y: pose.y, h: pose.hdg }))
            }
          />
        </Field>
        <Field label="Y m">
          <NumberField
            value={pose?.y}
            onCommit={(y) =>
              pose &&
              run(() => updateInitPose(entity.name, { kind: 'world', x: pose.x, y, h: pose.hdg }))
            }
          />
        </Field>
        <Field label="朝向 °">
          <NumberField
            value={pose ? deg(pose.hdg) : undefined}
            step={5}
            precision={1}
            onCommit={(d) =>
              pose &&
              run(() =>
                updateInitPose(entity.name, {
                  kind: 'world',
                  x: pose.x,
                  y: pose.y,
                  h: (d * Math.PI) / 180,
                }),
              )
            }
          />
        </Field>
        {entity.kind !== 'misc' && (
          <Field label="初始速度 m/s" wide>
            <NumberField
              value={speed}
              min={0}
              max={100}
              step={0.5}
              onCommit={(v) => run(() => updateInitSpeed(entity.name, v))}
            />
          </Field>
        )}
      </section>

      {entity.kind !== 'misc' && (
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-medium text-fg-3">运动轨迹 · 关键帧</h3>
            {hasTrajectory && motion?.managed && (
              <Popconfirm
                title="清除轨迹？"
                description="只保留首帧作为初始位置"
                onConfirm={() =>
                  run(() =>
                    commitKeyframes(
                      entity.name,
                      motion.keyframes.slice(0, 1),
                      `清除 ${entity.name} 轨迹`,
                    ),
                  )
                }
              >
                <Button type="link" size="small" className="px-0!">
                  清除轨迹
                </Button>
              </Popconfirm>
            )}
          </div>
          {motion?.notice && (
            <Alert
              type="warning"
              showIcon={false}
              className="px-2! py-1.5! text-xs!"
              title={motion.notice}
            />
          )}
          {hasTrajectory && motion?.simulated ? (
            <SimulatedMotionCard name={entity.name} motion={motion} />
          ) : hasTrajectory && motion ? (
            <KeyframeTable name={entity.name} motion={motion} />
          ) : (
            <div className="flex items-center gap-1.5 rounded-lg border border-dashed border-line px-3 py-2 text-xs text-fg-3">
              暂无轨迹
              <Hint
                title={
                  <>
                    用「绘制轨迹」工具在画布上逐点单击；
                    <br />
                    或把播放头移到其他时刻再拖动目标物（自动记帧）
                  </>
                }
              />
              <Button
                size="small"
                className="ms-auto"
                icon={<Crosshair size={14} strokeWidth={1.75} />}
                onClick={() => setUi({ tool: 'draw' })}
              >
                绘制轨迹
              </Button>
            </div>
          )}
          <Field label="绘制速度 m/s" hint="绘制轨迹时，新增点的时刻 = 上一点时刻 + 距离 / 速度">
            <NumberField
              value={drawSpeed}
              min={0.1}
              max={80}
              step={0.5}
              onCommit={(v) => setUi({ drawSpeed: v })}
            />
          </Field>
        </section>
      )}

      <Popconfirm
        title={`删除 ${entity.name}？`}
        description="可通过撤销恢复"
        onConfirm={() => onRemove(entity.name)}
      >
        <Button danger size="small" icon={<Trash2 size={14} strokeWidth={1.75} />}>
          删除目标物
        </Button>
      </Popconfirm>
    </div>
  )
}
