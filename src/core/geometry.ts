/**
 * 图标几何：参考框（PSD quad / 最终绘制框）与实际可见像素分离。
 *
 * 2026-11-27 三区域返修（WP1/WP2）：
 *   - 所有 PNG 都带透明边距，`containRect` 只能保证“整张画布”等比缩放，
 *     不能把“外框数值相同”当成“视觉尺寸相同”；
 *   - 可见框与可见像素凸包由 scripts/measure-icon-shapes.ts 从真实 PNG 量出，
 *     存在 src/data/icon-shapes.json；
 *   - 圆盘是凸集，判定“图形完整落在圆内”只需检查可见像素凸包的顶点。
 */

import shapesJson from '../data/icon-shapes.json';
import { getIcon } from './icons';
import { DESIGN_SIZE } from './design';
import { CUT_DIAMETER_PX } from './punch';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface IconShape {
  /** 素材画布像素 */
  width: number;
  height: number;
  /** alpha > 8 的可见外接框（right/bottom 为开区间） */
  visible: { left: number; top: number; right: number; bottom: number };
  /** 可见像素凸包，坐标已归一化到素材画布 0..1 */
  hull: [number, number][];
  /** 烘焙数字与空白素材的差异外接框（逐值，归一化 0..1） */
  numberBoxes?: Record<string, [number, number, number, number]>;
  /** 0–9 数字保护区并集（归一化 0..1） */
  numberUnion?: [number, number, number, number];
}

const SHAPES = shapesJson as unknown as Record<string, IconShape>;

/** 设计画布 461 × 461；冲压裁切圆 Ø380.6 */
export const DESIGN_CENTER = DESIGN_SIZE / 2;
export const CUT_RADIUS = CUT_DIAMETER_PX / 2;
/** 抗锯齿 / 外发光安全边距（施工单建议初始 3px，图面验收后锁定） */
export const SAFE_INSET = 3;
export const SAFE_RADIUS = CUT_RADIUS - SAFE_INSET;
/** “贴圆”验收容差：最外侧可见点到裁切圆的剩余间隙（施工单建议 2–4px） */
export const HUG_GAP_TARGET = SAFE_INSET;

export function getIconShape(iconId: string): IconShape | undefined {
  const icon = getIcon(iconId);
  return icon ? SHAPES[icon.asset] : undefined;
}

/** 整张素材等比缩放后放进 box 的实际绘制框。 */
export function containRect(
  img: { width: number; height: number },
  box: Box,
): Box {
  if (!img.width || !img.height) return { ...box };
  const s = Math.min(box.width / img.width, box.height / img.height);
  const width = img.width * s;
  const height = img.height * s;
  return {
    x: box.x + (box.width - width) / 2,
    y: box.y + (box.height - height) / 2,
    width,
    height,
  };
}

export interface VisibleBounds {
  /** 可见内容在设计画布上的外接框 */
  rect: Box;
  /** 可见内容凸包顶点（设计画布坐标） */
  hull: Point[];
  /** 可见内容外接框中心 */
  center: Point;
}

/** 某个 placement 实际可见的像素范围（外接框 + 凸包）。 */
export function visibleBoundsOf(iconId: string, box: Box): VisibleBounds | undefined {
  const shape = getIconShape(iconId);
  if (!shape) return undefined;
  const draw = containRect(shape, box);
  return visibleBoundsOfShape(shape, draw);
}

export function visibleBoundsOfShape(shape: IconShape, draw: Box): VisibleBounds {
  const sx = draw.width / shape.width;
  const sy = draw.height / shape.height;
  const left = draw.x + shape.visible.left * sx;
  const top = draw.y + shape.visible.top * sy;
  const right = draw.x + shape.visible.right * sx;
  const bottom = draw.y + shape.visible.bottom * sy;
  return {
    rect: { x: left, y: top, width: right - left, height: bottom - top },
    hull: shape.hull.map(([nx, ny]) => ({
      x: draw.x + nx * draw.width,
      y: draw.y + ny * draw.height,
    })),
    center: { x: (left + right) / 2, y: (top + bottom) / 2 },
  };
}

/**
 * 给定参考尺寸（等价 PSD quad 的宽高）和希望“可见内容中心”所在位置，
 * 反求整张素材的绘制框。用于攻击段的通用堆叠与右侧能力贴圆。
 */
export function boxForVisibleCenter(
  iconId: string,
  size: { width: number; height: number },
  center: Point,
): Box | undefined {
  const shape = getIconShape(iconId);
  if (!shape) return undefined;
  const draw = containRect(shape, { x: 0, y: 0, width: size.width, height: size.height });
  const sx = draw.width / shape.width;
  const sy = draw.height / shape.height;
  const visibleW = (shape.visible.right - shape.visible.left) * sx;
  const visibleH = (shape.visible.bottom - shape.visible.top) * sy;
  // draw.x/draw.y 是整张素材在 box 内的居中留白（contain 的 letterbox），不能漏
  const x = center.x - visibleW / 2 - (draw.x + shape.visible.left * sx);
  const y = center.y - visibleH / 2 - (draw.y + shape.visible.top * sy);
  return { x, y, width: size.width, height: size.height };
}

