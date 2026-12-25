import { describe, expect, it } from 'vitest'
import { parseOpenDrive } from '../opendrive/parse'
import { validateScene } from '../validate'
import { parseXml } from '../xml'
import { addEntity, createEmptyScenario, setEntityProps } from './edit'
import { buildMotions } from './motion'
import { parseOpenScenario } from './parse'
import { resolveInitPoses } from './resolve'
import { setSignalController, signalStateAt } from './signals'

const XODR = `<?xml version="1.0" encoding="UTF-8"?>
<OpenDRIVE>
  <header revMajor="1" revMinor="6"/>
  <road id="1" length="200" junction="-1">
    <planView><geometry s="0" x="0" y="0" hdg="0" length="200"><line/></geometry></planView>
    <lanes>
      <laneSection s="0">
        <center><lane id="0" type="none"/></center>
        <right><lane id="-1" type="driving"><width sOffset="0" a="3.5" b="0" c="0" d="0"/></lane></right>
      </laneSection>
    </lanes>
  </road>
</OpenDRIVE>`
const network = parseOpenDrive(parseXml(XODR).doc)

describe('ASAM OpenSCENARIO 规范合规性与增强仿真', () => {
  it('OpenSCENARIO 1.2 role 仅写入 Vehicle，绝不写入 Pedestrian；车辆改尺寸同步更新 Axles', () => {
    const v11 = parseXml(`<OpenSCENARIO><FileHeader revMajor="1" revMinor="1"/>
      <Entities/><Storyboard><Init><Actions/></Init><StopTrigger/></Storyboard></OpenSCENARIO>`).doc
    let doc = addEntity(
      v11,
      {
        name: 'Ped1',
        kind: 'pedestrian',
        category: 'pedestrian',
        length: 0.5,
        width: 0.5,
        height: 1.7,
        role: 'police',
      },
      { kind: 'world', x: 0, y: 0, h: 0 },
    )
    expect(doc.getElementsByTagName('Pedestrian')[0].hasAttribute('role')).toBe(false)
    expect(doc.getElementsByTagName('FileHeader')[0].getAttribute('revMinor')).toBe('1')

    doc = addEntity(
      doc,
      { name: 'Bus1', kind: 'vehicle', category: 'car', length: 4.6, width: 1.8, height: 1.5 },
      { kind: 'world', x: 10, y: -1.75, h: 0 },
    )
    doc = setEntityProps(doc, 'Bus1', { length: 12, width: 2.5, height: 3.2 })
    const front = doc.getElementsByTagName('FrontAxle')[0]
    const rear = doc.getElementsByTagName('RearAxle')[0]
    expect(Number(front.getAttribute('positionX'))).toBeCloseTo(7.2)
    expect(Number(front.getAttribute('trackWidth'))).toBeCloseTo(2.3)
    expect(Number(rear.getAttribute('trackWidth'))).toBeCloseTo(2.3)
  })

  it('TrafficSignals 按 OpenSCENARIO 1.2 XSD 顺序插入到 UsedArea 之前，且支持 reference 级联延迟', () => {
    const xosc = parseXml(`<OpenSCENARIO>
      <FileHeader revMajor="1" revMinor="2"/>
      <RoadNetwork>
        <LogicFile filepath="road.xodr"/>
        <UsedArea><Position><WorldPosition x="0" y="0"/></Position></UsedArea>
      </RoadNetwork>
      <Entities/>
      <Storyboard><Init><Actions/></Init><StopTrigger/></Storyboard>
    </OpenSCENARIO>`).doc
    const next = setSignalController(xosc, '101', [{ name: 'g', duration: 10, lamp: 'green' }], 0)
    const rn = next.getElementsByTagName('RoadNetwork')[0]
    const tags = Array.from(rn.children).map((c) => c.tagName)
    expect(tags.indexOf('TrafficSignals')).toBeLessThan(tags.indexOf('UsedArea'))

    // 级联延迟：ctrlA delay=2s，ctrlB reference="ctrlA" delay=3s → 有效 delay=5s
    const chainedDoc = parseXml(`<OpenSCENARIO>
      <FileHeader revMajor="1" revMinor="2"/>
      <RoadNetwork>
        <LogicFile filepath="road.xodr"/>
        <TrafficSignals>
          <TrafficSignalController name="ctrlA" delay="2">
            <Phase name="p1" duration="10"><TrafficSignalState trafficSignalId="1" state="off;off;on"/></Phase>
            <Phase name="p2" duration="10"><TrafficSignalState trafficSignalId="1" state="on;off;off"/></Phase>
          </TrafficSignalController>
          <TrafficSignalController name="ctrlB" delay="3" reference="ctrlA">
            <Phase name="p1" duration="10"><TrafficSignalState trafficSignalId="2" state="off;off;on"/></Phase>
            <Phase name="p2" duration="10"><TrafficSignalState trafficSignalId="2" state="on;off;off"/></Phase>
          </TrafficSignalController>
        </TrafficSignals>
      </RoadNetwork>
      <Entities/><Storyboard><Init><Actions/></Init><StopTrigger/></Storyboard>
    </OpenSCENARIO>`).doc
    const scenario = parseOpenScenario(chainedDoc)
    // t=4s 时，ctrlB 有效偏移为 4 - 5 = -1 ≡ 19 (mod 20) → 处于 p2（红灯）
    expect(signalStateAt(scenario.trafficSignalControllers, undefined, '2', 4).lamp).toBe('red')
    // t=6s 时，ctrlB 有效偏移为 6 - 5 = 1 → 处于 p1（绿灯）
    expect(signalStateAt(scenario.trafficSignalControllers, undefined, '2', 6).lamp).toBe('green')
  })

  it('支持 Timing/@scale 与 @offset、Clothoid 曲线与 NURBS 样条轨迹', () => {
    const xosc = parseXml(`<OpenSCENARIO>
      <FileHeader revMajor="1" revMinor="2"/>
      <RoadNetwork><LogicFile filepath="road.xodr"/></RoadNetwork>
      <Entities>
        <ScenarioObject name="CarPoly"><Vehicle name="car_red" vehicleCategory="car"><BoundingBox><Center x="1.4" y="0" z="0.75"/><Dimensions width="1.8" length="4.5" height="1.5"/></BoundingBox></Vehicle></ScenarioObject>
        <ScenarioObject name="CarClothoid"><Vehicle name="car_white" vehicleCategory="car"><BoundingBox><Center x="1.4" y="0" z="0.75"/><Dimensions width="1.8" length="4.5" height="1.5"/></BoundingBox></Vehicle></ScenarioObject>
        <ScenarioObject name="CarNurbs"><Vehicle name="car_blue" vehicleCategory="car"><BoundingBox><Center x="1.4" y="0" z="0.75"/><Dimensions width="1.8" length="4.5" height="1.5"/></BoundingBox></Vehicle></ScenarioObject>
      </Entities>
      <Storyboard>
        <Init><Actions>
          <Private entityRef="CarPoly"><PrivateAction><TeleportAction><Position><WorldPosition x="0" y="0" h="0"/></Position></TeleportAction></PrivateAction></Private>
          <Private entityRef="CarClothoid"><PrivateAction><TeleportAction><Position><WorldPosition x="0" y="0" h="0"/></Position></TeleportAction></PrivateAction></Private>
          <Private entityRef="CarNurbs"><PrivateAction><TeleportAction><Position><WorldPosition x="0" y="0" h="0"/></Position></TeleportAction></PrivateAction></Private>
        </Actions></Init>
        <Story name="S"><Act name="A">
          <ManeuverGroup maximumExecutionCount="1" name="G1">
            <Actors selectTriggeringEntities="false"><EntityRef entityRef="CarPoly"/></Actors>
            <Maneuver name="M1"><Event name="E1" priority="overwrite"><Action name="A1"><PrivateAction><RoutingAction><FollowTrajectoryAction>
              <TrajectoryRef><Trajectory name="T1" closed="false"><Shape><Polyline>
                <Vertex time="0"><Position><WorldPosition x="0" y="0"/></Position></Vertex>
                <Vertex time="2"><Position><WorldPosition x="20" y="0"/></Position></Vertex>
              </Polyline></Shape></Trajectory></TrajectoryRef>
              <TimeReference><Timing domainAbsoluteRelative="absolute" scale="2" offset="1"/></TimeReference>
              <TrajectoryFollowingMode followingMode="position"/>
            </FollowTrajectoryAction></RoutingAction></PrivateAction></Action></Event></Maneuver>
          </ManeuverGroup>
          <ManeuverGroup maximumExecutionCount="1" name="G2">
            <Actors selectTriggeringEntities="false"><EntityRef entityRef="CarClothoid"/></Actors>
            <Maneuver name="M2"><Event name="E2" priority="overwrite"><Action name="A2"><PrivateAction><RoutingAction><FollowTrajectoryAction>
              <TrajectoryRef><Trajectory name="T2" closed="false"><Shape>
                <Clothoid curvature="0.05" curvatureDot="0" length="31.4159265" startTime="0" stopTime="4">
                  <Position><WorldPosition x="0" y="0" h="0"/></Position>
                </Clothoid>
              </Shape></Trajectory></TrajectoryRef>
              <TimeReference><Timing domainAbsoluteRelative="absolute" scale="1" offset="0"/></TimeReference>
              <TrajectoryFollowingMode followingMode="position"/>
            </FollowTrajectoryAction></RoutingAction></PrivateAction></Action></Event></Maneuver>
          </ManeuverGroup>
          <ManeuverGroup maximumExecutionCount="1" name="G3">
            <Actors selectTriggeringEntities="false"><EntityRef entityRef="CarNurbs"/></Actors>
            <Maneuver name="M3"><Event name="E3" priority="overwrite"><Action name="A3"><PrivateAction><RoutingAction><FollowTrajectoryAction>
              <TrajectoryRef><Trajectory name="T3" closed="false"><Shape>
                <Nurbs order="3">
                  <ControlPoint time="0" weight="1"><Position><WorldPosition x="0" y="0"/></Position></ControlPoint>
                  <ControlPoint time="2" weight="1"><Position><WorldPosition x="10" y="10"/></Position></ControlPoint>
                  <ControlPoint time="4" weight="1"><Position><WorldPosition x="20" y="0"/></Position></ControlPoint>
                  <Knot value="0"/><Knot value="0"/><Knot value="0"/>
                  <Knot value="1"/><Knot value="1"/><Knot value="1"/>
                </Nurbs>
              </Shape></Trajectory></TrajectoryRef>
              <TimeReference><Timing domainAbsoluteRelative="absolute" scale="1" offset="0"/></TimeReference>
              <TrajectoryFollowingMode followingMode="position"/>
            </FollowTrajectoryAction></RoutingAction></PrivateAction></Action></Event></Maneuver>
          </ManeuverGroup>
        </Act></Story>
        <StopTrigger/>
      </Storyboard>
    </OpenSCENARIO>`).doc

    const scenario = parseOpenScenario(xosc)
    expect(scenario.entities.map((e) => e.colorHint)).toEqual(['red', 'white', 'blue'])
    const poses = resolveInitPoses(scenario, network)
    const motions = buildMotions(scenario, network, poses)

    // scale=2, offset=1 → vertex time 0→1, 2→5
    const polyKeys = motions.get('CarPoly')?.keyframes ?? []
    expect(polyKeys.map((k) => k.t)).toEqual([1, 5])

    // Clothoid R=20m 四分之一圆弧：终点 (20, 20)，朝向 π/2
    const clothoidKeys = motions.get('CarClothoid')?.keyframes ?? []
    expect(clothoidKeys.length).toBeGreaterThan(10)
    expect(clothoidKeys.at(-1)?.x).toBeCloseTo(20, 1)
    expect(clothoidKeys.at(-1)?.y).toBeCloseTo(20, 1)
    expect(clothoidKeys.at(-1)?.h).toBeCloseTo(Math.PI / 2, 2)

    // NURBS 二次贝塞尔：起点 (0,0)、中点 (10,5)、终点 (20,0)
    const nurbsKeys = motions.get('CarNurbs')?.keyframes ?? []
    expect(nurbsKeys.length).toBeGreaterThan(10)
    expect(nurbsKeys[0]).toMatchObject({ x: 0, y: 0 })
    const mid = nurbsKeys[Math.floor(nurbsKeys.length / 2)]
    expect(mid.x).toBeCloseTo(10, 0)
    expect(mid.y).toBeCloseTo(5, 0)
    expect(nurbsKeys.at(-1)?.x).toBeCloseTo(20, 1)
    expect(nurbsKeys.at(-1)?.y).toBeCloseTo(0, 1)
  })

  it('仿真支持 LaneOffsetAction、StandStillCondition 与 StoryboardElementStateCondition 链式事件', () => {
    const xosc = parseXml(`<OpenSCENARIO>
      <FileHeader revMajor="1" revMinor="2"/>
      <RoadNetwork><LogicFile filepath="road.xodr"/></RoadNetwork>
      <Entities>
        <ScenarioObject name="Ego"><Vehicle name="car" vehicleCategory="car"><BoundingBox><Center x="1.4" y="0" z="0.75"/><Dimensions width="1.8" length="4.5" height="1.5"/></BoundingBox></Vehicle></ScenarioObject>
      </Entities>
      <Storyboard>
        <Init><Actions>
          <Private entityRef="Ego">
            <PrivateAction><TeleportAction><Position><LanePosition roadId="1" laneId="-1" s="10" offset="0"/></Position></TeleportAction></PrivateAction>
            <PrivateAction><LongitudinalAction><SpeedAction>
              <SpeedActionDynamics dynamicsShape="step" value="0" dynamicsDimension="time"/>
              <SpeedActionTarget><AbsoluteTargetSpeed value="0"/></SpeedActionTarget>
            </SpeedAction></LongitudinalAction></PrivateAction>
          </Private>
        </Actions></Init>
        <Story name="S"><Act name="A">
          <ManeuverGroup maximumExecutionCount="1" name="G">
            <Actors selectTriggeringEntities="false"><EntityRef entityRef="Ego"/></Actors>
            <Maneuver name="M">
              <Event name="EvLaunch" priority="overwrite">
                <Action name="ActGo"><PrivateAction><LongitudinalAction><SpeedAction>
                  <SpeedActionDynamics dynamicsShape="step" value="0" dynamicsDimension="time"/>
                  <SpeedActionTarget><AbsoluteTargetSpeed value="10"/></SpeedActionTarget>
                </SpeedAction></LongitudinalAction></PrivateAction></Action>
                <StartTrigger><ConditionGroup>
                  <Condition name="WaitStill" delay="0" conditionEdge="rising">
                    <ByEntityCondition>
                      <TriggeringEntities triggeringEntitiesRule="any"><EntityRef entityRef="Ego"/></TriggeringEntities>
                      <EntityCondition><StandStillCondition duration="1.0"/></EntityCondition>
                    </ByEntityCondition>
                  </Condition>
                </ConditionGroup></StartTrigger>
              </Event>
              <Event name="EvOffset" priority="overwrite">
                <Action name="ActOffset"><PrivateAction><LateralAction><LaneOffsetAction continuous="false">
                  <LaneOffsetActionDynamics dynamicsShape="sinusoidal" maxLateralAcc="2.0"/>
                  <LaneOffsetTarget><AbsoluteTargetLaneOffset value="0.8"/></LaneOffsetTarget>
                </LaneOffsetAction></LateralAction></PrivateAction></Action>
                <StartTrigger><ConditionGroup>
                  <Condition name="AfterLaunch" delay="0.5" conditionEdge="rising">
                    <ByValueCondition><StoryboardElementStateCondition storyboardElementType="event" storyboardElementRef="EvLaunch" state="completeState"/></ByValueCondition>
                  </Condition>
                </ConditionGroup></StartTrigger>
              </Event>
            </Maneuver>
          </ManeuverGroup>
        </Act></Story>
        <StopTrigger><ConditionGroup><Condition name="Stop" delay="0" conditionEdge="rising"><ByValueCondition><SimulationTimeCondition value="6" rule="greaterThan"/></ByValueCondition></Condition></ConditionGroup></StopTrigger>
      </Storyboard>
    </OpenSCENARIO>`).doc

    const scenario = parseOpenScenario(xosc)
    const poses = resolveInitPoses(scenario, network)
    const motions = buildMotions(scenario, network, poses, 6)
    const egoMotion = motions.get('Ego')
    expect(egoMotion?.simulated).toBe(true)
    expect(egoMotion?.simEvents?.map((e) => e.name)).toEqual(['EvLaunch', 'EvOffset'])
    // 车道 -1 中心 y = -1.75，LaneOffset +0.8 后终点 y 应接近 -0.95
    expect(egoMotion?.keyframes.at(-1)?.y).toBeCloseTo(-0.95, 1)
    expect(egoMotion?.keyframes.at(-1)?.x).toBeGreaterThan(50)
  })

  it('校验器检出 1.1 版本误用 1.2 role 以及循环 reference 信号控制器', () => {
    const base = createEmptyScenario({ logicFile: 'r.xodr' }).doc
    base.getElementsByTagName('FileHeader')[0].setAttribute('revMinor', '1')
    const bad = parseXml(`<OpenSCENARIO>
      <FileHeader revMajor="1" revMinor="1"/>
      <RoadNetwork>
        <LogicFile filepath="r.xodr"/>
        <TrafficSignals>
          <TrafficSignalController name="A" delay="0" reference="B">
            <Phase name="p" duration="5"><TrafficSignalState trafficSignalId="1" state="red"/></Phase>
          </TrafficSignalController>
          <TrafficSignalController name="B" delay="0" reference="A">
            <Phase name="p" duration="5"><TrafficSignalState trafficSignalId="2" state="green"/></Phase>
          </TrafficSignalController>
        </TrafficSignals>
      </RoadNetwork>
      <Entities>
        <ScenarioObject name="P"><Vehicle name="car" vehicleCategory="car" role="police"><BoundingBox><Center x="1.4" y="0" z="0.75"/><Dimensions width="1.8" length="4.5" height="1.5"/></BoundingBox></Vehicle></ScenarioObject>
      </Entities>
      <Storyboard><Init><Actions/></Init><StopTrigger/></Storyboard>
    </OpenSCENARIO>`).doc
    const scenario = parseOpenScenario(bad)
    const msgs = validateScene({ scenario, doc: bad }).map((i) => i.message)
    expect(msgs.some((m) => m.includes('role="police"'))).toBe(true)
    expect(msgs.some((m) => m.includes('循环 reference'))).toBe(true)
  })
})
