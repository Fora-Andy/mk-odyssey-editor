/**
 * 召唤板块渲染（组合式）。
 *
 * 设计画布 = 正向尖顶六边形（596×682）+ 4px 边距；**所有内容都裁在出血六边形内**。
 * 组成顺序（作者规定）：
 *   1 地形 → 2 左上/右上墙 → 3 地点 + 左右墙 → 4 左下/右下墙 → 5 地点特性（伏击 / 追击，二选一，正下方）
 * 导出：把六边形区域转 +30° 变成模板的平顶六边形（682×596），居中放进模板页 3665×2527。
 */

import type { SummonTileRecord } from './types';
import { SUMMON_HEX, SUMMON_PAGE, SUMMON_PREVIEW_ROTATION_DEG } from './template';
import { LOCATION_OVERRIDES, locationMetric } from '../../data/summon-locations';
import {
  MARKER_ASSET,
  TERRAIN_ASSET,
  TRAIT_ASSET,
  WALL_ASSET,
  locationAsset,
} from './elements';

export interface SummonAssetStore {
  get(path: string): unknown;
}

type CreateCanvas = (w: number, h: number) => any;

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

const CX = DESIGN.width / 2;
const CY = DESIGN.height / 2;
/** 对边距的一半（圆心到边的距离） */
const APOTHEM = HEX_SIZE.width / 2;
/** 六边形边长 */
const EDGE_LEN = HEX_SIZE.width / Math.sqrt(3);

/** 每条边的外法线角度（度，屏幕坐标：0=右，顺时针） */
export const EDGE_ANGLES = [0, 60, 120, 180, 240, 300];

