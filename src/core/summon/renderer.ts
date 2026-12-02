/**
 * 召唤板块渲染。
 *
 * 导出 = 模板页（3665×2527 @300 DPI，整页原样，不裁剪），
 * 板块图按模板的六边形放在**页面正中**（模板六边形就是居中的），不旋转。
 * 预览把模板页缩到 0.4，可叠加裁切/出血参考线。
 */

import type { SummonTileRecord } from './types';
import {
  SUMMON_HEX,
  SUMMON_PAGE,
  SUMMON_PREVIEW,
  SUMMON_PREVIEW_ROTATION_DEG,
  SUMMON_PREVIEW_SCALE,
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

function drawTile(
  target: any,
  scale: number,
  image: { width: number; height: number },
  art?: { offsetX?: number; offsetY?: number; scale?: number },
  rotationDeg = 0,
): void {
  const ctx = target.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, target.width, target.height);
  const s = scale * (art?.scale ?? 1);
  const width = image.width * s;
  const height = image.height * s;
  const cx = SUMMON_TILE_CENTER.x * scale + (art?.offsetX ?? 0) * scale;
  const cy = SUMMON_TILE_CENTER.y * scale + (art?.offsetY ?? 0) * scale;
  ctx.save();
  ctx.translate(cx, cy);
  if (rotationDeg) ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image as never, -width / 2, -height / 2, width, height);
  ctx.restore();
}

/** 版面导出：模板页 3665×2527，板块居中 */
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
  drawTile(canvas, 1, image, record.art);
  return { canvas, warnings };
}

/** 预览：模板页 ×0.4，可选参考线 */
export function renderSummonPreview(
  record: SummonTileRecord,
  assets: SummonAssetStore,
  createCanvas: CreateCanvas,
  options: { drawGuides?: boolean } = {},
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
  {
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, SUMMON_PREVIEW.width, SUMMON_PREVIEW.height);
    const s = SUMMON_PREVIEW_SCALE * (record.art?.scale ?? 1);
    const width = image.width * s;
    const height = image.height * s;
    ctx.save();
    ctx.translate(SUMMON_PREVIEW.width / 2, SUMMON_PREVIEW.height / 2);
    if (SUMMON_PREVIEW_ROTATION_DEG) ctx.rotate((SUMMON_PREVIEW_ROTATION_DEG * Math.PI) / 180);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      image as never,
      -width / 2 + (record.art?.offsetX ?? 0) * s,
      -height / 2 + (record.art?.offsetY ?? 0) * s,
      width,
      height,
    );
    ctx.restore();
  }

  if (options.drawGuides) {
    // 预览是转过的正向（尖顶）：参考线也按尖顶画，尺寸取六边形旋转 30° 后的包围盒
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    const cx = SUMMON_PREVIEW.width / 2;
    const cy = SUMMON_PREVIEW.height / 2;
    const strokePointy = (widthPx: number, heightPx: number, color: string, dash: number[]) => {
      const w = widthPx * SUMMON_PREVIEW_SCALE; // 对边距（宽）
      const h = heightPx * SUMMON_PREVIEW_SCALE; // 对角距（高）
      const hex: [number, number][] = [
        [cx, cy - h / 2],
        [cx + w / 2, cy - h / 4],
        [cx + w / 2, cy + h / 4],
        [cx, cy + h / 2],
        [cx - w / 2, cy + h / 4],
        [cx - w / 2, cy - h / 4],
      ];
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
    // 模板六边形是平顶的；预览转了 30°，包围盒宽高互换
    strokePointy(SUMMON_HEX.bleedHeight, SUMMON_HEX.bleedWidth, 'rgba(255, 0, 200, 0.85)', [10, 6]);
    strokePointy(SUMMON_HEX.cutHeight, SUMMON_HEX.cutWidth, 'rgba(255, 60, 60, 0.9)', [8, 5]);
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
