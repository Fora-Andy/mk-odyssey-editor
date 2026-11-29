/**
 * 冲压板几何（施工单 §2.4）——与 BoardGameMaker 圆形 token 模板对齐。
 *
 * 实测来源：`敌人\Template-Circle Tiles 1.26.pdf` / `.psd`
 *   裁切圆 Ø32.0 mm（1.26″），出血圆 Ø38.0 mm，四周各 3 mm 出血。
 * 与 461 设计图的关系（按 `Template-Circle Tiles 1.26.psd` 的实际摆放测得）：
 *   461 方图 ≈ 出血区；出血圆 Ø452 px 内切；裁切圆 Ø380.6 px；圆心重合。
 *
 * 2026-11-29 起，**出血导出**不再输出 449 圆形图，而是输出整张
 * Template-Circle Tiles 1.26 页面 1791×1199 @300 DPI（见 template-bleed.ts）。
 * 下面的 449 仅保留为内部出血圆/版面检查尺寸。
 */

import { DESIGN_SIZE } from './design';

export const CUT_MM = 32;
export const BLEED_MM = 38;
/** 设计图坐标系内的出血圆直径（按 Template-Circle Tiles 1.26.psd 实测：452 px） */
export const BLEED_DIAMETER_PX = 452;
/** 裁切圆直径由 32/38 推出（≈380.6 px；文档里四舍五入写作 Ø380） */
export const CUT_DIAMETER_PX = (BLEED_DIAMETER_PX * CUT_MM) / BLEED_MM;
export const MM_PER_DESIGN_PX = BLEED_MM / BLEED_DIAMETER_PX; // ≈ 0.08407

export const DEFAULT_DPI = 300;

export type PunchMode = 'cut' | 'bleed';

export interface PunchGeometry {
  mode: PunchMode;
  dpi: number;
  /** 输出正方形边长（px） */
  size: number;
  /** 设计图像素 → 输出像素的比例 */
  scale: number;
}

export function mmToPx(mm: number, dpi: number): number {
  return (mm / 25.4) * dpi;
}

/** 输出画布边长：内部裁切 Ø32mm / 内部止血圆 Ø38mm（出血导出请用 template-bleed.ts） */
export function punchSizePx(mode: PunchMode, dpi: number = DEFAULT_DPI): number {
  return Math.round(mmToPx(mode === 'cut' ? CUT_MM : BLEED_MM, dpi));
}

/** 设计图（461px）到输出像素的比例 */
export function designScaleFor(dpi: number = DEFAULT_DPI): number {
  return mmToPx(1, dpi) * MM_PER_DESIGN_PX;
}

export function punchGeometry(mode: PunchMode, dpi: number = DEFAULT_DPI): PunchGeometry {
  return { mode, dpi, size: punchSizePx(mode, dpi), scale: designScaleFor(dpi) };
}

/** 可绘制的目标（浏览器 canvas / OffscreenCanvas / @napi-rs/canvas） */
export interface DrawTarget {
  width: number;
  height: number;
  getContext(type: '2d'): CanvasRenderingContext2D | null;
}

export interface PunchRenderOptions {
  dpi?: number;
  mode?: PunchMode;
  /** 出血版是否填充底色（默认不填，保留设计图四边） */
  background?: string | null;
}

/**
 * 把 461 设计图画到冲压输出画布上（圆心对齐、按物理尺寸缩放）。
 * 调用方负责创建目标画布；本函数只绘制。
 */
export function drawPunch(
  ctx: CanvasRenderingContext2D,
  design: CanvasImageSource,
  options: PunchRenderOptions = {},
): PunchGeometry {
  const dpi = options.dpi ?? DEFAULT_DPI;
  const mode = options.mode ?? 'cut';
  const geo = punchGeometry(mode, dpi);
  const size = geo.size;
  const s = geo.scale;
  const drawSize = DESIGN_SIZE * s;
  const offset = (size - drawSize) / 2;

  ctx.save();
  ctx.clearRect(0, 0, size, size);
  if (mode === 'cut') {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.clip();
  }
  if (options.background) {
    ctx.fillStyle = options.background;
    ctx.fillRect(0, 0, size, size);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(design, offset, offset, drawSize, drawSize);
  ctx.restore();
  return geo;
}
