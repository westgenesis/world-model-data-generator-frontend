import { memo } from 'react'
import { Circle, Group, Line, Rect, RegularPolygon, Text } from 'react-konva'
import type { ResolvedStaticRoadObject, ResolvedTrafficSign } from '../../hooks/use-scene-model'
import { roadObjectVariant } from './entity-variant'
import { objectParts } from './object-shapes'
import type { CanvasColors } from './palette'
import { createShapeKit } from './shape-kit'

interface RoadStaticExtrasProps {
  staticObjects: readonly ResolvedStaticRoadObject[]
  trafficSigns: readonly ResolvedTrafficSign[]
  colors: CanvasColors
  px: number
}

/** 渲染单个非标线 OpenDRIVE <object>（支持真实俯视轮廓、多边形 outline 与 <repeat> 展开） */
const renderStaticObject = (item: ResolvedStaticRoadObject, colors: CanvasColors, px: number) => {
  const { roadId, object: obj, repeats } = item
  const variant = roadObjectVariant(obj)
  if (!variant) return null
  const keyBase = `${roadId}/static/${obj.id}`

  // 存在 <repeat> 时按离散或连续带状实例渲染
  if (repeats && repeats.length > 0) {
    return (
      <Group key={keyBase} listening={false}>
        {repeats.map((rep, idx) => {
          if (rep.kind === 'continuous') {
            const isBarrier = variant === 'barrier'
            const isWall = variant === 'wall'
            const fill = isBarrier
              ? colors.concreteLight
              : isWall
                ? colors.roofSlate
                : colors.metalDark
            return (
              <Group key={`${keyBase}-c-${idx}`}>
                <Line
                  closed
                  points={rep.polygon}
                  fill={fill}
                  stroke={colors.chassisStroke}
                  strokeWidth={1}
                  strokeScaleEnabled={false}
                  perfectDrawEnabled={false}
                />
                {rep.centerLine.length >= 4 && (
                  <Line
                    points={rep.centerLine}
                    stroke={isBarrier ? colors.siren : colors.metalLight}
                    strokeWidth={Math.max(rep.width * 0.35, 0.08)}
                    dash={isBarrier ? [0.8, 0.8] : undefined}
                    perfectDrawEnabled={false}
                  />
                )}
              </Group>
            )
          }
          const ctx = { cx: 0, L: rep.length, W: rep.width, colors, body: colors.misc, px }
          const parts = objectParts(createShapeKit(ctx), ctx, variant)
          return (
            <Group
              key={`${keyBase}-d-${idx}`}
              x={rep.x}
              y={rep.y}
              rotation={(rep.hdg * 180) / Math.PI}
            >
              {parts}
            </Group>
          )
        })}
      </Group>
    )
  }

  // 带多边形 <outline> 的建筑或区域直接按轮廓填充 + 阴影与屋顶压顶边
  if (item.localOutlines?.length) {
    const fill =
      variant === 'building'
        ? colors.roofSlate
        : variant === 'island'
          ? colors.island
          : variant === 'tree' || variant === 'bush'
            ? colors.tree
            : variant === 'patch'
              ? colors.asphaltPatch
              : colors.concreteLight
    return (
      <Group
        key={keyBase}
        x={item.x}
        y={item.y}
        rotation={(item.hdg * 180) / Math.PI}
        listening={false}
      >
        {item.localOutlines.map((o, idx) => (
          <Line
            key={idx}
            closed={o.closed}
            points={o.points}
            fill={o.closed ? fill : undefined}
            stroke={o.closed ? colors.chassisStroke : fill}
            strokeWidth={o.closed ? 1.2 : 0.18}
            strokeScaleEnabled={false}
            perfectDrawEnabled={false}
          />
        ))}
      </Group>
    )
  }

  const ctx = {
    cx: item.centerU,
    L: item.length,
    W: item.width,
    colors,
    body: colors.misc,
    px,
  }
  const parts = objectParts(createShapeKit(ctx), ctx, variant)
  if (!parts) return null

  return (
    <Group
      key={keyBase}
      x={item.x}
      y={item.y}
      rotation={(item.hdg * 180) / Math.PI}
      listening={false}
    >
      {parts}
    </Group>
  )
}

