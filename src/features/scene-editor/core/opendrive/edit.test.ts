import { describe, expect, it } from 'vitest'
import { parseXml, serializeXml } from '../xml'
import {
  addRoadObject,
  addRoadSignal,
  moveRoadObject,
  moveRoadSignal,
  nextRoadElementId,
  removeRoadObject,
  removeRoadSignal,
  updateRoadObject,
  updateRoadSignal,
} from './edit'
import { buildNetworkMesh } from './lanes'
import { parseOpenDrive, parseTurnArrowType } from './parse'
import { projectToRoad, roadDrivableSpanAt } from './project'

const BASE_XODR = `<?xml version="1.0" encoding="UTF-8"?>
<OpenDRIVE>
  <header revMajor="1" revMinor="6" name="two-roads"/>
  <road id="1" length="100" junction="-1" rule="RHT">
    <planView>
      <geometry s="0" x="0" y="0" hdg="0" length="100"><line/></geometry>
    </planView>
    <lanes>
      <laneSection s="0">
        <left>
          <lane id="1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane>
          <lane id="2" type="sidewalk"><width sOffset="0" a="2" b="0" c="0" d="0"/></lane>
        </left>
        <center><lane id="0" type="none"/></center>
        <right>
          <lane id="-1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane>
          <lane id="-2" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane>
        </right>
      </laneSection>
    </lanes>
    <userData code="vendor" value="keep"/>
  </road>
  <road id="2" length="80" junction="-1" rule="RHT">
    <planView>
      <geometry s="0" x="0" y="30" hdg="0" length="80"><line/></geometry>
    </planView>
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

describe('OpenDRIVE objects & signals 解析与投影', () => {
  it('解析斑马线（含 outline）、转弯箭头与红绿灯', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<OpenDRIVE>
  <header revMajor="1" revMinor="6"/>
  <road id="1" length="100" junction="-1">
    <planView><geometry s="0" x="0" y="0" hdg="0" length="100"><line/></geometry></planView>
    <lanes><laneSection s="0"><center><lane id="0" type="none"/></center>
      <right><lane id="-1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane></right>
    </laneSection></lanes>
    <objects>
      <object id="10" name="Crosswalk_A" type="crosswalk" s="40" t="0" zOffset="0" hdg="0" length="0" width="0" height="0.01">
        <outline>
          <cornerLocal u="-2" v="-4"/>
          <cornerLocal u="2" v="-4"/>
          <cornerLocal u="2" v="4"/>
          <cornerLocal u="-2" v="4"/>
        </outline>
        <userData code="wmdg:crosswalk" stripeWidth="0.5" stripeGap="0.4"/>
      </object>
      <object id="11" name="Arrow_SL" type="roadMark" subtype="straightLeft" s="25" t="-1.75" zOffset="0" hdg="0" length="6" width="1.8" height="0.01"/>
    </objects>
    <signals>
      <signal id="20" name="TL_Left" s="38" t="-4.5" dynamic="yes" orientation="+" zOffset="5.2" country="DE" type="1000011" subtype="10" height="1" width="0.35" hOffset="0">
        <validity fromLane="-1" toLane="-1"/>
      </signal>
      <signal id="21" name="Speed50" s="10" t="-4.5" dynamic="no" orientation="+" zOffset="2.2" country="DE" type="274" subtype="50" value="50" unit="km/h"/>
    </signals>
  </road>
</OpenDRIVE>`
    const net = parseOpenDrive(parseXml(xml).doc)
    const road = net.roads[0]
    expect(road.objects).toHaveLength(2)
    expect(road.objects[0]).toMatchObject({
      id: '10',
      semantic: 'crosswalk',
      crosswalkStyle: { stripeWidth: 0.5, stripeGap: 0.4 },
    })
    expect(road.objects[0].outline).toHaveLength(4)
    expect(road.objects[1]).toMatchObject({
      id: '11',
      semantic: 'arrow',
      arrowType: 'straight-left',
    })

    expect(road.signals).toHaveLength(2)
    expect(road.signals[0]).toMatchObject({
      id: '20',
      isTrafficLight: true,
      lightKind: 'left',
      mount: 'pole',
      armLength: 0,
      validities: [{ fromLane: -1, toLane: -1 }],
    })
    expect(road.signals[1].isTrafficLight).toBe(false)
  })

  it('识别各种导向箭头别名', () => {
    expect(parseTurnArrowType('straight')).toBe('straight')
    expect(parseTurnArrowType('leftTurn')).toBe('left')
    expect(parseTurnArrowType('right_turn')).toBe('right')
    expect(parseTurnArrowType('straight-left')).toBe('straight-left')
    expect(parseTurnArrowType('throughRight')).toBe('straight-right')
    expect(parseTurnArrowType('left_right')).toBe('left-right')
    expect(parseTurnArrowType('u-turn')).toBe('u-turn')
    expect(parseTurnArrowType('掉头箭头')).toBe('u-turn')
  })

  it('计算可通行车道跨度与道路坐标投影', () => {
    const net = parseOpenDrive(parseXml(BASE_XODR).doc)
    const mesh = buildNetworkMesh(net, 2)
    // 道路 1 可通行车道：左 1 (0..3.5) + 右 -1 (0..-3.5) + 右 -2 (-3.5..-7) → 总宽 10.5，中心 -1.75
    const span = roadDrivableSpanAt(net.roads[0], 50)
    expect(span).toBeDefined()
    expect(span?.minT).toBeCloseTo(-7)
    expect(span?.maxT).toBeCloseTo(3.5)
    expect(span?.width).toBeCloseTo(10.5)
    expect(span?.centerT).toBeCloseTo(-1.75)

    // 投影到道路 1 右 2 车道中心附近 (x=42, y=-5.1)
    const proj = projectToRoad(mesh, net, 42, -5.1)
    expect(proj).toMatchObject({ roadId: '1', laneId: -2 })
    expect(proj?.s).toBeCloseTo(42, 2)
    expect(proj?.t).toBeCloseTo(-5.1, 2)
    expect(proj?.laneCenterT).toBeCloseTo(-5.25, 2)
    expect(proj?.laneWidth).toBeCloseTo(3.5, 2)
  })
})

