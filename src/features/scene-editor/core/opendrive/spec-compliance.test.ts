import { describe, expect, it } from 'vitest'
import { validateRoadSignals } from '../validate-signals'
import { parseXml } from '../xml'
import { addRoadObject } from './edit'
import { buildNetworkMesh, laneSpansAt, laneToWorld } from './lanes'
import { expandRoadObjectRepeats, resolveRoadObjectGeometry } from './object-geometry'
import { parseOpenDrive } from './parse'

describe('ASAM OpenDRIVE 规范合规性', () => {
  it('lane/border 按规范采用带符号绝对 t 坐标（左正右负），不再翻转右侧车道', () => {
    const xodr = `<?xml version="1.0" encoding="UTF-8"?>
<OpenDRIVE>
  <header revMajor="1" revMinor="6"/>
  <road id="1" length="50" junction="-1">
    <planView><geometry s="0" x="0" y="0" hdg="0" length="50"><line/></geometry></planView>
    <lanes>
      <laneSection s="0">
        <left><lane id="1" type="driving"><border sOffset="0" a="3.5" b="0" c="0" d="0"/></lane></left>
        <center><lane id="0" type="none"/></center>
        <right><lane id="-1" type="driving"><border sOffset="0" a="-3.5" b="0" c="0" d="0"/></lane></right>
      </laneSection>
    </lanes>
  </road>
</OpenDRIVE>`
    const net = parseOpenDrive(parseXml(xodr).doc)
    const road = net.roads[0]
    const spans = laneSpansAt(road, road.laneSections[0], 25)
    expect(spans.get(1)).toEqual({ inner: 0, outer: 3.5 })
    expect(spans.get(-1)).toEqual({ inner: 0, outer: -3.5 })
    expect(laneToWorld(road, -1, 25)?.y).toBeCloseTo(-1.75)
    expect(laneToWorld(road, 1, 25)?.y).toBeCloseTo(1.75)
  })

  it('支持 laneSection singleSide="true" 延续前序车道段未声明的一侧', () => {
    const xodr = `<?xml version="1.0" encoding="UTF-8"?>
<OpenDRIVE>
  <header revMajor="1" revMinor="6"/>
  <road id="1" length="100" junction="-1">
    <planView><geometry s="0" x="0" y="0" hdg="0" length="100"><line/></geometry></planView>
    <lanes>
      <laneSection s="0">
        <left><lane id="1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane></left>
        <center><lane id="0" type="none"/></center>
        <right><lane id="-1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane></right>
      </laneSection>
      <laneSection s="50" singleSide="true">
        <right>
          <lane id="-1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane>
          <lane id="-2" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane>
        </right>
      </laneSection>
    </lanes>
  </road>
</OpenDRIVE>`
    const net = parseOpenDrive(parseXml(xodr).doc)
    expect(net.warnings).toHaveLength(0)
    const sec2 = net.roads[0].laneSections[1]
    expect(sec2.left.map((l) => l.id)).toEqual([1])
    expect(sec2.right.map((l) => l.id)).toEqual([-1, -2])
    expect(laneToWorld(net.roads[0], 1, 75)?.y).toBeCloseTo(1.75)
    expect(laneToWorld(net.roads[0], -2, 75)?.y).toBeCloseTo(-5.25)
  })

  it('roadMark 支持 solid broken / broken solid / broken broken / botts dots 与显式 <type><line>', () => {
    const xodr = `<?xml version="1.0" encoding="UTF-8"?>
<OpenDRIVE>
  <header revMajor="1" revMinor="6"/>
  <road id="1" length="60" junction="-1">
    <planView><geometry s="0" x="0" y="0" hdg="0" length="60"><line/></geometry></planView>
    <lanes>
      <laneSection s="0">
        <left>
          <lane id="1" type="driving">
            <width sOffset="0" a="3.5" b="0" c="0" d="0"/>
            <roadMark sOffset="0" type="solid broken" color="standard" width="0.15"/>
          </lane>
        </left>
        <center>
          <lane id="0" type="none">
            <roadMark sOffset="0" type="broken solid" color="yellow" width="0.15"/>
          </lane>
        </center>
        <right>
          <lane id="-1" type="driving">
            <width sOffset="0" a="3.5" b="0" c="0" d="0"/>
            <roadMark sOffset="0" type="broken" color="blue" width="0.12">
              <type name="custom">
                <line length="2" space="4" tOffset="0.1" sOffset="0" width="0.18"/>
              </type>
            </roadMark>
            <roadMark sOffset="30" type="botts dots" color="white" width="0.14"/>
          </lane>
        </right>
      </laneSection>
    </lanes>
  </road>
</OpenDRIVE>`
    const net = parseOpenDrive(parseXml(xodr).doc)
    const mesh = buildNetworkMesh(net, 10)

    // center lane (id=0) broken solid: 第一条在 +t（左）为 broken，第二条在 -t（右）为 solid
    const yellowMarks = mesh.marks.filter((m) => m.color === 'yellow')
    expect(yellowMarks).toHaveLength(2)
    expect(yellowMarks[0].type).toBe('broken')
    expect(yellowMarks[0].points[1]).toBeGreaterThan(0)
    expect(yellowMarks[1].type).toBe('solid')
    expect(yellowMarks[1].points[1]).toBeLessThan(0)

    // left lane (id=1) solid broken: 内侧（-t 方向，y < 3.5）为 solid，外侧（+t 方向，y > 3.5）为 broken
    const stdMarks = mesh.marks.filter((m) => m.color === 'standard')
    expect(stdMarks).toHaveLength(2)
    expect(stdMarks[0].type).toBe('solid')
    expect(stdMarks[0].points[1]).toBeLessThan(3.5)
    expect(stdMarks[1].type).toBe('broken')
    expect(stdMarks[1].points[1]).toBeGreaterThan(3.5)

    // 显式 <type><line> 使用自定义 dash [2, 4] 与 width 0.18
    const customMark = mesh.marks.find((m) => m.color === 'blue')
    expect(customMark?.dash).toEqual([2, 4])
    expect(customMark?.width).toBeCloseTo(0.18)

    // botts dots
    const botts = mesh.marks.find((m) => m.color === 'white')
    expect(botts?.dash).toEqual([0.16, 1.2])
  })

  it('支持 object/@radius、离散/连续 <repeat> 展开与静态交通标志识别', () => {
    const xodr = `<?xml version="1.0" encoding="UTF-8"?>
<OpenDRIVE>
  <header revMajor="1" revMinor="6"/>
  <road id="1" length="100" junction="-1">
    <planView><geometry s="0" x="0" y="0" hdg="0" length="100"><line/></geometry></planView>
    <lanes>
      <laneSection s="0">
        <center><lane id="0" type="none"/></center>
        <right><lane id="-1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane></right>
      </laneSection>
    </lanes>
    <objects>
      <object id="1" name="Tree1" type="tree" s="10" t="5" radius="2.5" height="6">
        <repeat s="10" length="40" distance="10" tStart="5" tEnd="5"/>
      </object>
      <object id="2" name="Guardrail" type="barrier" s="0" t="-4" width="0.3" height="0.8">
        <repeat s="0" length="30" distance="0" tStart="-4" tEnd="-4" widthStart="0.3" widthEnd="0.3"/>
      </object>
    </objects>
    <signals>
      <signal id="50" name="Speed60" s="15" t="-4.5" dynamic="no" orientation="+" type="274" subtype="60" value="60" unit="km/h"/>
      <signal id="51" name="StopSign" s="80" t="-4.5" dynamic="no" orientation="+" type="206"/>
      <signal id="52" name="YieldSign" s="90" t="-4.5" dynamic="no" orientation="+" type="205"/>
    </signals>
  </road>
</OpenDRIVE>`
    const net = parseOpenDrive(parseXml(xodr).doc)
    const road = net.roads[0]

    const treeGeom = resolveRoadObjectGeometry(road, road.objects[0])
    expect(treeGeom?.length).toBeCloseTo(5)
    expect(treeGeom?.width).toBeCloseTo(5)

    const treeRepeats = expandRoadObjectRepeats(road, road.objects[0])
    expect(treeRepeats).toHaveLength(5)
    expect(treeRepeats[0]).toMatchObject({ kind: 'discrete', x: 10, y: 5, length: 5, width: 5 })
    expect(treeRepeats[4]).toMatchObject({ kind: 'discrete', x: 50, y: 5 })

    const railRepeats = expandRoadObjectRepeats(road, road.objects[1])
    expect(railRepeats).toHaveLength(1)
    expect(railRepeats[0].kind).toBe('continuous')
    if (railRepeats[0].kind === 'continuous') {
      expect(railRepeats[0].polygon.length).toBeGreaterThanOrEqual(8)
    }

    expect(road.signals.map((s) => s.signKind)).toEqual(['speedLimit', 'stop', 'yield'])
  })

  it('addRoadObject 严格遵循 OpenDRIVE XSD 子节点顺序（material 位于 userData 之前）', () => {
    const base = parseXml(`<OpenDRIVE><header revMajor="1" revMinor="6"/>
      <road id="1" length="100" junction="-1">
        <planView><geometry s="0" x="0" y="0" hdg="0" length="100"><line/></geometry></planView>
        <lanes><laneSection s="0"><center><lane id="0" type="none"/></center></laneSection></lanes>
      </road></OpenDRIVE>`).doc
    const next = addRoadObject(base, '1', {
      id: '100',
      name: '斑马线1',
      semantic: 'crosswalk',
      markingColor: 'white',
      s: 20,
      t: 0,
      hdg: 0,
      length: 3.5,
      width: 7,
      crosswalkStyle: { stripeWidth: 0.45, stripeGap: 0.45 },
    })
    const objEl = next.querySelector('object[id="100"]')!
    const tags = Array.from(objEl.children).map((c) => c.tagName)
    expect(tags).toEqual(['material', 'userData'])
  })

  it('校验重复道路 ID、越界 s 坐标以及 laneOffset 与 border 冲突', () => {
    const xodr = `<?xml version="1.0" encoding="UTF-8"?>
<OpenDRIVE>
  <header revMajor="1" revMinor="6"/>
  <road id="1" length="50" junction="-1">
    <planView><geometry s="0" x="0" y="0" hdg="0" length="50"><line/></geometry></planView>
    <lanes>
      <laneOffset s="0" a="0.5" b="0" c="0" d="0"/>
      <laneSection s="0">
        <center><lane id="0" type="none"/></center>
        <right><lane id="-1" type="driving"><border sOffset="0" a="-3.5" b="0" c="0" d="0"/></lane></right>
      </laneSection>
    </lanes>
    <objects><object id="9" name="OutOfBounds" type="crosswalk" s="65" t="0" length="3" width="7"/></objects>
  </road>
  <road id="1" length="50" junction="-1">
    <planView><geometry s="0" x="50" y="0" hdg="0" length="50"><line/></geometry></planView>
    <lanes><laneSection s="0"><center><lane id="0" type="none"/></center></laneSection></lanes>
  </road>
</OpenDRIVE>`
    const net = parseOpenDrive(parseXml(xodr).doc)
    const msgs = validateRoadSignals(net).map((i) => i.message)
    expect(msgs.some((m) => m.includes('重复的道路 ID'))).toBe(true)
    expect(msgs.some((m) => m.includes('超出道路长度'))).toBe(true)
    expect(msgs.some((m) => m.includes('laneOffset 与 lane/border'))).toBe(true)
  })
})
