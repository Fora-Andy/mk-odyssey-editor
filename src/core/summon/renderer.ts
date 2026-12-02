/**
 * 召唤板块渲染。
 *
 * 版面 = 整张版面（3226×2435 @300 DPI），板块按作者 PSD 里的位置摆放，**不裁剪**。
 * 预览把版面按 0.5 缩放显示，可叠加模板裁切/出血参考线。
 * 「裁切导出」只是从版面里按模板六边形裁一个小图，供对照用，不影响版面导出。
 */

import type { SummonTileRecord } from './types';
import {
  SUMMON_HEX,
  SUMMON_PAGE,
  SUMMON_PREVIEW,
  SUMMON_PREVIEW_SCALE,
  SUMMON_TEMPLATE_LINES,
  SUMMON_TILE_CENTER,
} from './template';

export interface SummonAssetStore {
  get(path: string): unknown;
}

type CreateCanvas = (w: number, h: number) => any;

/** 平顶六边形顶点（宽 × 高的包围盒内） */
export function hexagonPoints(width: number, height: number): [number, number][] {
  return [
    [width * 0.25, 0],
    [width * 0.75, 0],
    [width, height * 0.5],
    [width * 0.75, height],
    [width * 0.25, height],
    [0, height * 0.5],
  ];
}

function drawPage(
  target: any,
  scale: number,
  image: { width: number; height: number },
  art?: { offsetX?: number; offsetY?: number; scale?: number },
): void {
  const ctx = target.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, target.width, target.height);
  const s = scale * (art?.scale ?? 1);
  const width = image.width * s;
  const height = image.height * s;
  const x = (target.width - width) / 2 + (art?.offsetX ?? 0) * scale;
  const y = (target.height - height) / 2 + (art?.offsetY ?? 0) * scale;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image as never, x, y, width, height);
}

/** 版面导出：整页 3226×2435，板块按原位置，不裁剪不旋转 */
export function renderSummonExport(
  record: SummonTileRecord,
  assets: SummonAssetStore,
  createCanvas: CreateCanvas,
): { canvas: any; warnings: string[] } {
  const warnings: string[] = [];
  const canvas = createCanvas(SUMMON_PAGE.width, SUMMON_PAGE.height);
  const image = record.art?.assetId
    ? (assets.get(record.art.assetId) as { width: number; height: number } | undefined)
    : undefined;
  if (!image) {
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, SUMMON_PAGE.width, SUMMON_PAGE.height);
    warnings.push('缺少板块素材');
    return { canvas, warnings };
  }
  drawPage(canvas, 1, image, record.art);
  return { canvas, warnings };
}

/** 预览：版面缩放 0.5，可选参考线（裁切红虚线 / 出血洋红虚线） */
export function renderSummonPreview(
  record: SummonTileRecord,
  assets: SummonAssetStore,
  createCanvas: CreateCanvas,
  options: { drawGuides?: boolean; overlayTemplate?: boolean } = {},
): { canvas: any; warnings: string[] } {
  const warnings: string[] = [];
  const canvas = createCanvas(SUMMON_PREVIEW.width, SUMMON_PREVIEW.height);
  const image = record.art?.assetId
    ? (assets.get(record.art.assetId) as { width: number; height: number } | undefined)
    : undefined;
  if (!image) {
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, SUMMON_PREVIEW.width, SUMMON_PREVIEW.height);
    warnings.push('缺少板块素材');
    return { canvas, warnings };
  }
  drawPage(canvas, SUMMON_PREVIEW_SCALE, image, record.art);

  if (options.drawGuides) {
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    const cx = SUMMON_TILE_CENTER.x * SUMMON_PREVIEW_SCALE;
    const cy = SUMMON_TILE_CENTER.y * SUMMON_PREVIEW_SCALE;
    const strokeHex = (width: number, height: number, color: string, dash: number[]) => {
      const w = width * SUMMON_PREVIEW_SCALE;
      const h = height * SUMMON_PREVIEW_SCALE;
      const points: [number, number][] = [
        [cx + w * 0.25, cy - h * 0.5],
        [cx + w * 0.75, cy - h * 0.5],
        [cx + w * 0.5, cy - h * 0.5],
      ];
      // 平顶六边形：左右两个尖角 + 上下平边
      const hex: [number, number][] = [
        [cx - w / 2, cy],
        [cx - w / 4, cy - h / 2],
        [cx + w / 4, cy - h / 2],
        [cx + w / 2, cy],
        [cx + w / 4, cy + h / 2],
        [cx - w / 4, cy + h / 2],
      ];
      void points;
      ctx.save();
      ctx.beginPath();
      hex.forEach(([x, y], index) => {
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.setLineDash(dash);
      ctx.stroke();
      ctx.restore();
    };
    strokeHex(SUMMON_HEX.bleedWidth, SUMMON_HEX.bleedHeight, 'rgba(255, 0, 200, 0.85)', [10, 6]);
    strokeHex(SUMMON_HEX.cutWidth, SUMMON_HEX.cutHeight, 'rgba(255, 60, 60, 0.9)', [8, 5]);
  }

  if (options.overlayTemplate) {
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    const tpl = assets.get(SUMMON_TEMPLATE_LINES.asset) as { width: number; height: number } | undefined;
    if (!tpl) warnings.push('缺少模板线层');
    else {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        tpl as never,
        SUMMON_TEMPLATE_LINES.offsetX * SUMMON_PREVIEW_SCALE,
        SUMMON_TEMPLATE_LINES.offsetY * SUMMON_PREVIEW_SCALE,
        SUMMON_TEMPLATE_LINES.width * SUMMON_PREVIEW_SCALE,
        SUMMON_TEMPLATE_LINES.height * SUMMON_PREVIEW_SCALE,
      );
      ctx.restore();
    }
  }

  return { canvas, warnings };
}

/** 对照用：从版面里按模板裁切六边形裁一张小图（不改版面） */
export function renderSummonCut(
  record: SummonTileRecord,
  assets: SummonAssetStore,
  createCanvas: CreateCanvas,
): { canvas: any; warnings: string[] } {
  const { canvas: page, warnings } = renderSummonExport(record, assets, createCanvas);
  const canvas = createCanvas(SUMMON_HEX.cutWidth, SUMMON_HEX.cutHeight);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.drawImage(
    page,
    Math.round(SUMMON_TILE_CENTER.x - SUMMON_HEX.cutWidth / 2),
    Math.round(SUMMON_TILE_CENTER.y - SUMMON_HEX.cutHeight / 2),
    SUMMON_HEX.cutWidth,
    SUMMON_HEX.cutHeight,
    0,
    0,
    SUMMON_HEX.cutWidth,
    SUMMON_HEX.cutHeight,
  );
  return { canvas, warnings };
}
