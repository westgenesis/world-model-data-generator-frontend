import { beforeEach, describe, expect, it } from 'vitest'
import { findSignalTiming } from '../core/openscenario/signals'
import { parseXml } from '../core/xml'
import { useSceneEditorStore } from '../stores/scene-editor-store'
import {
  addCrosswalkAt,
  addTrafficLightAt,
  addTurnArrowAt,
  deleteRoadItem,
  duplicateRoadItem,
  flipArrowDirection,
  moveRoadObjectByWorld,
  moveRoadSignalByWorld,
  refitCrosswalkWidth,
  rotateRoadItemBy,
  updateTrafficLightTiming,
} from './road-actions'
import { addElementById, duplicateEntity, rotateEntityBy } from './scene-actions'
import {
  addTrafficLightRoadReference,
  matchTrafficLightLanesToOrientation,
  removeTrafficLightRoadReference,
  setTrafficLightLaneMode,
  toggleTrafficLightLane,
} from './signal-lane-actions'
import { getSceneModel } from './use-scene-model'

const TWO_LANE_XODR = `<?xml version="1.0" encoding="UTF-8"?>
<OpenDRIVE>
  <header revMajor="1" revMinor="6" name="test"/>
  <road id="1" length="120" junction="-1" rule="RHT">
    <planView>
      <geometry s="0" x="0" y="0" hdg="0" length="120"><line/></geometry>
    </planView>
    <lanes>
      <laneSection s="0">
        <left>
          <lane id="1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane>
        </left>
        <center><lane id="0" type="none"/></center>
        <right>
          <lane id="-1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane>
        </right>
      </laneSection>
    </lanes>
  </road>
</OpenDRIVE>`