describe('OpenDRIVE objects & signals 无损 DOM 编辑', () => {
  it('新增斑马线与红绿灯保持 XSD 节点顺序（objects → signals → userData）且不修改原文档', () => {
    const orig = parseXml(BASE_XODR)
    const id1 = nextRoadElementId(orig.doc, 100)
    expect(id1).toBe('100')

    let doc = addRoadObject(orig.doc, '1', {
      id: id1,
      name: '斑马线1',
      semantic: 'crosswalk',
      s: 45,
      t: -1.75,
      hdg: 0,
      length: 3.5,
      width: 10.5,
      crosswalkStyle: { stripeWidth: 0.45, stripeGap: 0.45 },
    })
    const id2 = nextRoadElementId(doc, 100)
    expect(id2).toBe('101')
    doc = addRoadSignal(doc, '1', {
      id: id2,
      name: '红绿灯1',
      s: 42,
      t: -7.8,
      orientation: '+',
      lightKind: 'standard',
      mount: 'cantilever',
      armLength: 4.5,
    })

    // 原文档保持不变
    expect(parseOpenDrive(orig.doc).roads[0].objects).toHaveLength(0)
    expect(parseOpenDrive(orig.doc).roads[0].signals).toHaveLength(0)

    // 新文档节点顺序合规且保留原 userData
    const road1 = doc.querySelector('road[id="1"]')!
    const tags = Array.from(road1.children).map((c) => c.tagName)
    expect(tags.indexOf('objects')).toBeLessThan(tags.indexOf('signals'))
    expect(tags.indexOf('signals')).toBeLessThan(tags.indexOf('userData'))

    // 序列化后重新解析一致
    const text = serializeXml({ doc, declaration: orig.declaration })
    const reparsed = parseOpenDrive(parseXml(text).doc)
    expect(reparsed.roads[0].objects[0]).toMatchObject({
      id: '100',
      name: '斑马线1',
      semantic: 'crosswalk',
      width: 10.5,
    })
    expect(reparsed.roads[0].signals[0]).toMatchObject({
      id: '101',
      name: '红绿灯1',
      isTrafficLight: true,
      mount: 'cantilever',
      armLength: 4.5,
    })
  })

  it('更新、跨道路迁移与删除道路物体和信号灯并清理空容器', () => {
    const orig = parseXml(BASE_XODR)
    let doc = addRoadObject(orig.doc, '1', {
      id: '200',
      name: '左转箭头1',
      semantic: 'arrow',
      arrowType: 'left',
      s: 20,
      t: -1.75,
      hdg: 0,
      length: 6,
      width: 1.8,
    })
    doc = updateRoadObject(doc, '1', '200', { arrowType: 'straight-left', length: 7 })
    expect(parseOpenDrive(doc).roads[0].objects[0]).toMatchObject({
      arrowType: 'straight-left',
      length: 7,
    })

    // 迁移到道路 2
    doc = moveRoadObject(doc, '1', '200', '2', 30, -1.75, Math.PI)
    const afterMove = parseOpenDrive(doc)
    expect(afterMove.roads[0].objects).toHaveLength(0)
    expect(afterMove.roads[1].objects).toHaveLength(1)
    expect(afterMove.roads[1].objects[0].s).toBeCloseTo(30)
    expect(doc.querySelector('road[id="1"] > objects')).toBeNull()

    // 删除物体后清理空的 <objects>
    doc = removeRoadObject(doc, '2', '200')
    expect(doc.querySelector('road[id="2"] > objects')).toBeNull()

    // 信号灯更新、跨路迁移与删除
    doc = addRoadSignal(doc, '1', {
      id: '300',
      name: '红绿灯1',
      s: 40,
      t: -7.5,
      orientation: '+',
      lightKind: 'standard',
      mount: 'cantilever',
      armLength: 4,
    })
    doc = updateRoadSignal(doc, '1', '300', {
      lightKind: 'left',
      mount: 'pole',
      armLength: 0,
      zOffset: 3,
    })
    expect(parseOpenDrive(doc).roads[0].signals[0]).toMatchObject({
      lightKind: 'left',
      mount: 'pole',
      type: '1000011',
      subtype: '10',
    })
    doc = moveRoadSignal(doc, '1', '300', '2', 50, -4.2, '+')
    expect(doc.querySelector('road[id="1"] > signals')).toBeNull()
    expect(parseOpenDrive(doc).roads[1].signals).toHaveLength(1)

    doc = removeRoadSignal(doc, '2', '300')
    expect(doc.querySelector('road[id="2"] > signals')).toBeNull()
  })
})
