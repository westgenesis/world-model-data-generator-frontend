import { describe, expect, it } from 'vitest'
import { updateRoadSignal } from '../../core/opendrive/edit'
import { parseOpenDrive } from '../../core/opendrive/parse'
import { parseXml } from '../../core/xml'
import type { ResolvedTrafficLight } from '../../hooks/use-scene-model'
import {
  clusterTrafficLights,
  hasClusterMember,
  pickClusterRepresentative,
  trafficLightClusterThreshold,
} from './traffic-light-clusters'

const makeLight = (
  roadId: string,
  id: string,
  x: number,
  y: number,
  zOffset: number,
): ResolvedTrafficLight => ({
  roadId,
  x,
  y,
  headX: x,
  headY: y,
  travelHdg: 0,
  signal: {
    id,
    name: `TL_${id}`,
    s: 2.5,
    t: 0,
    dynamic: true,
    orientation: '+',
    zOffset,
    country: 'OpenDRIVE',
    type: '1000002',
    subtype: '-1',
    height: 1,
    width: 0.4,
    hOffset: 0,
    validities: [],
    isTrafficLight: true,
    lightKind: 'standard',
    mount: 'pole',
    armLength: 0,
  },
})

describe('同杆/重叠红绿灯聚合与悬臂默认偏移校验', () => {
  it('将同杆近距离三灯聚合成一组并按 zOffset 从高到低排序，同时不误合并邻道信号灯', () => {
    const lights: ResolvedTrafficLight[] = [
      // 同杆三灯（水平间距 0.09 m ~ 0.44 m，不同安装高度）
      makeLight('9002', '3', 52.935, -12.47, 2.472),
      makeLight('9001', '2', 52.866, -12.407, 3.413),
      makeLight('9003', '4', 53.232, -12.155, 2.595),
      // 邻道双灯（水平间距约 3.40 m）
      makeLight('9000', '1', 64.472, 2.145, 6.476),
      makeLight('9006', '7', 64.238, 5.533, 6.485),
    ]

    // 高倍放大（px = 0.05 m/px，阈值约 1.38 m）
    const threshold = trafficLightClusterThreshold(0.05)
    expect(threshold).toBeGreaterThan(1.0)
    expect(threshold).toBeLessThan(2.0)

    const clusters = clusterTrafficLights(lights, threshold)
    expect(clusters).toHaveLength(3)

    const poleCluster = clusters.find((c) => c.items.length === 3)!
    expect(poleCluster).toBeDefined()
    expect(poleCluster.items.map((m) => m.signal.id)).toEqual(['2', '4', '3'])
    expect(pickClusterRepresentative(poleCluster).signal.id).toBe('2')

    // 选中组内最矮的 id=3 时，代表灯自动切换为 id=3
    const sel = { kind: 'signal' as const, roadId: '9002', id: '3' }
    expect(hasClusterMember(poleCluster, sel)).toBe(true)
    expect(pickClusterRepresentative(poleCluster, sel).signal.id).toBe('3')
  })

  it('导入无 wmdg:trafficLight 的高位信号灯不再附加 4.5 m 悬臂偏移，且改灯型时保持立柱原位', () => {
    const xodr = `<?xml version="1.0" encoding="UTF-8"?>
<OpenDRIVE>
  <header revMajor="1" revMinor="6"/>
  <road id="9000" length="5" junction="-1">
    <planView><geometry s="0" x="61.97" y="2.14" hdg="0" length="5"><line/></geometry></planView>
    <lanes>
      <laneSection s="0">
        <center><lane id="0" type="none"/></center>
        <right><lane id="-1" type="driving"><width sOffset="0" a="0.05" b="0" c="0" d="0"/></lane></right>
      </laneSection>
    </lanes>
    <signals>
      <signal id="1" name="HighSignal" s="2.5" t="0" dynamic="yes" orientation="+" zOffset="6.48" country="OpenDRIVE" type="1000001" subtype="-1" height="1.07" width="0.38" hOffset="0"/>
      <signal id="2" name="ExplicitCantilever" s="2.5" t="0" dynamic="yes" orientation="+" zOffset="5.2" country="OpenDRIVE" type="1000001" subtype="-1" height="1" width="0.35" hOffset="0">
        <userData code="wmdg:trafficLight" lightKind="standard" mount="cantilever" armLength="5"/>
      </signal>
    </signals>
  </road>
</OpenDRIVE>`

    const doc = parseXml(xodr).doc
    const [sig1, sig2] = parseOpenDrive(doc).roads[0].signals
    expect(sig1).toMatchObject({ mount: 'pole', armLength: 0, zOffset: 6.48 })
    expect(sig2).toMatchObject({ mount: 'cantilever', armLength: 5, zOffset: 5.2 })

    // 修改无 userData 信号的灯型，不得凭空变成 4.5 m 悬臂
    const editedDoc = updateRoadSignal(doc, '9000', '1', { lightKind: 'left' })
    const editedSig1 = parseOpenDrive(editedDoc).roads[0].signals[0]
    expect(editedSig1).toMatchObject({ lightKind: 'left', mount: 'pole', armLength: 0 })
  })
})
