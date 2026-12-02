/**
 * 召唤板块渲染。
 *
 * 版面关系（实测模板）：
 *  - 印刷模板（模板.pdf / 模板.psd）里的六角格是「平顶」；作者 PSD 里的板块图就是按这个方向画的。
 *  - 出图时按模板把内容旋转 60°（作者说明：导出模板因角度限制会旋转 60°），
 *    预览默认给用户「正向」的样子（不旋转），可切换成「模板方向」核对。
 */

import type { SummonTileRecord } from './types';
import {
  SUMMON_CUT_RECT,
  SUMMON_EXPORT,
  SUMMON_PREVIEW,
  SUMMON_PREVIEW_ROTATION_DEG,
  SUMMON_ROTATION_DEG,
} from './template';

export interface SummonAssetStore {
  get(path: string): unknown;
}

type CreateCanvas = (w: number, h: number) => any;

/** 平顶六边形的 6 个顶点（在宽度 × 高度的包围盒内） */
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

function rotationFor(record: SummonTileRecord): number {
  return record.rotation ?? SUMMON_ROTATION_DEG;
}

function drawTile(
  target: any,
  image: { width: number; height: number },
  rotationDeg: number,
  art?: { offsetX?: number; offsetY?: number; scale?: number },
): any {
  const canvasWidth = target.width as number;
  const canvasHeight = target.height as number;
  const ctx = target.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = '#F2E6C8';
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  const cover = Math.max(SUMMON_EXPORT.width / image.width, SUMMON_EXPORT.height / image.height) * (art?.scale ?? 1);
  const width = image.width * cover;
  const height = image.height * cover;
  ctx.save();
  ctx.translate(canvasWidth / 2, canvasHeight / 2);
  if (rotationDeg) ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    image as never,
    -width / 2 + (art?.offsetX ?? 0),
    -height / 2 + (art?.offsetY ?? 0),
    width,
    height,
  );
  ctx.restore();
  return target;
}

/** 导出画布：676×593（平顶出血），内容按模板旋转 60° */
export function renderSummonExport(
  record: SummonTileRecord,
  assets: SummonAssetStore,
  createCanvas: CreateCanvas,
): { canvas: any; warnings: string[] } {
  const warnings: string[] = [];
  const canvas = createCanvas(SUMMON_EXPORT.width, SUMMON_EXPORT.height);
  const image = record.art?.assetId
    ? (assets.get(record.art.assetId) as { width: number; height: number } | undefined)
    : undefined;
  if (!image) {
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.fillStyle = '#F2E6C8';
    ctx.fillRect(0, 0, SUMMON_EXPORT.width, SUMMON_EXPORT.height);
    warnings.push('缺少板块素材');
    return { canvas, warnings };
  }
  drawTile(canvas, image, rotationFor(record), record.art);
  return { canvas, warnings };
}

/** 预览：默认正向（不旋转）；showTemplate 时显示模板方向（旋转 60°） */
export function renderSummonPreview(
  record: SummonTileRecord,
  assets: SummonAssetStore,
  createCanvas: CreateCanvas,
  options: { drawGuides?: boolean; showTemplate?: boolean } = {},
): { canvas: any; warnings: string[]; rotation: number } {
  const warnings: string[] = [];
  const rotation = options.showTemplate ? rotationFor(record) : SUMMON_PREVIEW_ROTATION_DEG;
  const canvas = createCanvas(SUMMON_PREVIEW.width, SUMMON_PREVIEW.height);
  const image = record.art?.assetId
    ? (assets.get(record.art.assetId) as { width: number; height: number } | undefined)
    : undefined;
  if (!image) {
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.fillStyle = '#F2E6C8';
    ctx.fillRect(0, 0, SUMMON_PREVIEW.width, SUMMON_PREVIEW.height);
    warnings.push('缺少板块素材');
    return { canvas, warnings, rotation };
  }
  drawTile(canvas, image, rotation, record.art);

  if (options.drawGuides) {
    // 正向（尖顶）：顶点在上下，两侧是竖边
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    const w = SUMMON_PREVIEW.width;
    const h = SUMMON_PREVIEW.height;
    const strokePointy = (width: number, height: number, color: string, dash: number[]) => {
      const cx = w / 2;
      const cy = h / 2;
      const points: [number, number][] = [
        [cx, cy - height / 2],
        [cx + width / 2, cy - height / 4],
        [cx + width / 2, cy + height / 4],
        [cx, cy + height / 2],
        [cx - width / 2, cy + height / 4],
        [cx - width / 2, cy - height / 4],
      ];
      ctx.save();
      ctx.beginPath();
      points.forEach(([x, y], index) => {
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.setLineDash(dash);
      ctx.stroke();
      ctx.restore();
    };
    strokePointy(w, h, 'rgba(255, 0, 200, 0.8)', [12, 8]);
    strokePointy(SUMMON_CUT_RECT.height, SUMMON_CUT_RECT.width, 'rgba(255, 60, 60, 0.9)', [10, 7]);
  }

  return { canvas, warnings, rotation };
}

/** 成品（裁切）：从出血图里裁出裁切六边形的包围盒 */
export function renderSummonCut(
  record: SummonTileRecord,
  assets: SummonAssetStore,
  createCanvas: CreateCanvas,
): { canvas: any; warnings: string[] } {
  const { canvas: bleed, warnings } = renderSummonExport(record, assets, createCanvas);
  const canvas = createCanvas(SUMMON_EXPORT.cutWidth, SUMMON_EXPORT.cutHeight);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.drawImage(bleed, -SUMMON_CUT_RECT.x, -SUMMON_CUT_RECT.y);
  return { canvas, warnings };
}
