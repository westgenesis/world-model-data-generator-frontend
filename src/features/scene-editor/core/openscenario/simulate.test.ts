/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUILTIN_TEMPLATES } from '../../constants/templates'
import { buildNetworkMesh } from '../opendrive/lanes'
import { parseOpenDrive } from '../opendrive/parse'
import { validateCollisions } from '../validate-collision'
import { parseXml } from '../xml'
import { buildMotions, poseAt } from './motion'
import { parseOpenScenario } from './parse'
import { resolveInitPoses } from './resolve'
import { signalStateAt } from './signals'

const SAMPLE_DIR = resolve(process.cwd(), 'src/features/scene-editor/assets')
const xodrText = readFileSync(resolve(SAMPLE_DIR, 'complex_intersection.xodr'), 'utf8')
const xoscText = readFileSync(resolve(SAMPLE_DIR, 'complex_intersection.xosc'), 'utf8')

describe('sample/complex_intersection 完整行为仿真验证', () => {
  const network = parseOpenDrive(parseXml(xodrText).doc)
  const mesh = buildNetworkMesh(network, 1)
  const scenario = parseOpenScenario(parseXml(xoscText).doc)
  const initPoses = resolveInitPoses(scenario, network)
  const motions = buildMotions(scenario, network, initPoses)

  it('正确解析路网斑马线、红绿灯、停止线、双黄线与场景环境/时长', () => {
    // 4 条主路 + 4 条连接道
    expect(network.roads).toHaveLength(8)
    // 东侧斑马线 3001
    const road2 = network.roads.find((r) => r.id === '2')!
    expect(road2.objects).toHaveLength(1)
    expect(road2.objects[0]).toMatchObject({ id: '3001', semantic: 'crosswalk', width: 14 })
    // 4 组红绿灯 + 1 组西进口停止线
    const lights = network.roads.flatMap((r) => r.signals.filter((s) => s.isTrafficLight))
    const stopLines = network.roads.flatMap((r) => r.signals.filter((s) => s.isStopLine))
    expect(lights.map((l) => l.id).sort()).toEqual(['1001', '1002', '1003', '1004'])
    expect(stopLines.map((s) => s.id)).toEqual(['2001'])
    // mesh 包含双黄线与停止线（宽度 0.4 m）
    expect(mesh.marks.some((m) => m.width === 0.4)).toBe(true)
    expect(mesh.marks.filter((m) => m.color === 'yellow').length).toBeGreaterThanOrEqual(8)

    // 场景时长 25s 与环境信息
    expect(scenario.stopTime).toBe(25)
    expect(scenario.environment).toMatchObject({
      name: 'DuskRain',
      cloudState: 'overcast',
      precipitationType: 'rain',
      frictionScaleFactor: 0.75,
    })

    // 东西 / 南北红绿灯互斥配时
    expect(signalStateAt(scenario.trafficSignalControllers, undefined, '1001', 2).lamp).toBe('red')
    expect(signalStateAt(scenario.trafficSignalControllers, undefined, '1003', 2).lamp).toBe(
      'green',
    )
    expect(signalStateAt(scenario.trafficSignalControllers, undefined, '1001', 10).lamp).toBe(
      'green',
    )
    expect(signalStateAt(scenario.trafficSignalControllers, undefined, '1003', 10).lamp).toBe('red')
  })

  it('6 个实体全部成功生成行为仿真轨迹', () => {
    for (const name of [
      'Ego',
      'NPC_Lead',
      'NPC_CutIn',
      'NPC_Cross_NS',
      'NPC_Oncoming_Left',
      'Pedestrian_East',
    ]) {
      const m = motions.get(name)
      expect(m?.simulated, `${name} 应为行为仿真轨迹`).toBe(true)
      expect(m?.keyframes.length).toBeGreaterThan(20)
    }
  })

  it('Ego 与 NPC_Cross_NS 沿主路直行穿过交叉口到达出口道', () => {
    const egoKeys = motions.get('Ego')!.keyframes
    const egoStart = poseAt(egoKeys, 0)!
    const egoMid = poseAt(egoKeys, 10)!
    const egoEnd = poseAt(egoKeys, 25)!
    expect(egoStart.x).toBeCloseTo(-110, 1)
    expect(egoStart.y).toBeCloseTo(-1.75, 1)
    // 10s * 13.89 = 138.9m → x ≈ +28.9（已穿过交叉口进入东侧道路 2）
    expect(egoMid.x).toBeGreaterThan(20)
    expect(egoMid.y).toBeCloseTo(-1.75, 1)
    expect(egoEnd.x).toBeCloseTo(120, 0)

    // 南北卡车从 y=-60 沿南主路 → 102 直行道 → 北主路驶向 y=+120
    const truckKeys = motions.get('NPC_Cross_NS')!.keyframes
    expect(poseAt(truckKeys, 0)!.y).toBeCloseTo(-60, 1)
    expect(poseAt(truckKeys, 0)!.x).toBeCloseTo(1.75, 1)
    expect(poseAt(truckKeys, 6)!.y).toBeGreaterThan(10)
    expect(poseAt(truckKeys, 20)!.y).toBeCloseTo(120, 0)
  })

  it('NPC_Lead 红灯前刹停，绿灯亮起 0.5s 后重新起步通过路口', () => {
    const lead = motions.get('NPC_Lead')!
    const stopEv = lead.simEvents?.find((e) => e.name === 'Event_StopForRed')
    const goEv = lead.simEvents?.find((e) => e.name === 'Event_GoOnGreen')
    expect(stopEv).toBeDefined()
    expect(stopEv!.t).toBeGreaterThan(2.2)
    expect(stopEv!.t).toBeLessThan(3.5)
    expect(goEv).toBeDefined()
    expect(goEv!.t).toBeCloseTo(8.5, 1)

    // 停稳阶段（t=6.5 → t=8.0）位移应几乎为 0，且停在西侧停止线（x = -24）附近
    const p65 = poseAt(lead.keyframes, 6.5)!
    const p80 = poseAt(lead.keyframes, 8.0)!
    expect(Math.hypot(p80.x - p65.x, p80.y - p65.y)).toBeLessThan(0.1)
    expect(p80.x).toBeGreaterThan(-32)
    expect(p80.x).toBeLessThan(-20)

    // 绿灯起步后（t=16s）已驶过交叉口进入东侧道路
    expect(poseAt(lead.keyframes, 16)!.x).toBeGreaterThan(30)
  })

  it('NPC_CutIn 在 t=2s 后平滑从 -2 车道切入 -1 车道', () => {
    const cutIn = motions.get('NPC_CutIn')!
    const lcEv = cutIn.simEvents?.find((e) => e.name === 'Event_LaneChange')
    expect(lcEv).toBeDefined()
    expect(lcEv!.t).toBeCloseTo(2.05, 1)

    // t=1s 仍在 -2 车道 (y ≈ -5.25)，t=3.1s 处于过渡中间，t=5s 已稳定在 -1 车道 (y ≈ -1.75)
    expect(poseAt(cutIn.keyframes, 1)!.y).toBeCloseTo(-5.25, 1)
    const midY = poseAt(cutIn.keyframes, 3.1)!.y
    expect(midY).toBeGreaterThan(-4.5)
    expect(midY).toBeLessThan(-2.5)
    expect(poseAt(cutIn.keyframes, 5)!.y).toBeCloseTo(-1.75, 1)
  })

  it('NPC_Oncoming_Left 绿灯后延迟 0.8s 起步，沿 104 左转圆弧驶入南侧主路', () => {
    const left = motions.get('NPC_Oncoming_Left')!
    const ev = left.simEvents?.find((e) => e.name === 'Event_StartLeftTurn')
    expect(ev).toBeDefined()
    expect(ev!.t).toBeCloseTo(8.8, 1)

    // t=8s 静止在东侧主路 1 车道 (x=55, y=+1.75)
    const p8 = poseAt(left.keyframes, 8)!
    expect(p8.x).toBeCloseTo(55, 1)
    expect(p8.y).toBeCloseTo(1.75, 1)

    // t=22s 已完成左转驶入南侧主路（x ≈ -1.75, y < -30，朝南 hdg ≈ -π/2）
    const p22 = poseAt(left.keyframes, 22)!
    expect(p22.x).toBeCloseTo(-1.75, 1)
    expect(p22.y).toBeLessThan(-30)
    expect(Math.sin(p22.hdg)).toBeLessThan(-0.9)
  })

  it('Pedestrian_East 在 t=11s 后沿东侧斑马线向北横穿马路', () => {
    const ped = motions.get('Pedestrian_East')!
    const ev = ped.simEvents?.find((e) => e.name === 'Event_PedWalk')
    expect(ev).toBeDefined()
    expect(ev!.t).toBeCloseTo(11.05, 1)

    // t=10s 仍在南端人行道 (23, -8)
    expect(poseAt(ped.keyframes, 10)!.y).toBeCloseTo(-8, 1)
    // t=21s 已走过 10s * 1.6 = 16m 到达北侧 (23, +8)
    const p21 = poseAt(ped.keyframes, 21)!
    expect(p21.x).toBeCloseTo(23, 1)
    expect(p21.y).toBeCloseTo(8, 0.3)
  })

  it('紧凑十字路口生成路口沥青底面凸包，且 OBB 碰撞检测准确识别 Ego 与前车重叠', () => {
    expect(mesh.junctionAprons?.length).toBe(1)
    const collisions = validateCollisions(scenario, initPoses, motions)
    expect(
      collisions.some((i) => i.message.includes('Ego') && i.message.includes('NPC_Lead')),
    ).toBe(true)
    expect(collisions[0].time).toBeGreaterThan(0)
  })
})

