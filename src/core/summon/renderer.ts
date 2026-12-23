/**
 * 召唤板块渲染（组合式）。
 *
 * 设计画布 = 正向尖顶六边形（596×682）+ 4px 边距；**所有内容都裁在出血六边形内**。
 * 组成顺序：1 地形 → 2 上方两边的召唤标记 → 3 地点 + 左右墙 → 4 左下/右下墙 → 5 地点特性。
 * 边规则：右、右下、左下、左四条边只放墙；左上、右上两条边只放蓝1/绿1/棕1 召唤标记。
 * 导出：把六边形区域转 +30° 变成模板的平顶六边形（682×596），居中放进模板页 3665×2527。
 *
 * 元素选择 / 坐标 / 尺寸 / 旋转 / 顺序的唯一来源是 `layers.ts` 的 `summonLayerSpecs`；
 * 本文件只负责「遍历清单并用 Canvas 画出来」，PSD 导出遍历同一份清单。
 */

import type { SummonTileRecord } from './types';
import { SUMMON_HEX, SUMMON_PAGE, SUMMON_PREVIEW_ROTATION_DEG } from './template';
import {
  CX,
  CY,
  DESIGN,
  DESIGN_MARGIN,
  HEX_SIZE,
  clipToHex,
  cutHexPoints,
  drawTransform,
  hexPoints,
} from './geometry';
import { legacyArtImage, summonLayerSpecs, type SummonAssetStore } from './layers';

export type { SummonAssetStore } from './layers';
export {
  CUT_APOTHEM,
  DESIGN,
  DESIGN_MARGIN,
  EDGE_ANGLES,
  HEX_SIZE,
  MARKER_TRIM_MARGIN,
  edgeMidpoint,
  markerDrawRect,
} from './geometry';

type CreateCanvas = (w: number, h: number) => any;

/**
 * 画设计画布：按共享图层清单从底到顶绘制，全部裁在出血六边形内。
 *
 * 标记层为了抵消导出整页的 +30°，在图层清单里预转了 -30°；编辑器预览（尖顶、未做整页旋转）
 * 需要把标记再改回正立，所以传入 `uprightMarkers: true`。整页 / PSD 导出不传，保留预转角。
 */
export function renderSummonDesign(
  record: SummonTileRecord,
  assets: SummonAssetStore,
  createCanvas: CreateCanvas,
  options: { uprightMarkers?: boolean } = {},
): { canvas: any; warnings: string[] } {
  const { layers, warnings } = summonLayerSpecs(record, assets);
  const canvas = createCanvas(DESIGN.width, DESIGN.height);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, DESIGN.width, DESIGN.height);
  ctx.save();
  clipToHex(ctx);
  for (const layer of layers) {
    if (layer.fill) {
      // 只有缺地形素材时才会出现：编辑器用纯色底占位（PSD 导出遇到它会中止）
      ctx.fillStyle = layer.fill;
      ctx.fillRect(0, 0, DESIGN.width, DESIGN.height);
    } else if (layer.image) {
      drawTransform(
        ctx,
        layer.image,
        layer.x,
        layer.y,
        layer.width,
        layer.height,
        options.uprightMarkers && layer.group === 'marker' ? 0 : layer.rotationDeg,
        layer.mirror,
      );
    }
  }
  ctx.restore();
  return { canvas, warnings };
}

/** 模板页导出：设计画布 → 转 +30° → 居中放进模板页 */
export function renderSummonExport(
  record: SummonTileRecord,
  assets: SummonAssetStore,
  createCanvas: CreateCanvas,
): { canvas: any; warnings: string[] } {
  const canvas = createCanvas(SUMMON_PAGE.width, SUMMON_PAGE.height);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, SUMMON_PAGE.width, SUMMON_PAGE.height);

  const legacy = legacyArtImage(record, assets);
  if (legacy) {
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(legacy as never, SUMMON_PAGE.width / 2 - legacy.width / 2, SUMMON_PAGE.height / 2 - legacy.height / 2, legacy.width, legacy.height);
    return { canvas, warnings: [] };
  }
  const composed = renderSummonDesign(record, assets, createCanvas);
  const warnings = [...composed.warnings];
  const cx = SUMMON_PAGE.width / 2;
  const cy = SUMMON_PAGE.height / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(((SUMMON_PREVIEW_ROTATION_DEG >= 0 ? 30 : -30) * Math.PI) / 180);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    composed.canvas,
    DESIGN_MARGIN,
    DESIGN_MARGIN,
    HEX_SIZE.width,
    HEX_SIZE.height,
    -HEX_SIZE.width / 2,
    -HEX_SIZE.height / 2,
    HEX_SIZE.width,
    HEX_SIZE.height,
  );
  ctx.restore();
  return { canvas, warnings };
}

/** 预览：设计画布本身（正向尖顶），可带参考线 */
export function renderSummonPreview(
  record: SummonTileRecord,
  assets: SummonAssetStore,
  createCanvas: CreateCanvas,
  options: { drawGuides?: boolean } = {},
): { canvas: any; warnings: string[] } {
  const legacy = legacyArtImage(record, assets);
  if (legacy) {
    const canvas = createCanvas(DESIGN.width, DESIGN.height);
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, DESIGN.width, DESIGN.height);
    const scale = Math.min(DESIGN.width / legacy.width, DESIGN.height / legacy.height);
    ctx.drawImage(legacy as never, CX - (legacy.width * scale) / 2, CY - (legacy.height * scale) / 2, legacy.width * scale, legacy.height * scale);
    return { canvas, warnings: [] };
  }
  const { canvas, warnings } = renderSummonDesign(record, assets, createCanvas, {
    uprightMarkers: true,
  });
  if (options.drawGuides) {
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.save();
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 6]);
    const strokeGuide = (points: [number, number][], color: string) => {
      ctx.beginPath();
      points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
      ctx.strokeStyle = color;
      ctx.stroke();
    };
    // 外圈品红 = 出血；内圈青色 = 裁切。仅预览可见，不进入导出。
    strokeGuide(hexPoints(), 'rgba(255, 0, 200, 0.9)');
    strokeGuide(cutHexPoints(), 'rgba(0, 229, 255, 0.95)');
    ctx.restore();
  }
  return { canvas, warnings };
}

/** 对照用：按模板裁切六边形取一块 */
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
    Math.round(SUMMON_PAGE.width / 2 - SUMMON_HEX.cutWidth / 2),
    Math.round(SUMMON_PAGE.height / 2 - SUMMON_HEX.cutHeight / 2),
    SUMMON_HEX.cutWidth,
    SUMMON_HEX.cutHeight,
    0,
    0,
    SUMMON_HEX.cutWidth,
    SUMMON_HEX.cutHeight,
  );
  return { canvas, warnings };
}
