import { App, Button, Empty, Segmented, Tag, Tooltip } from 'antd'
import { Code2, Copy } from 'lucide-react'
import { useState } from 'react'
import { SCENE_ELEMENTS } from '../../constants/elements'
import type { OscEntity } from '../../core/openscenario/types'
import { deleteEntity, duplicateEntity } from '../../hooks/scene-actions'
import type { SceneModel } from '../../hooks/use-scene-model'
import { useSceneEditorStore } from '../../stores/scene-editor-store'
import { EntityPropsForm } from './EntityPropsForm'

/**
 * 实体图标：按角色、类别匹配元件库图标
 * @param entity - 实体
 * @returns 图标组件
 */
const iconOf = (entity: OscEntity) =>
  (
    ((entity.role &&
      SCENE_ELEMENTS.find((e) => e.kind === entity.kind && e.role === entity.role)) ||
      SCENE_ELEMENTS.find((e) => e.kind === entity.kind && e.category === entity.category)) ??
    SCENE_ELEMENTS.find((e) => e.kind === entity.kind)
  )?.icon ?? SCENE_ELEMENTS[0].icon

type Filter = 'all' | 'dynamic' | 'static'

/**
 * 目标物面板：实体列表 + 选中实体的属性与关键帧
 * @param props.scene - 场景派生数据
 */
export const EntityInspector = ({ scene }: { scene: SceneModel | undefined }) => {
  const { message, modal } = App.useApp()
  const selected = useSceneEditorStore((s) => s.selected)
  const select = useSceneEditorStore((s) => s.select)
  const setUi = useSceneEditorStore((s) => s.setUi)
  const [filter, setFilter] = useState<Filter>('all')

  if (!scene) {
    return (
      <Empty
        className="mt-12"
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description="导入或新建场景后显示目标物"
      />
    )
  }

  const { scenario, motions, poses } = scene
  const isDynamic = (e: OscEntity) => (motions.get(e.name)?.keyframes.length ?? 0) >= 2
  // 自车排在最前，其余保持文件顺序
  const list = scenario.entities
    .filter((e) => (filter === 'all' ? true : filter === 'dynamic' ? isDynamic(e) : !isDynamic(e)))
    .sort((a, b) => Number(!!b.ego) - Number(!!a.ego))
  const entity = scenario.entities.find((e) => e.name === selected)

  /** 统一处理编辑异常 */
  const run = (fn: () => void) => {
    try {
      fn()
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e))
    }
  }

  const remove = (name: string) => {
    const dangling = deleteEntity(name)
    if (dangling > 0) {
      modal.warning({
        title: `${name} 已删除`,
        content: `场景中仍有 ${dangling} 处引用了该实体（例如原有的动作或触发条件），请在 XML 中检查，或撤销此次删除。`,
      })
    }
  }

  return (
    <div className="flex flex-col">
      <section className="border-b border-line p-3">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-xs font-medium text-fg-3">场景对象（{scenario.entities.length}）</h3>
          <Segmented<Filter>
            size="small"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: '全部' },
              { value: 'dynamic', label: '动态' },
              { value: 'static', label: '静态' },
            ]}
          />
        </div>
        {list.length === 0 ? (
          <p className="py-3 text-center text-xs text-fg-3">从左侧元件库拖入目标物</p>
        ) : (
          <ul className="-mx-1 max-h-56 space-y-0.5 overflow-y-auto">
            {list.map((e) => {
              const Icon = iconOf(e)
              const pos = scenario.initPositions.get(e.name)
              return (
                <li key={e.name}>
                  <button
                    type="button"
                    onClick={() => {
                      select(e.name)
                      setUi({ canvasFocus: { name: e.name, nonce: Date.now() } })
                    }}
                    className={`flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-left text-[13px] transition-colors hover:bg-sunken focus-visible:outline-2 focus-visible:outline-primary ${
                      selected === e.name ? 'bg-primary-soft text-primary' : 'text-fg'
                    }`}
                  >
                    <Icon size={15} strokeWidth={1.75} className="shrink-0" />
                    <span className="min-w-0 flex-1 truncate font-medium">{e.name}</span>
                    {e.ego && (
                      <Tag variant="filled" color="geekblue" className="me-0!">
                        自车
                      </Tag>
                    )}
                    {isDynamic(e) && (
                      <Tag
                        variant="filled"
                        color={motions.get(e.name)?.simulated ? 'cyan' : 'blue'}
                        className="me-0!"
                      >
                        {motions.get(e.name)?.simulated
                          ? '仿真'
                          : `${motions.get(e.name)?.keyframes.length} 帧`}
                      </Tag>
                    )}
                    {!poses.has(e.name) && (
                      <Tooltip
                        title={pos?.kind === 'unsupported' ? `暂不支持 ${pos.tag}` : '位置无法解析'}
                      >
                        <Tag variant="filled" color="orange" className="me-0!">
                          未定位
                        </Tag>
                      </Tooltip>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {entity ? (
        <EntityPropsForm
          key={entity.name}
          entity={entity}
          scene={scene}
          run={run}
          onRemove={remove}
        />
      ) : (
        <p className="p-4 text-center text-xs text-fg-3">选择目标物以编辑属性</p>
      )}

      {entity && (
        <div className="flex flex-wrap gap-1.5 border-t border-line p-3">
          <Button
            size="small"
            icon={<Copy size={14} strokeWidth={1.75} />}
            onClick={() => run(() => duplicateEntity(entity.name))}
          >
            复制
          </Button>
          <Button
            size="small"
            icon={<Code2 size={14} strokeWidth={1.75} />}
            onClick={() =>
              setUi({
                xmlOpen: true,
                xmlTab: 'xosc',
                xmlFocus: { kind: 'xosc', needle: `name="${entity.name}"`, nonce: Date.now() },
              })
            }
          >
            XML 定位
          </Button>
        </div>
      )}
    </div>
  )
}
