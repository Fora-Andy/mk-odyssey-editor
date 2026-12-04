/**
 * 召唤板块渲染（组合式）。
 *
 * 设计画布 = 正向尖顶六边形（596×682）+ 4px 边距；**所有内容都裁在出血六边形内**。
 * 组成顺序：1 地形 → 2 上方两边的召唤标记 → 3 地点 + 左右墙 → 4 左下/右下墙 → 5 地点特性。
 * 边规则：右、右下、左下、左四条边只放墙；左上、右上两条边只放蓝1/绿1/棕1 召唤标记。
 * 导出：把六边形区域转 +30° 变成模板的平顶六边形（682×596），居中放进模板页 3665×2527。
 */

import type { SummonTileRecord } from './types';
import { SUMMON_HEX, SUMMON_PAGE, SUMMON_PREVIEW_ROTATION_DEG } from './template';
import { fallbackLocationScale, locationPlacement, locationPlacementAsset } from './location-layout';
import {
  MARKER_ASSET,
  TERRAIN_ASSET,
  TRAIT_ASSET,
  cityWallPlacement,
  edgeKind,
  elementWallPlacement,
  isSummonMarkerId,
  locationAsset,
  normalizeWallId,
  terrainPlacement,
  traitPlacement,
  type MarkerId,
} from './elements';

export interface SummonAssetStore {
  get(path: string): unknown;
}

type CreateCanvas = (w: number, h: number) => any;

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

const CX = DESIGN.width / 2;
const CY = DESIGN.height / 2;
/** 对边距的一半（圆心到边的距离） */
const APOTHEM = HEX_SIZE.width / 2;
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

/** 裁切参考线：与作者 PSD 基底一致的内圈尖顶六边形，只用于预览。 */
function cutHexPoints(): [number, number][] {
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

  // 1 地形：作者 PSD「地形」组图层原样 1:1 摆放，只按出血六边形裁剪（禁止再次缩放/对齐）
  const terrainId = record.terrain ?? 'plain';
  const terrainPlacementInfo = terrainPlacement(terrainId);
  const terrain = assets.get(TERRAIN_ASSET[terrainId as keyof typeof TERRAIN_ASSET] ?? TERRAIN_ASSET.plain) as
    | { width: number; height: number }
    | undefined;
  if (terrain) {
    if (terrainPlacementInfo) {
      drawTransform(
        ctx,
        terrain,
        terrainPlacementInfo.x,
        terrainPlacementInfo.y,
        terrain.width * (terrainPlacementInfo.scale ?? 1),
        terrain.height * (terrainPlacementInfo.scale ?? 1),
        terrainPlacementInfo.rotate ?? 0,
      );
    } else {
      // 没有作者数据时才兜底 cover 贴合，保证六边形不露白边
      warnings.push(`地形「${terrainId}」没有作者摆放数据，按覆盖贴合占位`);
      const scale = Math.max(HEX_SIZE.width / terrain.width, HEX_SIZE.height / terrain.height);
      drawTransform(ctx, terrain, CX, CY, terrain.width * scale, terrain.height * scale);
    }
  } else {
    warnings.push('缺少地形素材');
    ctx.fillStyle = '#7d8f4a';
    ctx.fillRect(0, 0, DESIGN.width, DESIGN.height);
  }

  // 2 上方两边：只放召唤标记（蓝1/绿1/棕1），画在地点与墙的下层。
  const drawEdge = (index: number) => {
    const edge = record.edges?.[index];
    if (!edge) return;
    const kind = edgeKind(index);
    if (edge.wall) {
      const wallId = normalizeWallId(edge.wall);
      const placement = wallId
        ? wallId === 'wall' ? cityWallPlacement(index) : elementWallPlacement(wallId, index)
        : undefined;
      if (!wallId || kind !== 'wall' || !placement) {
        warnings.push(`不支持的墙或边：${edge.wall} / ${index}`);
      } else {
        const wall = assets.get(placement.asset) as { width: number; height: number } | undefined;
        if (!wall) warnings.push(`缺少墙素材：${edge.wall}`);
        else {
          // 城墙和元素墙均使用作者 PSD 原图、原始尺寸与坐标，禁止再次缩放、旋转或镜像。
          drawTransform(ctx, wall, placement.x, placement.y, wall.width, wall.height);
        }
      }
    }
    if (edge.marker) {
      if (kind !== 'summon' || !isSummonMarkerId(edge.marker)) {
        warnings.push(`不支持的召唤标记或边：${edge.marker} / ${index}`);
      } else {
        const marker = assets.get(MARKER_ASSET[edge.marker as MarkerId]) as
          | { width: number; height: number }
          | undefined;
        if (!marker) warnings.push(`缺少标记素材：${edge.marker}`);
        else {
          const rect = markerDrawRect(index, marker.width, marker.height);
          drawTransform(ctx, marker, rect.x, rect.y, rect.width, rect.height, rect.rotate);
        }
      }
    }
  };

  drawEdge(5);
  drawEdge(4);

  // 3 地点 + 左右墙
  if (record.location) {
    const placement = locationPlacement(record.location);
    const assetPath = locationPlacementAsset(record.location, locationAsset(record.location));
    const loc = assets.get(assetPath) as { width: number; height: number } | undefined;
    if (!loc) warnings.push(`缺少地点素材：${record.location}`);
    else {
      // 地点只认作者最终 PSD 的「地点」组：图层原图 1:1，x/y 直接取图层边界中心。
      // 禁止换回物料 PNG 后重新适配或反推缩放；locationOffset 仅是单张记录的显式微调。
      const offset = record.locationOffset ?? {};
      if (!placement) warnings.push(`地点「${record.location}」没有作者摆放数据，按居中占位`);
      const scale = (placement?.scale ?? fallbackLocationScale(loc, HEX_SIZE)) * (offset.scale ?? 1);
      drawTransform(
        ctx,
        loc,
        (placement?.x ?? CX) + (offset.dx ?? 0),
        (placement?.y ?? CY) + (offset.dy ?? 0),
        loc.width * scale,
        loc.height * scale,
        placement?.rotate ?? 0,
      );
    }
  }
  drawEdge(0);
  drawEdge(3);

  // 4 左下 / 右下墙
  drawEdge(1);
  drawEdge(2);

  // 5 地点特性：完整使用作者 PSD「能力」组的原始像素、尺寸和中心坐标，不做二次变换。
  const trait = record.traits?.ambush ? 'ambush' : record.traits?.pursuit ? 'pursuit' : null;
  if (trait) {
    const placement = traitPlacement(trait);
    const img = assets.get(TRAIT_ASSET[trait]) as { width: number; height: number } | undefined;
    if (!img) warnings.push('缺少特性素材');
    else {
      drawTransform(ctx, img, placement.x, placement.y, img.width, img.height);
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
