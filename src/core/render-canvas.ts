/** 把记录渲染成设计画布 / 冲压数据（浏览器与 Node 共用）。 */

import { DESIGN_SIZE, COLOR_HEX } from './design';
import { buildEnemyViewModel } from '../types/enemy/adapter';
import { renderEnemy, type AssetStore } from './renderer';
import { drawPunch, punchGeometry, type PunchMode } from './punch';
import { canvasToJpegDataUrl } from './export-jpeg';
import { PNG_DPI } from './png-dpi';
import { CIRCLE_TEMPLATE, CIRCLE_CUT_CLIP_RADIUS } from './template-bleed';
import type { EnemyRecord } from './types';

export type CanvasFactory = (width: number, height: number) => any;

export const domCanvasFactory: CanvasFactory = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

export interface DesignRender {
  canvas: any;
  warnings: string[];
}

export function renderDesign(
  record: EnemyRecord,
  assets: AssetStore,
  createCanvas: CanvasFactory = domCanvasFactory,
): DesignRender {
  const canvas = createCanvas(DESIGN_SIZE, DESIGN_SIZE);
  const ctx = canvas.getContext('2d');
  const { vm, warnings: adapterWarnings } = buildEnemyViewModel(record);
  if (!ctx) return { canvas, warnings: [...adapterWarnings, '无法获取 2D 上下文'] };
  const { warnings: renderWarnings } = renderEnemy(ctx, vm, assets, { createCanvas });
  return { canvas, warnings: [...adapterWarnings, ...renderWarnings] };
}

export interface PunchRender {
  canvas: any;
  dataUrl: string;
  warnings: string[];
  size: number;
}

export function renderPunch(
  record: EnemyRecord,
  assets: AssetStore,
  options: { mode: PunchMode; dpi: number },
  createCanvas: CanvasFactory = domCanvasFactory,
): PunchRender {
  const design = renderDesign(record, assets, createCanvas);
  const geo = punchGeometry(options.mode, options.dpi);
  const canvas = createCanvas(geo.size, geo.size);
  const ctx = canvas.getContext('2d');
  const warnings = [...design.warnings];
  if (!ctx) {
    return { canvas, dataUrl: '', warnings: [...warnings, '无法获取 2D 上下文'], size: geo.size };
  }
  drawPunch(ctx, design.canvas, { mode: options.mode, dpi: options.dpi });
  const dataUrl = canvasToJpegDataUrl(canvas, undefined, options.dpi);
  return { canvas, dataUrl, warnings, size: geo.size };
}

export interface BleedPageRender {
  canvas: any;
  dataUrl: string;
  warnings: string[];
  width: number;
  height: number;
}

/**
 * 出血页：1791×1199 @300 DPI，只保留敌人底色 + 圆心圆形敌人内容。
 * 不绘制任何模板图层（无标题/步骤/logo/黑圈/品红圈）。
 */
export function renderBleedPage(
  record: EnemyRecord,
  assets: AssetStore,
  createCanvas: CanvasFactory = domCanvasFactory,
): BleedPageRender {
  const design = renderDesign(record, assets, createCanvas);
  const width = CIRCLE_TEMPLATE.width;
  const height = CIRCLE_TEMPLATE.height;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const warnings = [...design.warnings];
  if (!ctx) {
    return { canvas, dataUrl: '', warnings: [...warnings, '无法获取 2D 上下文'], width, height };
  }

  // 残骸：出血页用共享渐变整页背景；其余颜色仍用底色填充
  const pageImage = record.color === 'wreckage' ? assets.get('enemy/wreckage/page.png') : undefined;
  if (pageImage) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(pageImage as never, 0, 0, width, height);
  } else {
    const background = COLOR_HEX[record.color] ?? COLOR_HEX.green;
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(CIRCLE_TEMPLATE.center.x, CIRCLE_TEMPLATE.center.y, CIRCLE_CUT_CLIP_RADIUS, 0, Math.PI * 2);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    design.canvas,
    CIRCLE_TEMPLATE.designOrigin.x,
    CIRCLE_TEMPLATE.designOrigin.y,
    DESIGN_SIZE,
    DESIGN_SIZE,
  );
  ctx.restore();

  return {
    canvas,
    dataUrl: canvasToJpegDataUrl(canvas, undefined, PNG_DPI),
    warnings,
    width,
    height,
  };
}