describe('road-actions 集成流程', () => {
  beforeEach(() => {
    useSceneEditorStore.getState().reset()
    useSceneEditorStore.getState().load('xodr', parseXml(TWO_LANE_XODR), 'road.xodr')
  })

  it('放置斑马线自动匹配道路宽度，并支持修改后重新自适应', () => {
    const cw = addCrosswalkAt(40, -1.5)
    const { road } = getSceneModel()
    expect(road?.roadObjects).toHaveLength(1)
    expect(road?.roadObjects[0]).toMatchObject({
      roadId: '1',
      width: 7,
      length: 3.5,
    })
    expect(road?.roadObjects[0].object.t).toBeCloseTo(0, 2)
    expect(useSceneEditorStore.getState().selectedRoadItem).toEqual({
      kind: 'object',
      roadId: '1',
      id: cw.id,
    })

    // 拖动并重新自适应（不得改变 xodrLoadId，避免画布重置缩放）
    const loadIdBefore = useSceneEditorStore.getState().xodrLoadId
    moveRoadObjectByWorld('1', cw.id, 60, 1)
    refitCrosswalkWidth('1', cw.id)
    expect(useSceneEditorStore.getState().xodrLoadId).toBe(loadIdBefore)
    expect(getSceneModel().road?.roadObjects[0].object.s).toBeCloseTo(60, 1)
    expect(getSceneModel().road?.roadObjects[0].object.t).toBeCloseTo(0, 2)
  })

  it('放置转弯箭头自动吸附到车道中心并沿车道行驶方向，反向与拖动换道生效', () => {
    // 放在左侧对向车道 (y = +1.8 → laneId = 1, 行驶方向 π)
    const arrow = addTurnArrowAt('left', '左转箭头', 30, 1.8)
    const item = getSceneModel().road?.roadObjects[0]
    expect(item?.object.arrowType).toBe('left')
    expect(item?.object.t).toBeCloseTo(1.75, 2)
    expect(Math.abs(item?.object.hdg ?? 0)).toBeCloseTo(Math.PI, 4)

    // 拖动到右侧车道 (y = -1.7 → laneId = -1, 行驶方向 0)
    moveRoadObjectByWorld('1', arrow.id, 50, -1.7)
    const moved = getSceneModel().road?.roadObjects[0]
    expect(moved?.object.t).toBeCloseTo(-1.75, 2)
    expect(moved?.object.hdg).toBeCloseTo(0, 4)

    // 手动反向 180° 后再次拖动，保持反向朝向不回弹
    flipArrowDirection('1', arrow.id)
    expect(Math.abs(getSceneModel().road?.roadObjects[0].object.hdg ?? 0)).toBeCloseTo(Math.PI, 4)

    moveRoadObjectByWorld('1', arrow.id, 65, -1.7)
    const draggedFlipped = getSceneModel().road?.roadObjects[0]
    expect(draggedFlipped?.object.s).toBeCloseTo(65, 1)
    expect(Math.abs(draggedFlipped?.object.hdg ?? 0)).toBeCloseTo(Math.PI, 4)
  })

  it('放置红绿灯同时写入 xodr 信号与 xosc 默认配时，支持一步撤销与删除清理', () => {
    const tl = addTrafficLightAt('standard', '红绿灯', 50, -1.5)
    const { road, scene } = getSceneModel()
    expect(road?.trafficLights).toHaveLength(1)
    expect(road?.trafficLights[0].signal).toMatchObject({
      id: tl.id,
      orientation: '+',
      mount: 'cantilever',
    })
    // 默认配时写入 xosc
    const plan = findSignalTiming(scene?.scenario.trafficSignalControllers ?? [], tl.id)
    expect(plan?.cycleDuration).toBe(30)

    // 修改配时
    updateTrafficLightTiming(
      tl.id,
      [
        { name: 'red', duration: 20, lamp: 'red' },
        { name: 'green', duration: 10, lamp: 'green' },
      ],
      3,
    )
    const updatedPlan = findSignalTiming(
      getSceneModel().scene?.scenario.trafficSignalControllers ?? [],
      tl.id,
    )
    expect(updatedPlan).toMatchObject({ delay: 3, cycleDuration: 30 })

    // 删除红绿灯同步清理 xodr 与 xosc 配时
    deleteRoadItem({ kind: 'signal', roadId: '1', id: tl.id })
    expect(getSceneModel().road?.trafficLights).toHaveLength(0)
    expect(
      findSignalTiming(getSceneModel().scene?.scenario.trafficSignalControllers ?? [], tl.id),
    ).toBeUndefined()

    // 撤销恢复红绿灯与配时
    useSceneEditorStore.getState().undo()
    expect(getSceneModel().road?.trafficLights).toHaveLength(1)
    expect(
      findSignalTiming(getSceneModel().scene?.scenario.trafficSignalControllers ?? [], tl.id),
    ).toBeDefined()
  })

  it('复制与快捷旋转目标物、斑马线和红绿灯（含配时同步复制）', () => {
    const tl = addTrafficLightAt('standard', '红绿灯', 40, -1.5)
    const tlCopy = duplicateRoadItem({ kind: 'signal', roadId: '1', id: tl.id })
    expect(tlCopy).toBeDefined()
    expect(getSceneModel().road?.trafficLights).toHaveLength(2)
    expect(
      findSignalTiming(getSceneModel().scene?.scenario.trafficSignalControllers ?? [], tlCopy!.id),
    ).toBeDefined()

    const cw = addCrosswalkAt(30, 0)
    rotateRoadItemBy({ kind: 'object', roadId: '1', id: cw.id }, Math.PI / 6)
    expect(getSceneModel().road?.roadObjects[0].object.hdg).toBeCloseTo(Math.PI / 6, 4)

    const car = addElementById('car', 20, -1.75)
    expect(car).toBeDefined()
    const carCopy = duplicateEntity(car!.name)
    expect(carCopy).toBeDefined()
    expect(getSceneModel().scene?.scenario.entities).toHaveLength(2)
    const beforeHdg = getSceneModel().scene?.poses.get(carCopy!)?.hdg ?? 0
    rotateEntityBy(carCopy!, Math.PI / 12)
    expect(getSceneModel().scene?.poses.get(carCopy!)?.hdg).toBeCloseTo(beforeHdg + Math.PI / 12, 4)
  })

  it('支持红绿灯本道路多车道关联、全车道模式切换、跨道路 signalReference 与复制/跨路拖动', () => {
    const multiRoadXodr = `<?xml version="1.0" encoding="UTF-8"?>
<OpenDRIVE>
  <header revMajor="1" revMinor="6"/>
  <road id="1" length="100" junction="-1" rule="RHT">
    <planView><geometry s="0" x="0" y="0" hdg="0" length="100"><line/></geometry></planView>
    <lanes>
      <laneSection s="0">
        <left><lane id="1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane></left>
        <center><lane id="0" type="none"/></center>
        <right>
          <lane id="-1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane>
          <lane id="-2" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane>
          <lane id="-3" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane>
        </right>
      </laneSection>
    </lanes>
  </road>
  <road id="2" length="80" junction="-1" rule="RHT">
    <planView><geometry s="0" x="0" y="40" hdg="0" length="80"><line/></geometry></planView>
    <lanes>
      <laneSection s="0">
        <center><lane id="0" type="none"/></center>
        <right>
          <lane id="-1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane>
        </right>
      </laneSection>
    </lanes>
  </road>
</OpenDRIVE>`
    useSceneEditorStore.getState().load('xodr', parseXml(multiRoadXodr), 'multi.xodr')

    // 落在道路 1 车道 -1 附近
    const tl = addTrafficLightAt('standard', '红绿灯', 50, -1.75)
    expect(getSceneModel().road?.trafficLights[0].signal.validities).toEqual([
      { fromLane: -1, toLane: -1 },
    ])

    // 追加不连续车道 -3 → 写入两段 <validity>
    toggleTrafficLightLane('1', tl.id, '1', -3)
    expect(getSceneModel().road?.trafficLights[0].signal.validities).toEqual([
      { fromLane: -3, toLane: -3 },
      { fromLane: -1, toLane: -1 },
    ])

    // 复制应完整保留多段 <validity>
    const copy = duplicateRoadItem({ kind: 'signal', roadId: '1', id: tl.id })
    const copiedSig = getSceneModel().road?.trafficLights.find((x) => x.signal.id === copy?.id)
    expect(copiedSig?.signal.validities).toEqual([
      { fromLane: -3, toLane: -3 },
      { fromLane: -1, toLane: -1 },
    ])

    // 切换为按方向全车道（清空 <validity>），再一键匹配同向车道（合并为 -3..-1）
    setTrafficLightLaneMode('1', tl.id, 'all')
    expect(
      getSceneModel().road?.trafficLights.find((x) => x.signal.id === tl.id)?.signal.validities,
    ).toEqual([])
    matchTrafficLightLanesToOrientation('1', tl.id)
    expect(
      getSceneModel().road?.trafficLights.find((x) => x.signal.id === tl.id)?.signal.validities,
    ).toEqual([{ fromLane: -3, toLane: -1 }])

    // 跨道路点选道路 2 车道 -1 → 自动在道路 2 写入 <signalReference>
    toggleTrafficLightLane('1', tl.id, '2', -1)
    expect(getSceneModel().road?.network.roads[1].signalReferences).toMatchObject([
      { id: tl.id, orientation: '+', validities: [{ fromLane: -1, toLane: -1 }] },
    ])

    // 再次点击取消最后一个车道 → 自动移除 <signalReference>
    toggleTrafficLightLane('1', tl.id, '2', -1)
    expect(getSceneModel().road?.network.roads[1].signalReferences).toHaveLength(0)

    // 通过面板添加并移除跨道路引用
    addTrafficLightRoadReference('1', tl.id, '2')
    expect(getSceneModel().road?.network.roads[1].signalReferences).toHaveLength(1)
    removeTrafficLightRoadReference(tl.id, '2')
    expect(getSceneModel().road?.network.roads[1].signalReferences).toHaveLength(0)

    // 跨道路拖动到道路 2 → 重映射 <validity> 到道路 2 车道 -1
    moveRoadSignalByWorld('1', tl.id, 30, 38.25)
    const moved = getSceneModel().road?.trafficLights.find((x) => x.signal.id === tl.id)
    expect(moved?.roadId).toBe('2')
    expect(moved?.signal.validities).toEqual([{ fromLane: -1, toLane: -1 }])

    // lanePickMode 在切换选中项或切换工具时自动退出
    useSceneEditorStore.getState().setUi({ lanePickMode: true })
    expect(useSceneEditorStore.getState().lanePickMode).toBe(true)
    useSceneEditorStore.getState().setUi({ tool: 'pan' })
    expect(useSceneEditorStore.getState().lanePickMode).toBe(false)
  })
})
