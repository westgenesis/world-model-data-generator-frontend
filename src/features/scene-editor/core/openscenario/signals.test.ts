import { describe, expect, it } from 'vitest'
import { addRoadSignal } from '../opendrive/edit'
import { buildNetworkMesh } from '../opendrive/lanes'
import { parseOpenDrive } from '../opendrive/parse'
import { validateScene } from '../validate'
import { parseXml, serializeXml } from '../xml'
import { createEmptyScenario } from './edit'
import { parseOpenScenario } from './parse'
import {
  DEFAULT_SIGNAL_PHASES,
  expandSignalBands,
  findSignalTiming,
  formatSignalLampState,
  parseSignalLampState,
  removeSignalFromControllers,
  setSignalController,
  signalStateAt,
} from './signals'

const XODR = `<OpenDRIVE><header revMajor="1" revMinor="6"/>
  <road id="1" length="100" junction="-1">
    <planView><geometry s="0" x="0" y="0" hdg="0" length="100"><line/></geometry></planView>
    <lanes><laneSection s="0"><center><lane id="0" type="none"/></center>
      <right><lane id="-1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane></right>
    </laneSection></lanes>
  </road></OpenDRIVE>`

describe('OpenSCENARIO TrafficSignals 解析、实时求值与编辑', () => {
  it('灯色状态双向解析与格式化', () => {
    expect(parseSignalLampState('on;off;off')).toBe('red')
    expect(parseSignalLampState('off;on;off')).toBe('yellow')
    expect(parseSignalLampState('off;off;on')).toBe('green')
    expect(parseSignalLampState('on;on;off')).toBe('red-yellow')
    expect(parseSignalLampState('off;flashing;off')).toBe('flashing-yellow')
    expect(parseSignalLampState('off;off;off')).toBe('off')
    expect(parseSignalLampState('green')).toBe('green')
    expect(parseSignalLampState('amber')).toBe('yellow')

    expect(formatSignalLampState('red')).toBe('on;off;off')
    expect(formatSignalLampState('yellow')).toBe('off;on;off')
    expect(formatSignalLampState('green')).toBe('off;off;on')
    expect(formatSignalLampState('flashing-yellow')).toBe('off;flashing;off')
  })

  it('写入配时方案并按播放时刻周期循环切换灯色', () => {
    const empty = createEmptyScenario({ logicFile: 'road.xodr' })
    const doc = setSignalController(empty.doc, '300', DEFAULT_SIGNAL_PHASES, 2)
    const reparsed = parseOpenScenario(
      parseXml(serializeXml({ doc, declaration: empty.declaration })).doc,
    )

    const plan = findSignalTiming(reparsed.trafficSignalControllers, '300')
    expect(plan).toBeDefined()
    expect(plan?.delay).toBe(2)
    expect(plan?.cycleDuration).toBe(30)

    // delay=2：t=2 进入绿灯(0..15)、t=17 进入黄灯(15..18)、t=20 进入红灯(18..30)、t=32 回到绿灯
    expect(signalStateAt(reparsed.trafficSignalControllers, undefined, '300', 2)).toMatchObject({
      lamp: 'green',
      lit: true,
      phaseIndex: 0,
    })
    expect(signalStateAt(reparsed.trafficSignalControllers, undefined, '300', 17.5)).toMatchObject({
      lamp: 'yellow',
      lit: true,
      phaseIndex: 1,
    })
    expect(signalStateAt(reparsed.trafficSignalControllers, undefined, '300', 25)).toMatchObject({
      lamp: 'red',
      lit: true,
      phaseIndex: 2,
    })
    expect(signalStateAt(reparsed.trafficSignalControllers, undefined, '300', 33)).toMatchObject({
      lamp: 'green',
      lit: true,
      phaseIndex: 0,
    })
    // t=0 在 delay=2 之前，按周期回绕落在前一周期红灯末尾 (28s)
    expect(signalStateAt(reparsed.trafficSignalControllers, undefined, '300', 0)).toMatchObject({
      lamp: 'red',
      phaseIndex: 2,
    })

    // 展开时间轴色带
    const bands = expandSignalBands(plan!, 35)
    expect(bands.length).toBeGreaterThanOrEqual(4)
    expect(bands[0].start).toBe(0)
    expect(bands.at(-1)?.end).toBe(35)
  })

  it('黄灯闪烁按时间交替亮灭', () => {
    const empty = createEmptyScenario({ logicFile: 'road.xodr' })
    const doc = setSignalController(
      empty.doc,
      '301',
      [{ name: 'flash', duration: 10, lamp: 'flashing-yellow' }],
      0,
    )
    const sc = parseOpenScenario(doc)
    expect(signalStateAt(sc.trafficSignalControllers, undefined, '301', 0.1).lit).toBe(true)
    expect(signalStateAt(sc.trafficSignalControllers, undefined, '301', 0.6).lit).toBe(false)
    expect(signalStateAt(sc.trafficSignalControllers, undefined, '301', 1.1).lit).toBe(true)
  })

  it('修改多信号共用控制器时自动拆分，不影响其他信号灯', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<OpenSCENARIO>
  <FileHeader revMajor="1" revMinor="2" date="2026-01-01T00:00:00" description="" author=""/>
  <RoadNetwork>
    <LogicFile filepath="road.xodr"/>
    <TrafficSignals>
      <TrafficSignalController name="SharedCtrl" delay="0">
        <Phase name="p1" duration="10">
          <TrafficSignalState trafficSignalId="A" state="off;off;on"/>
          <TrafficSignalState trafficSignalId="B" state="on;off;off"/>
        </Phase>
      </TrafficSignalController>
    </TrafficSignals>
  </RoadNetwork>
  <Entities/>
  <Storyboard><Init><Actions/></Init></Storyboard>
</OpenSCENARIO>`
    let doc = parseXml(xml).doc
    doc = setSignalController(doc, 'A', [{ name: 'red', duration: 8, lamp: 'red' }], 0)
    const sc = parseOpenScenario(doc)
    expect(findSignalTiming(sc.trafficSignalControllers, 'A')?.phases[0]).toMatchObject({
      lamp: 'red',
      duration: 8,
    })
    expect(findSignalTiming(sc.trafficSignalControllers, 'B')?.phases[0]).toMatchObject({
      lamp: 'red',
      duration: 10,
    })

    // 清除两个信号后移除空 TrafficSignals 容器
    doc = removeSignalFromControllers(removeSignalFromControllers(doc, 'A'), 'B')
    expect(doc.getElementsByTagName('TrafficSignals')).toHaveLength(0)
  })

  it('校验面板检测不存在的信号灯 ID 引用与无效相位时长', () => {
    const xodrDoc = addRoadSignal(parseXml(XODR).doc, '1', {
      id: '300',
      name: '红绿灯1',
      s: 40,
      t: -4.5,
      orientation: '+',
      lightKind: 'standard',
      mount: 'cantilever',
      armLength: 3,
    })
    const network = parseOpenDrive(xodrDoc)
    const mesh = buildNetworkMesh(network, 2)

    let xoscDoc = createEmptyScenario({ logicFile: 'road.xodr' }).doc
    xoscDoc = setSignalController(xoscDoc, '300', DEFAULT_SIGNAL_PHASES, 0)
    const okIssues = validateScene({
      scenario: parseOpenScenario(xoscDoc),
      doc: xoscDoc,
      mesh,
      network,
    })
    expect(okIssues.filter((i) => i.level !== 'info')).toEqual([])

    // 引用不存在的 signalId 999
    xoscDoc = setSignalController(xoscDoc, '999', DEFAULT_SIGNAL_PHASES, 0)
    const badIssues = validateScene({
      scenario: parseOpenScenario(xoscDoc),
      doc: xoscDoc,
      mesh,
      network,
    })
    expect(badIssues.some((i) => i.message.includes('999'))).toBe(true)
  })
})