/** 可见内容凸包点到设计画布圆心的最大距离。 */
export function maxCircleDistance(bounds: VisibleBounds): number {
  let max = 0;
  for (const p of bounds.hull) {
    const d = Math.hypot(p.x - DESIGN_CENTER, p.y - DESIGN_CENTER);
    if (d > max) max = d;
  }
  return max;
}

/** 最外侧可见点到裁切圆的剩余间隙；负数表示伸出裁切圆。 */
export function circleGapOfBounds(bounds: VisibleBounds): number {
  return CUT_RADIUS - maxCircleDistance(bounds);
}

export function circleGap(iconId: string, box: Box): number | undefined {
  const bounds = visibleBoundsOf(iconId, box);
  return bounds ? circleGapOfBounds(bounds) : undefined;
}

/** 可见内容是否完整位于安全圆内（不依赖外接框四角）。 */
export function isInsideSafeCircle(bounds: VisibleBounds): boolean {
  return maxCircleDistance(bounds) <= SAFE_RADIUS + 1e-6;
}

export interface CircleHugResult {
  box: Box;
  center: Point;
  /** 可见中心到设计画布圆心的距离 */
  radius: number;
  /** 最外侧可见点到裁切圆的间隙（应为 SAFE_INSET） */
  gap: number;
}

/**
 * 沿槽位角度放射线把图标向外推到“刚好完整落在安全圆内”。
 *
 * 槽位只给方向（角度），x/y 都由图标自身的可见凸包求出：
 *   center = 圆心 + u · r，r 取所有凸包点都满足 |r·u + q| ≤ SAFE_RADIUS 的最大值。
 * 这样大图标会自然离圆心更近、小图标更靠外，而不是整组统一缩小。
 */
export function solveCircleHug(
  iconId: string,
  size: { width: number; height: number },
  angleDeg: number,
): CircleHugResult | { impossible: true } | undefined {
  const shape = getIconShape(iconId);
  if (!shape) return undefined;
  const box0 = boxForVisibleCenter(iconId, size, { x: 0, y: 0 });
  if (!box0) return undefined;
  const bounds0 = visibleBoundsOfShape(shape, containRect(shape, box0));
  // 可见中心已在原点；凸包点直接作为 q
  const theta = (angleDeg * Math.PI) / 180;
  const ux = Math.cos(theta);
  const uy = Math.sin(theta);
  let rMax = Infinity;
  for (const q of bounds0.hull) {
    const b = ux * q.x + uy * q.y;
    const c = q.x * q.x + q.y * q.y - SAFE_RADIUS * SAFE_RADIUS;
    const disc = b * b - c;
    if (disc < 0) return { impossible: true };
    const r = -b + Math.sqrt(disc);
    if (r < rMax) rMax = r;
  }
  const center = {
    x: DESIGN_CENTER + ux * rMax,
    y: DESIGN_CENTER + uy * rMax,
  };
  const box = boxForVisibleCenter(iconId, size, center);
  if (!box) return undefined;
  const gap = circleGap(iconId, box);
  return { box, center, radius: rMax, gap: gap ?? 0 };
}

/** 矩形交集面积。 */
export function intersectArea(a: Box, b: Box): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * 攻击数字的实际保护区（设计画布坐标）。
 *
 * 优先使用由真实烘焙素材测出的逐值框（icon-shapes.json 的 numberBoxes），
 * 其次按图标的 NumberStyle 估算代码绘制数字的位置；没有数字定义时退回并集。
 * 保护区的用途是约束混合攻击解叠：数字区被其它攻击覆盖不得超过 1%。
 */
export function numberBoundsOf(iconId: string, box: Box, value?: string | number): Box | undefined {
  const shape = getIconShape(iconId);
  if (!shape) return undefined;

  const normalized =
    (value != null && shape.numberBoxes?.[String(value)]) ?? undefined;
  if (normalized) return normalizedToBox(shape, box, normalized);

  const icon = getIcon(iconId);
  if (icon?.number && value != null && value !== '') {
    const draw = containRect(shape, box);
    const style = icon.number;
    const scale = draw.width / style.refWidth;
    const digits = Math.max(1, String(value).length);
    const width = style.fontSize * scale * 0.62 * digits;
    const height = style.fontSize * scale * 0.95;
    const cx = draw.x + draw.width / 2 + (style.offsetX ?? 0) * scale;
    const cy = draw.y + draw.height / 2 + (style.offsetY ?? 0) * scale;
    return { x: cx - width / 2, y: cy - height / 2, width, height };
  }

  if (shape.numberUnion) return normalizedToBox(shape, box, shape.numberUnion);
  return undefined;
}