/** 尖顶六边形的 6 个顶点（相对中心） */
function hexPoints(): [number, number][] {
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

/** 把画布裁剪到出血六边形 */
function clipToHex(ctx: CanvasRenderingContext2D): void {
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

function drawTransform(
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

/**
 * 城墙：左右用「城墙竖」，四个斜边用「城墙」。
 * 左下 / 右上同一张（不镜像），左上 / 右下镜像。
 * 返回素材、旋转、镜像和沿法线内缩量（保证墙整体落在出血线内）。
 */
function wallRule(wallId: string, edge: number) {
  const vertical = edge === 0 || edge === 3;
  if (wallId === 'wall') {
    const mirror = vertical ? edge === 0 : edge === 1 || edge === 4;
    return vertical
      ? {
          asset: 'summon/walls/city_vert.png',
          scale: 0.98,
          rotation: mirror ? 90 + 54.7 : 90 - 54.7,
          mirror,
          inset: 96,
        }
      : {
          asset: 'summon/walls/city_diag.png',
          scale: 0.78,
          rotation: edge === 2 || edge === 5 ? 87.7 : -87.7,
          mirror,
          inset: 100,
        };
  }
  return undefined;
}

/** 画设计画布：地形 + 墙 + 地点 + 特性，全部裁在出血六边形内 */
export function renderSummonDesign(
  record: SummonTileRecord,
  assets: SummonAssetStore,
  createCanvas: CreateCanvas,
): { canvas: any; warnings: string[] } {
  const warnings: string[] = [];
  const canvas = createCanvas(DESIGN.width, DESIGN.height);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, DESIGN.width, DESIGN.height);
  ctx.save();
  clipToHex(ctx);

  // 1 地形：按六边形铺满（同一比例，不拉伸）
  const terrainId = record.terrain ?? 'plain';
  const terrain = assets.get(TERRAIN_ASSET[terrainId as keyof typeof TERRAIN_ASSET] ?? TERRAIN_ASSET.plain) as
    | { width: number; height: number }
    | undefined;
  if (terrain) {
    // cover：保证六边形完全铺满（宽高任一不足都会露出白边）
    const scale = Math.max(HEX_SIZE.width / terrain.width, HEX_SIZE.height / terrain.height);
    drawTransform(ctx, terrain, CX, CY, terrain.width * scale, terrain.height * scale);
  } else {
    warnings.push('缺少地形素材');
    ctx.fillStyle = '#7d8f4a';
    ctx.fillRect(0, 0, DESIGN.width, DESIGN.height);
  }

  // 2 左上 / 右上墙
  const drawEdge = (index: number) => {
    const edge = record.edges?.[index];
    if (!edge) return;
    const mid = edgeMidpoint(index);
    const rad = (EDGE_ANGLES[index] * Math.PI) / 180;
    if (edge.wall) {
      const rule = wallRule(edge.wall, index);
      const asset = rule?.asset ?? WALL_ASSET[edge.wall as keyof typeof WALL_ASSET];
      const wall = assets.get(asset) as { width: number; height: number } | undefined;
      if (!wall) warnings.push(`缺少墙素材：${edge.wall}`);
      else {
        const scale = rule ? rule.scale : (EDGE_LEN / Math.max(wall.width, wall.height)) * 1.0;
        const rotation = rule ? rule.rotation : EDGE_ANGLES[index] + 90;
        const inset = rule?.inset ?? 90;
        // 从边中点沿法线往里收，保证不超出血线
        drawTransform(
          ctx,
          wall,
          mid.x - Math.cos(rad) * inset,
          mid.y - Math.sin(rad) * inset,
          wall.width * scale,
          wall.height * scale,
          rotation,
          rule?.mirror ?? false,
        );
      }
    }
    if (edge.marker) {
      const marker = assets.get(MARKER_ASSET[edge.marker as keyof typeof MARKER_ASSET]) as
        | { width: number; height: number }
        | undefined;
      if (!marker) warnings.push(`缺少标记素材：${edge.marker}`);
      else {
        const scale = (HEX_SIZE.width * 0.1) / marker.width;
        const inset = 48;
        drawTransform(
          ctx,
          marker,
          mid.x - Math.cos(rad) * inset,
          mid.y - Math.sin(rad) * inset,
          marker.width * scale,
          marker.height * scale,
          EDGE_ANGLES[index] + 90,
        );
      }
    }
  };

  drawEdge(5);
  drawEdge(4);

  // 3 地点 + 左右墙
  if (record.location) {
    const loc = assets.get(locationAsset(record.location)) as { width: number; height: number } | undefined;
    if (!loc) warnings.push(`缺少地点素材：${record.location}`);
    else {
      // 每个地点单独定位：默认把「视觉重心」放在六边形正中；
      // 内容尺寸按可见区域收进六边形（宽 62%、高 72% 上限），
      // 需要逐格微调时在 LOCATION_OVERRIDES 里给 dx/dy/scale。
      const metric = locationMetric(record.location) ?? {
        w: loc.width,
        h: loc.height,
        bw: loc.width,
        bh: loc.height,
        cx: loc.width / 2,
        cy: loc.height / 2,
      };
      const override = { ...(LOCATION_OVERRIDES[record.location] ?? {}), ...(record.locationOffset ?? {}) };
      // 原版地形图是「裁切线以内」的画面，所以按裁切面积算大小（524/596 ≈ 0.879）
      const CUT_RATIO = 524 / HEX_SIZE.width;
      const fit = Math.min(
        (HEX_SIZE.width * 0.47 * CUT_RATIO) / metric.bw,
        (HEX_SIZE.height * 0.56 * CUT_RATIO) / metric.bh,
      );
      const scale = fit * (override.scale ?? 1);
      const w = metric.w * scale;
      const h = metric.h * scale;
      const rotation = override.rotate ?? 0;
      let x: number;
      let y: number;
      if (override.anchor && override.anchorTarget === 'topVertex') {
        // drawTransform 绕图片中心旋转；反推图片中心，让旋转后的素材锚点精确落在正上顶点。
        const rad = (rotation * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const localX = (override.anchor.x - metric.w / 2) * scale;
        const localY = (override.anchor.y - metric.h / 2) * scale;
        const rotatedX = localX * cos - localY * sin;
        const rotatedY = localX * sin + localY * cos;
        x = CX + (override.dx ?? 0) - rotatedX;
        y = CY - HEX_SIZE.height / 2 + (override.dy ?? 0) - rotatedY;
      } else {
        // 默认让视觉重心落在中心。
        x = CX + (override.dx ?? 0) - metric.cx * scale + w / 2;
        y = CY + (override.dy ?? 0) - metric.cy * scale + h / 2;
      }
      drawTransform(ctx, loc, x, y, w, h, rotation);
    }
  }
  drawEdge(0);
  drawEdge(3);

  // 4 左下 / 右下墙
  drawEdge(1);
  drawEdge(2);

  // 5 地点特性：伏击 / 追击 二选一，固定在正下方
  const trait = record.traits?.ambush ? 'ambush' : record.traits?.pursuit ? 'pursuit' : null;
  if (trait) {
    const img = assets.get(TRAIT_ASSET[trait]) as { width: number; height: number } | undefined;
    if (!img) warnings.push('缺少特性素材');
    else {
      const h = HEX_SIZE.height * 0.11;
      const w = (img.width * h) / img.height;
      drawTransform(ctx, img, CX, CY + HEX_SIZE.height * 0.3, w, h);
    }
  }

  ctx.restore();
  return { canvas, warnings };
}

function legacyArt(record: SummonTileRecord, assets: SummonAssetStore) {
  return record.art?.assetId ? (assets.get(record.art.assetId) as { width: number; height: number } | undefined) : undefined;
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

  const legacy = legacyArt(record, assets);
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
  const legacy = legacyArt(record, assets);
  if (legacy) {
    const canvas = createCanvas(DESIGN.width, DESIGN.height);
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, DESIGN.width, DESIGN.height);
    const scale = Math.min(DESIGN.width / legacy.width, DESIGN.height / legacy.height);
    ctx.drawImage(legacy as never, CX - (legacy.width * scale) / 2, CY - (legacy.height * scale) / 2, legacy.width * scale, legacy.height * scale);
    return { canvas, warnings: [] };
  }
  const { canvas, warnings } = renderSummonDesign(record, assets, createCanvas);
  if (options.drawGuides) {
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.save();
    ctx.beginPath();
    hexPoints().forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255, 0, 200, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 6]);
    ctx.stroke();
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
