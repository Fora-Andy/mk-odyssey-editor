/**
 * 召唤板块几何：设计画布、出血六边形、四条边的中点、召唤标记摆放与绘制变换。
 *
 * 这些数值全部来自作者模板（`template.ts`）与 2026-12-04 的标记规则，
 * 渲染器、PSD 导出和测试共用同一份实现，避免出现第二套坐标公式。
 */

import { SUMMON_HEX } from './template';

/**
 * 召唤标记的摆放：宽度取六边形宽度的 10%，位置保证整枚标记落在**裁切（冲压）线内**。
 *
 * 作者 2026-12-04 反馈：上边两枚标记压在青色裁切线上，冲压时会被裁掉一半。
 * 标记随边旋转后，沿边法线方向的半厚度正好等于缩放后图片高度的一半，
 * 所以中心离六边形中心最远只能到「裁切边心距 − 半高 − 安全边」。
 */
export const MARKER_WIDTH_RATIO = 0.1;
/** 裁切六边形（青色冲压线）的边心距：与 cutHexPoints 的竖向半径一致。 */
export const CUT_APOTHEM = (SUMMON_HEX.cutWidth / 2) * (Math.sqrt(3) / 2);
/** 标记边缘离裁切线至少留 8px ≈ 0.68mm，避免冲压误差把标记切掉。 */
export const MARKER_TRIM_MARGIN = 8;

/** 六边形（正向尖顶）尺寸 */
export const HEX_SIZE = {
  width: SUMMON_HEX.bleedHeight, // 596
  height: SUMMON_HEX.bleedWidth, // 682
} as const;

/** 设计画布 = 六边形 + 4px 边距 */
export const DESIGN_MARGIN = 4;
export const DESIGN = {
  width: HEX_SIZE.width + DESIGN_MARGIN * 2,
  height: HEX_SIZE.height + DESIGN_MARGIN * 2,
} as const;

/** 设计画布中心 = 六边形中心 */
export const CX = DESIGN.width / 2;
export const CY = DESIGN.height / 2;
/** 对边距的一半（圆心到边的距离） */
const APOTHEM = HEX_SIZE.width / 2;
/** 每条边的外法线角度（度，屏幕坐标：0=右，顺时针） */
export const EDGE_ANGLES = [0, 60, 120, 180, 240, 300];

/** 尖顶六边形的 6 个顶点（设计画布坐标） */
export function hexPoints(): [number, number][] {
  const R = HEX_SIZE.height / 2;
  const w = (R * Math.sqrt(3)) / 2;
  return [
    [CX, CY - R],
    [CX + w, CY - R / 2],
    [CX + w, CY + R / 2],
    [CX, CY + R],
    [CX - w, CY + R / 2],
    [CX - w, CY - R / 2],
  ];
}

/** 裁切参考线：与作者 PSD 基底一致的内圈尖顶六边形，只用于预览。 */
export function cutHexPoints(): [number, number][] {
  const R = SUMMON_HEX.cutWidth / 2;
  const w = (R * Math.sqrt(3)) / 2;
  return [
    [CX, CY - R],
    [CX + w, CY - R / 2],
    [CX + w, CY + R / 2],
    [CX, CY + R],
    [CX - w, CY + R / 2],
    [CX - w, CY - R / 2],
  ];
}

/** 把画布裁剪到出血六边形 */
export function clipToHex(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  hexPoints().forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.clip();
}

/** 边的中点（设计画布坐标） */
export function edgeMidpoint(edge: number): { x: number; y: number } {
  const rad = (EDGE_ANGLES[edge] * Math.PI) / 180;
  return { x: CX + Math.cos(rad) * APOTHEM, y: CY + Math.sin(rad) * APOTHEM };
}

/**
 * 召唤标记的绘制参数（中心、尺寸、朝向），渲染与测试共用。
 *
 * 中心沿边的外法线方向放在「裁切边心距 − 半高 − 安全边」处：
 * 标记按边角度旋转后，法线方向上的半厚度 = 图片高度的一半，
 * 这样整枚标记（含抗锯齿边）都在青色裁切线以内。
 */
export function markerDrawRect(
  edge: number,
  width: number,
  height: number,
): { x: number; y: number; width: number; height: number; rotate: number } {
  const rad = (EDGE_ANGLES[edge] * Math.PI) / 180;
  const scale = (HEX_SIZE.width * MARKER_WIDTH_RATIO) / width;
  const markerHeight = height * scale;
  const distance = CUT_APOTHEM - markerHeight / 2 - MARKER_TRIM_MARGIN;
  return {
    x: CX + Math.cos(rad) * distance,
    y: CY + Math.sin(rad) * distance,
    width: width * scale,
    height: markerHeight,
    rotate: (EDGE_ANGLES[edge] + 90) % 360,
  };
}

/** 以 (x, y) 为中心绘制图片；旋转与镜像顺序与历史渲染器完全一致。 */
export function drawTransform(
  ctx: CanvasRenderingContext2D,
  image: { width: number; height: number },
  x: number,
  y: number,
  width: number,
  height: number,
  rotationDeg = 0,
  mirror = false,
): void {
  ctx.save();
  ctx.translate(x, y);
  if (rotationDeg) ctx.rotate((rotationDeg * Math.PI) / 180);
  if (mirror) ctx.scale(-1, 1);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image as never, -width / 2, -height / 2, width, height);
  ctx.restore();
}
