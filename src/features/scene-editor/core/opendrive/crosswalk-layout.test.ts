import { describe, expect, it } from 'vitest'
import { parseXml } from '../xml'
import { updateRoadObject } from './edit'
import { computeCrosswalkLayout, resolveRoadObjectGeometry } from './object-geometry'
import { parseOpenDrive } from './parse'

const rad2deg = (r: number) => (r * 180) / Math.PI

describe('斑马线 2 点参考边 <outline> 与 <markings><marking> 兼容解析', () => {
  it('横向斑马线（参考边为长轴）保留参考边偏转角、起止缩进与条纹宽间距', () => {
    const xodr = `<?xml version="1.0" encoding="UTF-8"?>
<OpenDRIVE>
  <header revMajor="1" revMinor="8"/>
  <road id="404" length="40" junction="-1">
    <planView>
      <geometry s="0" x="8.960002" y="-12.917837" hdg="0.043906" length="40"><line/></geometry>
    </planView>
    <lanes>
      <laneSection s="0">
        <center><lane id="0" type="none"/></center>
        <right><lane id="-1" type="driving"/></right>
      </laneSection>
    </lanes>
    <objects>
      <object id="1004" name="wsm_cw_4" type="crosswalk" s="20.275870" t="-2.626332" zOffset="0.01" orientation="none" length="37.045849" width="5.983432" height="0" hdg="0" subtype="zebra">
        <outlines>
          <outline id="0" closed="true">
            <cornerLocal u="-18.518606" v="-0.399960" z="0" height="0" id="0"/>
            <cornerLocal u="18.518606" v="0.399960" z="0" height="0" id="1"/>
          </outline>
        </outlines>
        <markings>
          <marking width="5.983432" color="white" zOffset="0.005" spaceLength="0.500000" lineLength="0.500000" startOffset="0.300000" stopOffset="0.300000">
            <cornerReference id="0"/>
            <cornerReference id="1"/>
          </marking>
        </markings>
      </object>
    </objects>
  </road>
</OpenDRIVE>`

    const net = parseOpenDrive(parseXml(xodr).doc)
    const obj = net.roads[0].objects[0]
    expect(obj.semantic).toBe('crosswalk')
    expect(obj.outlines).toHaveLength(1)
    expect(obj.outlines![0].closed).toBe(false)
    expect(obj.markings?.[0]).toMatchObject({
      color: 'white',
      width: 5.983432,
      lineLength: 0.5,
      spaceLength: 0.5,
      startOffset: 0.3,
      stopOffset: 0.3,
      cornerRefs: ['0', '1'],
    })
    expect(obj.crosswalkStyle).toEqual({ stripeWidth: 0.5, stripeGap: 0.5 })

    const geom = resolveRoadObjectGeometry(net.roads[0], obj)!
    expect(geom.localOutlines).toBeUndefined()
    expect(geom.markingEdge).toBeDefined()
    expect(geom.length).toBeCloseTo(37.045849, 4)
    expect(geom.width).toBeCloseTo(5.983432, 4)
    expect(rad2deg(geom.hdg + geom.markingEdge!.angleRad)).toBeCloseTo(3.75, 2)

    const layout = computeCrosswalkLayout({
      length: geom.length,
      width: geom.width,
      centerU: geom.centerU,
      centerV: geom.centerV,
      localOutlines: geom.localOutlines,
      markingEdge: geom.markingEdge,
      stripeWidth: obj.crosswalkStyle!.stripeWidth,
      stripeGap: obj.crosswalkStyle!.stripeGap,
    })
    expect(rad2deg(geom.hdg + layout.angleRad)).toBeCloseTo(3.75, 2)
    expect(layout.repeatSpan).toBeCloseTo(37.045849 - 0.6, 4)
    expect(layout.stripeLength).toBeCloseTo(5.983432, 4)
    expect(layout.stripeWidth).toBe(0.5)
    expect(layout.stripeGap).toBe(0.5)
    expect(layout.count).toBe(36)
  })

  it('竖向斑马线（参考边为短轴、marking/@width 为长轴）采用参考边偏转角且保持长轴重复防错', () => {
    const xodr = `<?xml version="1.0" encoding="UTF-8"?>
<OpenDRIVE>
  <header revMajor="1" revMinor="8"/>
  <road id="403" length="50" junction="-1">
    <planView>
      <geometry s="0" x="7.053954" y="-12.177345" hdg="0.059342" length="50"><line/></geometry>
    </planView>
    <lanes>
      <laneSection s="0">
        <center><lane id="0" type="none"/></center>
        <right><lane id="-1" type="driving"/></right>
      </laneSection>
    </lanes>
    <objects>
      <object id="1003" name="wsm_cw_3" type="crosswalk" s="3.634802" t="16.923810" zOffset="0.01" orientation="none" length="7.504548" width="36.407552" height="0" hdg="0" subtype="zebra">
        <outlines>
          <outline id="0" closed="true">
            <cornerLocal u="-3.752142" v="0.031417" z="0" height="0" id="0"/>
            <cornerLocal u="3.752142" v="-0.031417" z="0" height="0" id="1"/>
          </outline>
        </outlines>
        <markings>
          <marking width="36.407552" color="white" zOffset="0.005" spaceLength="0.500000" lineLength="0.500000" startOffset="0.300000" stopOffset="0.300000">
            <cornerReference id="0"/>
            <cornerReference id="1"/>
          </marking>
        </markings>
      </object>
    </objects>
  </road>
</OpenDRIVE>`

    const net = parseOpenDrive(parseXml(xodr).doc)
    const obj = net.roads[0].objects[0]
    const geom = resolveRoadObjectGeometry(net.roads[0], obj)!
    expect(geom.markingEdge).toBeDefined()
    expect(rad2deg(geom.hdg + geom.markingEdge!.angleRad)).toBeCloseTo(2.92, 2)

    const layout = computeCrosswalkLayout({
      length: geom.length,
      width: geom.width,
      centerU: geom.centerU,
      centerV: geom.centerV,
      localOutlines: geom.localOutlines,
      markingEdge: geom.markingEdge,
      stripeWidth: obj.crosswalkStyle!.stripeWidth,
      stripeGap: obj.crosswalkStyle!.stripeGap,
    })
    // 长轴重复方向为参考边法向 2.92° + 90° = 92.92°（而非 refHdg 的 93.40°），单根条纹长 7.50 m
    expect(rad2deg(geom.hdg + layout.angleRad)).toBeCloseTo(92.92, 2)
    expect(layout.repeatSpan).toBeCloseTo(36.407552 - 0.6, 4)
    expect(layout.stripeLength).toBeCloseTo(7.504547, 4)
    expect(layout.count).toBe(36)
  })

  it('非对称 startOffset/stopOffset 与编辑条纹间距时保留 marking 既有参数', () => {
    const xodr = `<?xml version="1.0" encoding="UTF-8"?>
<OpenDRIVE>
  <header revMajor="1" revMinor="8"/>
  <road id="1" length="50" junction="-1">
    <planView><geometry s="0" x="0" y="0" hdg="0" length="50"><line/></geometry></planView>
    <lanes>
      <laneSection s="0">
        <center><lane id="0" type="none"/></center>
        <right><lane id="-1" type="driving"/></right>
      </laneSection>
    </lanes>
    <objects>
      <object id="10" name="cw_asym" type="crosswalk" s="20" t="0" length="10" width="4" hdg="0">
        <outlines>
          <outline id="0" closed="true">
            <cornerLocal u="-5" v="0" id="0"/>
            <cornerLocal u="5" v="0" id="1"/>
          </outline>
        </outlines>
        <markings>
          <marking width="4" color="white" lineLength="0.6" spaceLength="0.5" startOffset="1.0" stopOffset="0.2">
            <cornerReference id="0"/>
            <cornerReference id="1"/>
          </marking>
        </markings>
      </object>
    </objects>
  </road>
</OpenDRIVE>`

    const doc = parseXml(xodr).doc
    const net = parseOpenDrive(doc)
    const obj = net.roads[0].objects[0]
    const geom = resolveRoadObjectGeometry(net.roads[0], obj)!
    const layout = computeCrosswalkLayout({
      length: geom.length,
      width: geom.width,
      centerU: geom.centerU,
      centerV: geom.centerV,
      markingEdge: geom.markingEdge,
      stripeWidth: obj.crosswalkStyle!.stripeWidth,
      stripeGap: obj.crosswalkStyle!.stripeGap,
    })
    expect(layout.repeatSpan).toBeCloseTo(8.8, 6)
    expect(layout.originU).toBeCloseTo(0.4, 6)
    expect(layout.originV).toBeCloseTo(0, 6)

    // 仅修改 stripeGap 时，stripeWidth 应保留来自 marking/@lineLength 的 0.6
    const updated = updateRoadObject(doc, '1', '10', { crosswalkStyle: { stripeGap: 0.3 } })
    const updatedObj = parseOpenDrive(updated).roads[0].objects[0]
    expect(updatedObj.crosswalkStyle).toEqual({ stripeWidth: 0.6, stripeGap: 0.3 })
  })
})
