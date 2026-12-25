/** 画布视图变换 */
export interface CanvasView {
  x: number
  y: number
  scale: number
}

/** 世界坐标包围盒 [minX, minY, maxX, maxY] */
export type WorldBounds = [number, number, number, number]

/**
 * 计算让包围盒铺满画布的视图
 * @param bounds - 世界坐标包围盒
 * @param width - 画布宽
 * @param height - 画布高
 * @returns 视图
 */
export const fitView = (
  [minX, minY, maxX, maxY]: WorldBounds,
  width: number,
  height: number,
): CanvasView => {
  const scale = Math.min(width / Math.max(maxX - minX, 1), height / Math.max(maxY - minY, 1)) * 0.9
  return {
    scale,
    x: width / 2 - ((minX + maxX) / 2) * scale,
    y: height / 2 + ((minY + maxY) / 2) * scale,
  }
}

/**
 * 以某个屏幕坐标为中心缩放视图
 * @param view - 当前视图
 * @param factor - 缩放倍率
 * @param px - 屏幕 x
 * @param py - 屏幕 y
 * @returns 缩放后的视图
 */
export const zoomViewAt = (
  view: CanvasView,
  factor: number,
  px: number,
  py: number,
): CanvasView => {
  const scale = Math.min(Math.max(view.scale * factor, 0.02), 400)
  const wx = (px - view.x) / view.scale
  const wy = (view.y - py) / view.scale
  return { scale, x: px - wx * scale, y: py + wy * scale }
}

/**
 * 当目标世界坐标超出画布安全边距时，将视图中心平移到目标点；已在视野内则返回 undefined
 * @param view - 当前视图
 * @param target - 目标世界坐标
 * @param width - 画布宽
 * @param height - 画布高
 * @param margin - 安全边距（像素）
 * @returns 需要平移时返回新视图，否则返回 undefined
 */
export const panViewToTarget = (
  view: CanvasView,
  target: { x: number; y: number },
  width: number,
  height: number,
  margin = 60,
): CanvasView | undefined => {
  const sx = view.x + target.x * view.scale
  const sy = view.y - target.y * view.scale
  if (sx >= margin && sx <= width - margin && sy >= margin && sy <= height - margin)
    return undefined
  return { ...view, x: width / 2 - target.x * view.scale, y: height / 2 + target.y * view.scale }
}
