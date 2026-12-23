import Konva from 'konva'
import { describe, expect, it } from 'vitest'
import { parseXml } from '../xml'
import { moveRoadObject, updateRoadObject } from './edit'
import { localCornerToWorld, resolveRoadObjectGeometry } from './object-geometry'
import { parseOpenDrive, parseTurnArrowType } from './parse'

describe('OpenDRIVE 地面标记箭头与 outline/hdg 规范校验', () => {
  it('cornerLocal 轮廓严格叠加参考线切线角与 object/@hdg（斜向道路与局部 +v 箭头）', () => {
    const roadHdg = Math.PI / 6 // 道路朝向 30°
    const objHdg = -Math.PI / 2 // 箭头局部顶点沿 +v 绘制，通过 hdg = -90° 转回沿道路 +s 方向
    const xodr = `<?xml version="1.0" encoding="UTF-8"?>
<OpenDRIVE>
  <header revMajor="1" revMinor="6"/>
  <road id="1" length="100" junction="-1">
    <planView>
      <geometry s="0" x="10" y="20" hdg="${roadHdg}" length="100"><line/></geometry>
    </planView>
    <lanes>
      <laneSection s="0">
        <center><lane id="0" type="none"/></center>
        <right><lane id="-1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane></right>
      </laneSection>
    </lanes>
    <objects>
      <object id="101" name="Arrow_Straight_LocalV" type="roadMark" subtype="straight" s="50" t="-1.75" zOffset="0" hdg="${objHdg}" orientation="+" length="0" width="0" height="0">
        <outline>
          <cornerLocal u="0" v="3" z="0" height="0"/>
          <cornerLocal u="-0.8" v="1.2" z="0" height="0"/>
          <cornerLocal u="-0.25" v="1.2" z="0" height="0"/>
          <cornerLocal u="-0.25" v="-3" z="0" height="0"/>
          <cornerLocal u="0.25" v="-3" z="0" height="0"/>
          <cornerLocal u="0.25" v="1.2" z="0" height="0"/>
          <cornerLocal u="0.8" v="1.2" z="0" height="0"/>
        </outline>
      </object>
    </objects>
  </road>
</OpenDRIVE>`

    const net = parseOpenDrive(parseXml(xodr).doc)
    const road = net.roads[0]
    const obj = road.objects[0]
    expect(obj.semantic).toBe('arrow')
    expect(obj.hdg).toBeCloseTo(objHdg, 10)
    expect(obj.outlines).toHaveLength(1)

    const geom = resolveRoadObjectGeometry(road, obj)!
    expect(geom).toBeDefined()
    expect(geom.refHdg).toBeCloseTo(roadHdg, 10)
    expect(geom.hdg).toBeCloseTo(roadHdg + objHdg, 10)
    expect(geom.localOutlines).toHaveLength(1)

    // 箭头顶点 (u=0, v=3) 经 worldHdg = roadHdg - π/2 旋转后，恰好沿道路 +s 前进 3 m
    const wp = geom.localOutlines![0].worldPoints
    const tipDx = wp[0] - geom.x
    const tipDy = wp[1] - geom.y
    expect(tipDx).toBeCloseTo(3 * Math.cos(roadHdg), 6)
    expect(tipDy).toBeCloseTo(3 * Math.sin(roadHdg), 6)

    // 验证 Konva 渲染矩阵（含画布 y 轴翻转）与 OpenDRIVE 世界坐标完全一致
    const view = { x: 400, y: 300, scale: 8 }
    const worldGroup = new Konva.Group({
      x: view.x,
      y: view.y,
      scaleX: view.scale,
      scaleY: -view.scale,
    })
    const objGroup = new Konva.Group({
      x: geom.x,
      y: geom.y,
      rotation: (geom.hdg * 180) / Math.PI,
    })
    worldGroup.add(objGroup)
    const absTransform = objGroup.getAbsoluteTransform()
    const localPts = geom.localOutlines![0].points
    for (let i = 0; i < localPts.length; i += 2) {
      const screen = absTransform.point({ x: localPts[i], y: localPts[i + 1] })
      expect(screen.x).toBeCloseTo(view.x + wp[i] * view.scale, 6)
      expect(screen.y).toBeCloseTo(view.y - wp[i + 1] * view.scale, 6)
    }
  })

  it('支持 OpenDRIVE 1.6+ 多 <outlines>/<outline>、内孔（outer="false"）、非闭合折线与标线颜色', () => {
    const hdg = Math.PI / 4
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
      <object id="201" name="CompoundArrow" type="roadMark" subtype="straight-left-right" s="40" t="-1.75" zOffset="0" hdg="${hdg}">
        <outlines>
          <outline id="0" fillType="paint" outer="true" closed="true">
            <cornerLocal u="-2" v="-1"/>
            <cornerLocal u="2" v="-1"/>
            <cornerLocal u="2" v="1"/>
            <cornerLocal u="-2" v="1"/>
          </outline>
          <outline id="1" fillType="paint" outer="false" closed="true">
            <cornerLocal u="-0.5" v="-0.5"/>
            <cornerLocal u="0.5" v="-0.5"/>
            <cornerLocal u="0.5" v="0.5"/>
            <cornerLocal u="-0.5" v="0.5"/>
          </outline>
          <outline id="2" closed="false">
            <cornerLocal u="2" v="0"/>
            <cornerLocal u="3" v="0"/>
          </outline>
        </outlines>
        <markings>
          <marking color="yellow" width="0.15"/>
        </markings>
      </object>
    </objects>
  </road>
</OpenDRIVE>`

    const net = parseOpenDrive(parseXml(xodr).doc)
    const obj = net.roads[0].objects[0]
    expect(obj.semantic).toBe('arrow')
    expect(obj.arrowType).toBe('straight-left-right')
    expect(obj.markingColor).toBe('yellow')
    expect(obj.outlines).toHaveLength(3)
    expect(obj.outlines![0]).toMatchObject({ id: '0', outer: true, closed: true })
    expect(obj.outlines![1]).toMatchObject({ id: '1', outer: false, closed: true })
    expect(obj.outlines![2]).toMatchObject({ id: '2', outer: true, closed: false })

    const geom = resolveRoadObjectGeometry(net.roads[0], obj)!
    expect(geom.localOutlines).toHaveLength(3)
    // 包围盒覆盖全部三个轮廓：u ∈ [-2, 3] → length = 5, centerU = 0.5; v ∈ [-1, 1] → width = 2
    expect(geom.length).toBeCloseTo(5, 6)
    expect(geom.width).toBeCloseTo(2, 6)
    expect(geom.centerU).toBeCloseTo(0.5, 6)
    expect(geom.centerV).toBeCloseTo(0, 6)

    // 校验第 3 条轮廓末端 (u=3, v=0) 经 hdg=45° 后的世界坐标
    const endWorld = localCornerToWorld(geom.x, geom.y, geom.hdg, 3, 0)
    expect(geom.localOutlines![2].worldPoints[2]).toBeCloseTo(endWorld.x, 6)
    expect(geom.localOutlines![2].worldPoints[3]).toBeCloseTo(endWorld.y, 6)
  })

  it('cornerRoad 顶点按道路坐标直接求值，不受 object/@hdg 旋转影响，且拖动时同步平移', () => {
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
      <object id="301" name="RoadCornerArrow" type="roadMark" s="30" t="-2" hdg="1.234">
        <outline>
          <cornerRoad s="28" t="-2.5"/>
          <cornerRoad s="32" t="-2"/>
          <cornerRoad s="28" t="-1.5"/>
        </outline>
      </object>
    </objects>
  </road>
</OpenDRIVE>`

    const doc = parseXml(xodr).doc
    const net = parseOpenDrive(doc)
    const geom = resolveRoadObjectGeometry(net.roads[0], net.roads[0].objects[0])!
    const outline = geom.localOutlines![0]

    // 世界坐标等于 cornerRoad 的 (s, t)，不受 hdg=1.234 影响
    expect(outline.worldPoints).toEqual([28, -2.5, 32, -2, 28, -1.5])
    // 经局部坐标反投影再正向旋转，精确还原回世界坐标
    for (let i = 0; i < outline.points.length; i += 2) {
      const rebuilt = localCornerToWorld(
        geom.x,
        geom.y,
        geom.hdg,
        outline.points[i],
        outline.points[i + 1],
      )
      expect(rebuilt.x).toBeCloseTo(outline.worldPoints[i], 6)
      expect(rebuilt.y).toBeCloseTo(outline.worldPoints[i + 1], 6)
    }

    // 拖动平移物体 +10 m 后，cornerRoad 同步平移
    const movedDoc = moveRoadObject(doc, '1', '301', '1', 40, -1.5)
    const movedNet = parseOpenDrive(movedDoc)
    const movedGeom = resolveRoadObjectGeometry(movedNet.roads[0], movedNet.roads[0].objects[0])!
    expect(movedGeom.localOutlines![0].worldPoints).toEqual([38, -2, 42, -1.5, 38, -1])
  })

  it('旋转轮廓箭头保留 <outlines>，切换模板箭头类型则清理旧轮廓并补全尺寸', () => {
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
      <object id="401" name="Arrow_Custom" type="roadMark" s="30" t="-1.75" hdg="0" length="0" width="0">
        <outlines>
          <outline>
            <cornerLocal u="-3" v="-0.5"/>
            <cornerLocal u="3" v="0"/>
            <cornerLocal u="-3" v="0.5"/>
          </outline>
        </outlines>
      </object>
    </objects>
  </road>
</OpenDRIVE>`

    const doc = parseXml(xodr).doc
    const rotated = updateRoadObject(doc, '1', '401', { hdg: Math.PI / 2 })
    const rotatedObj = parseOpenDrive(rotated).roads[0].objects[0]
    expect(rotatedObj.hdg).toBeCloseTo(Math.PI / 2, 6)
    expect(rotatedObj.outlines).toHaveLength(1)

    const switched = updateRoadObject(rotated, '1', '401', { arrowType: 'left' })
    const switchedObj = parseOpenDrive(switched).roads[0].objects[0]
    expect(switchedObj.arrowType).toBe('left')
    expect(switchedObj.outlines).toBeUndefined()
    expect(switchedObj.length).toBe(6)
    expect(switchedObj.width).toBe(1.8)
  })

  it('subtype="other" 的 roadMark 归类为通用路面标线并解析 material/@roadMarkColor', () => {
    const xodr = `<?xml version="1.0" encoding="UTF-8"?>
<OpenDRIVE>
  <header revMajor="1" revMinor="6"/>
  <road id="504" length="50" junction="-1">
    <planView><geometry s="0" x="0" y="0" hdg="0" length="50"><line/></geometry></planView>
    <lanes>
      <laneSection s="0">
        <center><lane id="0" type="none"/></center>
        <right><lane id="-1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane></right>
      </laneSection>
    </lanes>
    <objects>
      <object id="2004" name="wsm_rm_4" type="roadMark" s="6.941880" t="-0.723940" zOffset="0.010000" orientation="none" length="2.798642" width="1.467383" height="0.000000" hdg="0.000000" pitch="0.000000" roll="0.000000" dynamic="no" validLength="0.000000" subtype="other">
        <outlines>
          <outline id="0" closed="true">
            <cornerLocal u="1.487546" v="0.723940" z="0.000000" height="0.000000" id="0"/>
            <cornerLocal u="1.495585" v="-0.743676" z="0.000000" height="0.000000" id="1"/>
            <cornerLocal u="-1.266152" v="-0.704205" z="0.000000" height="0.000000" id="2"/>
            <cornerLocal u="-1.283966" v="0.723940" z="0.000000" height="0.000000" id="3"/>
          </outline>
        </outlines>
        <material roadMarkColor="white"/>
      </object>
      <object id="2005" name="wsm_rm_5" type="roadMark" s="15" t="-1.75" hdg="0" length="4" width="1.5" subtype="other">
        <material roadMarkColor="yellow"/>
      </object>
    </objects>
  </road>
</OpenDRIVE>`

    const net = parseOpenDrive(parseXml(xodr).doc)
    const [rm4, rm5] = net.roads[0].objects
    expect(rm4).toMatchObject({
      id: '2004',
      semantic: 'roadMark',
      subtype: 'other',
      markingColor: 'white',
    })
    expect(rm4.arrowType).toBeUndefined()
    expect(rm4.outlines).toHaveLength(1)

    expect(rm5).toMatchObject({
      id: '2005',
      semantic: 'roadMark',
      markingColor: 'yellow',
    })
    expect(rm5.arrowType).toBeUndefined()
  })

  it('扩展识别三向箭头与调头别名', () => {
    expect(parseTurnArrowType('straight-left-right')).toBe('straight-left-right')
    expect(parseTurnArrowType('straight_left_right')).toBe('straight-left-right')
    expect(parseTurnArrowType('直行左转右转')).toBe('straight-left-right')
    expect(parseTurnArrowType('调头')).toBe('u-turn')
    expect(parseTurnArrowType('turnaround')).toBe('u-turn')
  })
})
