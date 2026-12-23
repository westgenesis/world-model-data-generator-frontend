import { describe, expect, it } from 'vitest'
import { parseXml, serializeXml } from '../xml'
import { addRoadSignal, moveRoadSignal, removeRoadSignal, updateRoadSignal } from './edit'
import {
  removeSignalReference,
  setSignalValidities,
  upsertSignalReference,
} from './edit-signal-lanes'
import { parseOpenDrive } from './parse'
import {
  compressLaneIdsToValidities,
  formatSignalLaneSummary,
  isLaneMatchingOrientation,
  laneTravelOrientation,
  resolveSignalBindingOnRoad,
  resolveTrafficLightBindings,
} from './signal-lanes'

const INTERSECTION_XODR = `<?xml version="1.0" encoding="UTF-8"?>
<OpenDRIVE>
  <header revMajor="1" revMinor="6" name="signal-lanes-test"/>
  <road id="1" length="100" junction="-1" rule="RHT">
    <planView><geometry s="0" x="0" y="0" hdg="0" length="100"><line/></geometry></planView>
    <lanes>
      <laneSection s="0">
        <left>
          <lane id="1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane>
          <lane id="2" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane>
          <lane id="3" type="sidewalk"><width sOffset="0" a="2" b="0" c="0" d="0"/></lane>
        </left>
        <center><lane id="0" type="none"/></center>
        <right>
          <lane id="-1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane>
          <lane id="-2" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane>
          <lane id="-3" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane>
          <lane id="-4" type="sidewalk"><width sOffset="0" a="2" b="0" c="0" d="0"/></lane>
        </right>
      </laneSection>
    </lanes>
    <signals>
      <signal id="1001" name="TL_Main" s="95" t="-11" dynamic="yes" orientation="+" zOffset="5.2" country="OpenDRIVE" type="1000001" subtype="-1" height="1" width="0.35">
        <validity fromLane="-2" toLane="-1"/>
        <userData code="wmdg:trafficLight" lightKind="standard" mount="cantilever" armLength="5"/>
      </signal>
    </signals>
  </road>
  <road id="101" length="40" junction="100" rule="RHT">
    <planView><geometry s="0" x="100" y="0" hdg="0" length="40"><line/></geometry></planView>
    <lanes>
      <laneSection s="0">
        <center><lane id="0" type="none"/></center>
        <right>
          <lane id="-1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane>
          <lane id="-2" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane>
        </right>
      </laneSection>
    </lanes>
    <signals>
      <signalReference id="1001" s="0" t="0" orientation="+">
        <validity fromLane="-1" toLane="-1"/>
      </signalReference>
      <userData code="keep" value="1"/>
    </signals>
  </road>
  <road id="2" length="60" junction="-1" rule="LHT">
    <planView><geometry s="0" x="0" y="40" hdg="0" length="60"><line/></geometry></planView>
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

describe('OpenDRIVE 标准信号车道关联算法', () => {
  it('将车道 ID 集合压缩为符合 fromLane ≤ toLane 且不含车道 0 的标准区间', () => {
    expect(compressLaneIdsToValidities([-1, -2])).toEqual([{ fromLane: -2, toLane: -1 }])
    expect(compressLaneIdsToValidities([-3, -1])).toEqual([
      { fromLane: -3, toLane: -3 },
      { fromLane: -1, toLane: -1 },
    ])
    expect(compressLaneIdsToValidities([-1, 1, 0, -1])).toEqual([
      { fromLane: -1, toLane: -1 },
      { fromLane: 1, toLane: 1 },
    ])
    expect(compressLaneIdsToValidities([])).toEqual([])
  })

  it('按 RHT / LHT 正确判定车道行驶方向与信号 orientation 匹配关系', () => {
    const net = parseOpenDrive(parseXml(INTERSECTION_XODR).doc)
    const rhtRoad = net.roads[0]
    const lhtRoad = net.roads[2]

    expect(laneTravelOrientation(rhtRoad, -1)).toBe('+')
    expect(laneTravelOrientation(rhtRoad, 1)).toBe('-')
    expect(isLaneMatchingOrientation(rhtRoad, -2, '+')).toBe(true)
    expect(isLaneMatchingOrientation(rhtRoad, 1, '+')).toBe(false)
    expect(isLaneMatchingOrientation(rhtRoad, 1, 'none')).toBe(true)

    expect(laneTravelOrientation(lhtRoad, 1)).toBe('+')
    expect(laneTravelOrientation(lhtRoad, -1)).toBe('-')
  })

  it('解析本道路 <validity> 与跨道路 <signalReference>，以及省略 <validity> 的全方向语义', () => {
    const net = parseOpenDrive(parseXml(INTERSECTION_XODR).doc)
    const road1 = net.roads[0]
    const sig = road1.signals[0]

    const bindings = resolveTrafficLightBindings(net, '1', sig)
    expect(bindings.primary).toMatchObject({
      mode: 'explicit',
      laneIds: [-1, -2],
      missingLaneIds: [],
      directionConflictLaneIds: [],
    })
    expect(bindings.references).toHaveLength(1)
    expect(bindings.references[0]).toMatchObject({
      roadId: '101',
      binding: { mode: 'explicit', laneIds: [-1] },
    })
    expect(bindings.allLanes).toHaveLength(3)
    expect(formatSignalLaneSummary(bindings.primary, bindings.references.length)).toBe(
      '车道 -1,-2 +1路',
    )

    // 省略 <validity> 时自动覆盖 orientation="+" 方向的全部可通行车道（不含人行道 -4）
    const allBinding = resolveSignalBindingOnRoad(road1, 95, '+', [])
    expect(allBinding).toMatchObject({
      mode: 'all',
      laneIds: [-1, -2, -3],
    })
    expect(formatSignalLaneSummary(allBinding, 0)).toBe('同向全车道')

    // 显式区间指向不存在的车道与反向车道时能诊断出冲突
    const conflict = resolveSignalBindingOnRoad(road1, 95, '+', [
      { fromLane: 1, toLane: 1 },
      { fromLane: -9, toLane: -9 },
    ])
    expect(conflict?.missingLaneIds).toEqual([-9])
    expect(conflict?.directionConflictLaneIds).toEqual([1])
  })
})

describe('OpenDRIVE <validity> 与 <signalReference> 无损 DOM 编辑', () => {
  it('编辑 <signal>/<validity> 保持在 <userData> 之前，支持多区间与清空', () => {
    const orig = parseXml(INTERSECTION_XODR)
    // 写入两段不连续区间
    let doc = setSignalValidities(orig.doc, '1', '1001', [
      { fromLane: -3, toLane: -3 },
      { fromLane: -1, toLane: -1 },
    ])
    const sigEl = doc.querySelector('road[id="1"] signal[id="1001"]')!
    const tags = Array.from(sigEl.children).map((c) => c.tagName)
    expect(tags).toEqual(['validity', 'validity', 'userData'])

    const reparsed = parseOpenDrive(
      parseXml(serializeXml({ doc, declaration: orig.declaration })).doc,
    )
    expect(reparsed.roads[0].signals[0].validities).toEqual([
      { fromLane: -3, toLane: -3 },
      { fromLane: -1, toLane: -1 },
    ])

    // 通过 updateRoadSignal 清空 <validity>
    doc = updateRoadSignal(doc, '1', '1001', { validities: [] })
    expect(parseOpenDrive(doc).roads[0].signals[0].validities).toEqual([])
    expect(doc.querySelectorAll('road[id="1"] signal[id="1001"] > validity')).toHaveLength(0)
  })

  it('增改删跨道路 <signalReference> 保持 XSD 顺序（signal → signalReference → userData）', () => {
    const orig = parseXml(INTERSECTION_XODR)
    // 在道路 101 上新增物理信号并更新已有 signalReference
    let doc = addRoadSignal(orig.doc, '101', {
      id: '2001',
      name: 'TL_Conn',
      s: 10,
      t: -8,
      orientation: '+',
      lightKind: 'straight',
      mount: 'pole',
      armLength: 0,
      validities: [{ fromLane: -2, toLane: -1 }],
    })
    doc = upsertSignalReference(doc, '101', {
      id: '1001',
      s: 2,
      t: 0,
      orientation: '+',
      validities: [{ fromLane: -2, toLane: -1 }],
    })
    const signals101 = doc.querySelector('road[id="101"] > signals')!
    expect(Array.from(signals101.children).map((c) => c.tagName)).toEqual([
      'signal',
      'signalReference',
      'userData',
    ])

    // 新增道路 2 的 signalReference，再移除之并清理空 <signals>
    doc = upsertSignalReference(doc, '2', {
      id: '1001',
      s: 5,
      t: 0,
      orientation: '+',
      validities: [{ fromLane: 1, toLane: 1 }],
    })
    expect(parseOpenDrive(doc).roads[2].signalReferences).toHaveLength(1)

    doc = removeSignalReference(doc, '2', '1001')
    expect(doc.querySelector('road[id="2"] > signals')).toBeNull()
  })

  it('删除物理红绿灯级联清理其他道路的 <signalReference>；跨路迁移自动移除目标道路重复引用', () => {
    const orig = parseXml(INTERSECTION_XODR)

    // 迁移 1001 到道路 101 时，道路 101 原有 <signalReference id="1001"> 应自动移除
    const moved = moveRoadSignal(orig.doc, '1', '1001', '101', 5, -8, '+', [
      { fromLane: -1, toLane: -1 },
    ])
    const movedNet = parseOpenDrive(moved)
    expect(movedNet.roads[1].signals.map((s) => s.id)).toEqual(['1001'])
    expect(movedNet.roads[1].signalReferences).toHaveLength(0)

    // 删除 1001 时，道路 101 上的 <signalReference id="1001"> 同步清除
    const removed = removeRoadSignal(orig.doc, '1', '1001')
    const removedNet = parseOpenDrive(removed)
    expect(removedNet.roads[0].signals).toHaveLength(0)
    expect(removedNet.roads[1].signalReferences).toHaveLength(0)
  })
})