describe('内置模板、平滑航向插值与 RelativeDistanceCondition', () => {
  it('所有内置路网/示例模板均可正常解析与采样', () => {
    expect(BUILTIN_TEMPLATES.length).toBeGreaterThanOrEqual(3)
    for (const tpl of BUILTIN_TEMPLATES) {
      const net = parseOpenDrive(parseXml(tpl.xodr).doc)
      expect(net.roads.length).toBeGreaterThan(0)
      const m = buildNetworkMesh(net, 2)
      expect(m.lanes.length).toBeGreaterThan(0)
      if (tpl.xosc) {
        const sc = parseOpenScenario(parseXml(tpl.xosc).doc)
        expect(sc.entities.length).toBeGreaterThan(0)
      }
    }
  })

  it('poseAt(smoothHeading=true) 跨 ±π 边界沿最短角路径平滑插值', () => {
    const keys = [
      { t: 0, x: 0, y: 0, h: Math.PI - 0.1 },
      { t: 1, x: 10, y: 0, h: -Math.PI + 0.1 },
    ]
    const mid = poseAt(keys, 0.5, true)!
    expect(Math.abs(Math.abs(mid.hdg) - Math.PI)).toBeLessThan(1e-6)
  })

  it('RelativeDistanceCondition 触发跟随刹车', () => {
    const xodr = `<OpenDRIVE><header revMajor="1" revMinor="6"/>
      <road id="1" length="150" junction="-1">
        <planView><geometry s="0" x="0" y="0" hdg="0" length="150"><line/></geometry></planView>
        <lanes><laneSection s="0"><center><lane id="0" type="none"/></center>
          <right><lane id="-1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane></right>
        </laneSection></lanes>
      </road></OpenDRIVE>`
    const xosc = `<OpenSCENARIO>
      <FileHeader revMajor="1" revMinor="2" date="2026-01-01T00:00:00" description="" author=""/>
      <RoadNetwork><LogicFile filepath="r.xodr"/></RoadNetwork>
      <Entities>
        <ScenarioObject name="Rear"><Vehicle name="car" vehicleCategory="car">
          <BoundingBox><Center x="1.4" y="0" z="0.75"/><Dimensions width="1.8" length="4.5" height="1.5"/></BoundingBox>
        </Vehicle></ScenarioObject>
        <ScenarioObject name="Front"><Vehicle name="car" vehicleCategory="car">
          <BoundingBox><Center x="1.4" y="0" z="0.75"/><Dimensions width="1.8" length="4.5" height="1.5"/></BoundingBox>
        </Vehicle></ScenarioObject>
      </Entities>
      <Storyboard>
        <Init><Actions>
          <Private entityRef="Rear">
            <PrivateAction><TeleportAction><Position><LanePosition roadId="1" laneId="-1" s="10" offset="0"/></Position></TeleportAction></PrivateAction>
            <PrivateAction><LongitudinalAction><SpeedAction><SpeedActionDynamics dynamicsShape="step" value="0" dynamicsDimension="time"/><SpeedActionTarget><AbsoluteTargetSpeed value="15"/></SpeedActionTarget></SpeedAction></LongitudinalAction></PrivateAction>
          </Private>
          <Private entityRef="Front">
            <PrivateAction><TeleportAction><Position><LanePosition roadId="1" laneId="-1" s="50" offset="0"/></Position></TeleportAction></PrivateAction>
            <PrivateAction><LongitudinalAction><SpeedAction><SpeedActionDynamics dynamicsShape="step" value="0" dynamicsDimension="time"/><SpeedActionTarget><AbsoluteTargetSpeed value="0"/></SpeedActionTarget></SpeedAction></LongitudinalAction></PrivateAction>
          </Private>
        </Actions></Init>
        <Story name="S"><Act name="A">
          <ManeuverGroup maximumExecutionCount="1" name="MG">
            <Actors selectTriggeringEntities="false"><EntityRef entityRef="Rear"/></Actors>
            <Maneuver name="M"><Event name="BrakeOnClose" priority="override">
              <Action name="Stop"><PrivateAction><LongitudinalAction><SpeedAction>
                <SpeedActionDynamics dynamicsShape="linear" value="8" dynamicsDimension="rate"/>
                <SpeedActionTarget><AbsoluteTargetSpeed value="0"/></SpeedActionTarget>
              </SpeedAction></LongitudinalAction></PrivateAction></Action>
              <StartTrigger><ConditionGroup><Condition name="Close" delay="0" conditionEdge="rising">
                <ByEntityCondition>
                  <TriggeringEntities triggeringEntitiesRule="any"><EntityRef entityRef="Rear"/></TriggeringEntities>
                  <EntityCondition><RelativeDistanceCondition entityRef="Front" relativeDistanceType="longitudinal" value="25" rule="lessThan" freespace="false"/></EntityCondition>
                </ByEntityCondition>
              </Condition></ConditionGroup></StartTrigger>
            </Event></Maneuver>
          </ManeuverGroup>
        </Act></Story>
        <StopTrigger><ConditionGroup><Condition name="Stop" delay="0" conditionEdge="rising"><ByValueCondition><SimulationTimeCondition value="8" rule="greaterThan"/></ByValueCondition></Condition></ConditionGroup></StopTrigger>
      </Storyboard>
    </OpenSCENARIO>`
    const net = parseOpenDrive(parseXml(xodr).doc)
    const sc = parseOpenScenario(parseXml(xosc).doc)
    const poses = resolveInitPoses(sc, net)
    const ms = buildMotions(sc, net, poses)
    const rear = ms.get('Rear')!
    expect(rear.simEvents?.some((e) => e.name === 'BrakeOnClose')).toBe(true)
    // 距离小于 25m 时开始急刹，最终停在前车（x=50）后方，不发生碰撞
    expect(poseAt(rear.keyframes, 8, true)!.x).toBeLessThan(45)
    expect(validateCollisions(sc, poses, ms)).toEqual([])
  })
})