function normalizedToBox(
  shape: IconShape,
  box: Box,
  normalized: [number, number, number, number],
): Box {
  const draw = containRect(shape, box);
  const [left, top, right, bottom] = normalized;
  return {
    x: draw.x + left * draw.width,
    y: draw.y + top * draw.height,
    width: (right - left) * draw.width,
    height: (bottom - top) * draw.height,
  };
}

export function unionBounds(boxes: Box[]): Box | undefined {
  if (!boxes.length) return undefined;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const b of boxes) {
    left = Math.min(left, b.x);
    top = Math.min(top, b.y);
    right = Math.max(right, b.x + b.width);
    bottom = Math.max(bottom, b.y + b.height);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

// ---- 凸包多边形（可见形状）相交面积，用于“遮挡/跨区冲突”判定 ----

function polygonArea(points: Point[]): number {
  let area = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) / 2;
}

function lineIntersection(p1: Point, p2: Point, a: Point, b: Point): Point {
  const d1x = p2.x - p1.x;
  const d1y = p2.y - p1.y;
  const d2x = b.x - a.x;
  const d2y = b.y - a.y;
  const den = d1x * d2y - d1y * d2x;
  if (!den) return p1;
  const t = ((a.x - p1.x) * d2y - (a.y - p1.y) * d2x) / den;
  return { x: p1.x + d1x * t, y: p1.y + d1y * t };
}

function clipPolygon(subject: Point[], clip: Point[]): Point[] {
  let out = subject;
  for (let i = 0; i < clip.length; i += 1) {
    const a = clip[i];
    const b = clip[(i + 1) % clip.length];
    const inside = (p: Point) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) >= 0;
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j += 1) {
      const cur = input[j];
      const prev = input[(j + input.length - 1) % input.length];
      const curIn = inside(cur);
      const prevIn = inside(prev);
      if (curIn) {
        if (!prevIn) out.push(lineIntersection(prev, cur, a, b));
        out.push(cur);
      } else if (prevIn) {
        out.push(lineIntersection(prev, cur, a, b));
      }
    }
    if (!out.length) return [];
  }
  return out;
}

/** 两个可见形状的交集面积占较小形状面积的比例（0..1）。 */
export function shapeOverlapRatio(a: VisibleBounds, b: VisibleBounds): number {
  const inter = clipPolygon(a.hull, b.hull);
  if (inter.length < 3) return 0;
  const areaA = polygonArea(a.hull);
  const areaB = polygonArea(b.hull);
  const min = Math.min(areaA, areaB);
  if (min <= 0) return 0;
  return Math.min(1, polygonArea(inter) / min);
}

/**
 * 第一个可见形状被第二个形状覆盖的面积比例（分母固定为第一个形状的面积）。
 *
 * 用于“安全区边缘可以被防御/奖励遮住一点点”的检查：需要知道被遮住的是**能力图标自身**
 * 的多少，而不是小防御图标的多少；shapeOverlapRatio 以较小面积为分母，不能直接用于此。
 */
export function shapeCoveredRatio(shape: VisibleBounds, other: VisibleBounds): number {
  const inter = clipPolygon(shape.hull, other.hull);
  if (inter.length < 3) return 0;
  const area = polygonArea(shape.hull);
  if (area <= 0) return 0;
  return Math.min(1, polygonArea(inter) / area);
}

/** 可见形状与矩形（如名望数字）的交集面积占形状面积的比例。 */
export function shapeRectOverlapRatio(bounds: VisibleBounds, rect: Box): number {
  const corners: Point[] = [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.width, y: rect.y },
    { x: rect.x + rect.width, y: rect.y + rect.height },
    { x: rect.x, y: rect.y + rect.height },
  ];
  // 保证裁剪多边形方向与 clipPolygon 的“左侧为内”一致（顺时针输入）
  const clip = corners;
  const inter = clipPolygon(bounds.hull, clip);
  if (inter.length < 3) return 0;
  const area = polygonArea(bounds.hull);
  if (area <= 0) return 0;
  return Math.min(1, polygonArea(inter) / area);
}

/**
 * 数字保护区被可见形状覆盖的比例：交集面积 / 保护区面积。
 *
 * 与 shapeRectOverlapRatio 的差别：数字框通常远小于攻击图标，若按“形状面积”作分母，
 * 大图标盖住整个数字也未必超过 1%；这里必须以保护区面积为分母。
 */
export function rectCoveredRatio(bounds: VisibleBounds, rect: Box): number {
  if (rect.width <= 0 || rect.height <= 0) return 0;
  const corners: Point[] = [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.width, y: rect.y },
    { x: rect.x + rect.width, y: rect.y + rect.height },
    { x: rect.x, y: rect.y + rect.height },
  ];
  const inter = clipPolygon(bounds.hull, corners);
  if (inter.length < 3) return 0;
  return Math.min(1, polygonArea(inter) / (rect.width * rect.height));
}
