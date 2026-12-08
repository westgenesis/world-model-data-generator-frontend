/**
 * 内置路网与场景模板：支持零外部文件一键新建直道/十字路口，或加载自带的复杂信号灯路口示例。
 */
import sampleXodrRaw from '../../../../docs/sample/complex_intersection.xodr?raw'
import sampleXoscRaw from '../../../../docs/sample/complex_intersection.xosc?raw'

/** 内置模板定义 */
export interface BuiltinTemplate {
  id: string
  label: string
  description: string
  xodrName: string
  xodr: string
  xoscName?: string
  xosc?: string
}

/** 双向四车道 200 m 标准城市直道（含双黄实线、人行道、示例斑马线） */
const STRAIGHT_4LANE_XODR = `<?xml version="1.0" encoding="UTF-8"?>
<OpenDRIVE>
  <header revMajor="1" revMinor="6" name="Straight4Lane" version="1.00" north="30" south="-30" east="200" west="0"/>
  <road name="MainRoad" length="200.0" id="1" junction="-1" rule="RHT">
    <planView>
      <geometry s="0.0" x="0.0" y="0.0" hdg="0.0" length="200.0"><line/></geometry>
    </planView>
    <lanes>
      <laneSection s="0.0">
        <left>
          <lane id="3" type="sidewalk" level="false"><width sOffset="0.0" a="2.0" b="0.0" c="0.0" d="0.0"/></lane>
          <lane id="2" type="driving" level="false">
            <width sOffset="0.0" a="3.5" b="0.0" c="0.0" d="0.0"/>
            <roadMark sOffset="0.0" type="solid" color="standard" width="0.15"/>
          </lane>
          <lane id="1" type="driving" level="false">
            <width sOffset="0.0" a="3.5" b="0.0" c="0.0" d="0.0"/>
            <roadMark sOffset="0.0" type="broken" color="standard" width="0.15"/>
          </lane>
        </left>
        <center>
          <lane id="0" type="none" level="false">
            <roadMark sOffset="0.0" type="solid solid" color="yellow" width="0.15"/>
          </lane>
        </center>
        <right>
          <lane id="-1" type="driving" level="false">
            <width sOffset="0.0" a="3.5" b="0.0" c="0.0" d="0.0"/>
            <roadMark sOffset="0.0" type="broken" color="standard" width="0.15"/>
          </lane>
          <lane id="-2" type="driving" level="false">
            <width sOffset="0.0" a="3.5" b="0.0" c="0.0" d="0.0"/>
            <roadMark sOffset="0.0" type="solid" color="standard" width="0.15"/>
          </lane>
          <lane id="-3" type="sidewalk" level="false"><width sOffset="0.0" a="2.0" b="0.0" c="0.0" d="0.0"/></lane>
        </right>
      </laneSection>
    </lanes>
    <objects>
      <object id="100" name="斑马线1" type="crosswalk" s="100" t="0" zOffset="0" orientation="none" length="3.5" width="14" height="0.01" hdg="0" pitch="0" roll="0">
        <userData code="wmdg:crosswalk" stripeWidth="0.45" stripeGap="0.45"/>
      </object>
    </objects>
  </road>
</OpenDRIVE>`

/** 内置模板列表 */
export const BUILTIN_TEMPLATES: BuiltinTemplate[] = [
  {
    id: 'sample-intersection',
    label: '示例：复杂信号灯十字路口',
    description: '含 4 组互斥红绿灯、斑马线、红灯刹停/起步、Cut-In、无保护左转与行人横穿',
    xodrName: 'complex_intersection.xodr',
    xodr: sampleXodrRaw,
    xoscName: 'complex_intersection.xosc',
    xosc: sampleXoscRaw,
  },
  {
    id: 'straight-4lane',
    label: '双向四车道直道（200 m）',
    description: '标准城市双黄线四车道与人行道，适合快速布置目标物、箭头与斑马线',
    xodrName: 'straight_4lane.xodr',
    xodr: STRAIGHT_4LANE_XODR,
  },
  {
    id: 'empty-intersection',
    label: '空白信号灯十字路口',
    description: '复刻标准双向四车道信号灯十字路口路网，空白场景供自由编排',
    xodrName: 'intersection_4way.xodr',
    xodr: sampleXodrRaw,
  },
]