/** 渲染单个 OpenDRIVE 静态交通标志（限速圆牌、红八角 STOP、倒三角让行、禁入、人行横道、通用牌） */
const renderTrafficSign = (item: ResolvedTrafficSign, colors: CanvasColors, px: number) => {
  const { roadId, signal: sig, x, y, travelHdg, signKind } = item
  const r = Math.max(0.55, 7.5 * px)
  const poleR = Math.max(0.16, 2.5 * px)
  const key = `${roadId}/sign/${sig.id}`

  return (
    <Group key={key} listening={false}>
      {/* 立柱与朝向来车的小指示短杆 */}
      <Group x={x} y={y} rotation={(travelHdg * 180) / Math.PI}>
        <Circle x={0} y={0} radius={poleR * 1.4} fill={colors.shadow} />
        <Line
          points={[0, 0, -r * 0.9, 0]}
          stroke={colors.signalPole}
          strokeWidth={1.6}
          strokeScaleEnabled={false}
        />
        <Circle
          x={0}
          y={0}
          radius={poleR}
          fill={colors.metalLight}
          stroke={colors.chassisStroke}
          strokeWidth={1}
          strokeScaleEnabled={false}
        />
      </Group>

      {/* 标志牌面以屏幕正向绘制，确保限速数字与几何符号清晰易读 */}
      <Group x={x} y={y} scaleY={-1}>
        {signKind === 'speedLimit' && (
          <>
            <Circle
              radius={r}
              fill={colors.white}
              stroke={colors.signRed}
              strokeWidth={2.4}
              strokeScaleEnabled={false}
            />
            {sig.value !== undefined && (
              <Text
                x={-r}
                y={-r * 0.48}
                width={r * 2}
                align="center"
                text={String(Math.round(sig.value))}
                fontSize={r * 0.96}
                fontStyle="bold"
                fill={colors.tire}
              />
            )}
          </>
        )}
        {signKind === 'stop' && (
          <>
            <RegularPolygon
              sides={8}
              radius={r * 1.05}
              rotation={22.5}
              fill={colors.signRed}
              stroke={colors.white}
              strokeWidth={1.4}
              strokeScaleEnabled={false}
            />
            <Text
              x={-r}
              y={-r * 0.34}
              width={r * 2}
              align="center"
              text="STOP"
              fontSize={r * 0.62}
              fontStyle="bold"
              fill={colors.white}
            />
          </>
        )}
        {signKind === 'yield' && (
          <RegularPolygon
            sides={3}
            radius={r * 1.1}
            rotation={180}
            fill={colors.white}
            stroke={colors.signRed}
            strokeWidth={2.4}
            strokeScaleEnabled={false}
          />
        )}
        {signKind === 'noEntry' && (
          <>
            <Circle radius={r} fill={colors.signRed} />
            <Rect
              x={-r * 0.65}
              y={-r * 0.18}
              width={r * 1.3}
              height={r * 0.36}
              fill={colors.white}
            />
          </>
        )}
        {signKind === 'crosswalk' && (
          <>
            <Rect
              x={-r * 0.85}
              y={-r * 0.85}
              width={r * 1.7}
              height={r * 1.7}
              cornerRadius={r * 0.18}
              fill={colors.signBlue}
              stroke={colors.white}
              strokeWidth={1.2}
              strokeScaleEnabled={false}
            />
            <RegularPolygon sides={3} radius={r * 0.62} fill={colors.white} y={r * 0.08} />
          </>
        )}
        {signKind === 'generic' && (
          <Rect
            x={-r * 0.72}
            y={-r * 0.72}
            width={r * 1.44}
            height={r * 1.44}
            cornerRadius={r * 0.2}
            fill={colors.signBlue}
            stroke={colors.white}
            strokeWidth={1.4}
            strokeScaleEnabled={false}
          />
        )}
      </Group>
    </Group>
  )
}

/**
 * OpenDRIVE 静态道路设施（建筑、树木、护栏、路灯、<repeat> 设施）与静态交通标志层（位于静态路网层内）
 */
export const RoadStaticExtras = memo(function RoadStaticExtras({
  staticObjects,
  trafficSigns,
  colors,
  px,
}: RoadStaticExtrasProps) {
  if (!staticObjects.length && !trafficSigns.length) return null
  return (
    <Group listening={false}>
      {staticObjects.map((item) => renderStaticObject(item, colors, px))}
      {trafficSigns.map((sig) => renderTrafficSign(sig, colors, px))}
    </Group>
  )
})
