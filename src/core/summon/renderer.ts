/**
 * 召唤板块渲染（组合式）。
 *
 * 设计画布 = 正向（尖顶）六边形：596 × 682 px（= 模板出血六边形转 30° 后的尺寸）。
 * 组成：地形底 → 地点图标 → 6 条边上的墙/召唤标记 → 地点特性（伏击/追击）。
 * 导出：把设计画布转 +30° 变成模板的平顶六边形（682×596），居中放进模板页 3665×2527。
 */

import type { SummonTileRecord } from './types';
import {
  SUMMON_HEX,
  SUMMON_PAGE,
  SUMMON_PREVIEW_ROTATION_DEG,
} from './template';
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

/** 六边形（正向尖顶）的尺寸 */
export const HEX_SIZE = {
  width: SUMMON_HEX.bleedHeight, // 596
  height: SUMMON_HEX.bleedWidth, // 682
} as const;

/** 设计画布 = 六边形 + 四周留白，避免墙/标记被画布裁掉 */
export const DESIGN_MARGIN = 96;
export const DESIGN = {
  width: HEX_SIZE.width + DESIGN_MARGIN * 2,
  height: HEX_SIZE.height + DESIGN_MARGIN * 2,
} as const;

/** 六边形对边距的一半（apothem） */
const APOTHEM = HEX_SIZE.width / 2;

/** 每条边的外法线角度（度，屏幕坐标：0=右，顺时针） */
export const EDGE_ANGLES = [0, 60, 120, 180, 240, 300];

/** 墙素材本身的长轴角度（度），用于贴到任意边 */
const WALL_BASE_ANGLE: Record<string, number> = {
  wall: 54.7,
  ice: 0,
  fire_vert: 60,
  fire_diag: 0,
  wind_vert: 90,
  wind_diag: 0,
};

/** 六边形边长（尖顶，宽 = 对边距） */
const EDGE_LEN = HEX_SIZE.width / Math.sqrt(3);

/**
 * 城墙：左右用「城墙竖」，四个斜边用「城墙」；
 * 左下 / 右上同一张（不镜像），左上 / 右下用镜像；其它墙暂用 PSD 抽出的占位素材。
 */
function wallSprite(wallId: string, edge: number) {
  const vertical = edge === 0 || edge === 3;
  if (wallId === 'wall') {
    const mirror = edge === 3;
    return vertical
      ? {
          asset: 'summon/walls/city_vert.png',
          scale: 0.98,
          // 素材本身长轴 54.7°；不镜像转 35.3° 到竖直，镜像时 90 + 54.7
          rotation: mirror ? 90 + 54.7 : 90 - 54.7,
          mirror,
        }
      : {
          asset: 'summon/walls/city_diag.png',
          scale: 0.78,
          // 素材本身长轴 -57.7°；左下/右上转 87.7°，左上/右下镜像后转 -87.7°
          rotation: edge === 2 || edge === 5 ? 30 - -57.7 : -30 + -57.7,
          mirror: edge === 1 || edge === 4,
        };
  }
  return undefined;
}

/** 预览/边热区用：某条边的中点（设计坐标） */
export function edgeMidpoint(edge: number): { x: number; y: number } {
  const rad = (EDGE_ANGLES[edge] * Math.PI) / 180;
  return {
    x: DESIGN.width / 2 + Math.cos(rad) * APOTHEM,
    y: DESIGN.height / 2 + Math.sin(rad) * APOTHEM,
  };
}

function drawImageFit(
  ctx: CanvasRenderingContext2D,
  image: { width: number; height: number },
  x: number,
  y: number,
  width: number,
  height: number,
  rotationDeg = 0,
): void {
  ctx.save();
  ctx.translate(x, y);
  if (rotationDeg) ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image as never, -width / 2, -height / 2, width, height);
  ctx.restore();
}

/** 带镜像的绘制（镜像在旋转后的局部坐标系里做） */
function drawImageTransform(
  ctx: CanvasRenderingContext2D,
  image: { width: number; height: number },
  x: number,
  y: number,
  width: number,
  height: number,
  rotationDeg: number,
  mirror: boolean,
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

/** 画设计画布（正向尖顶）：地形 + 地点 + 边上的墙/标记 + 特性 */
export function renderSummonDesign(
  record: SummonTileRecord,
  assets: SummonAssetStore,
  createCanvas: CreateCanvas,
): { canvas: any; warnings: string[] } {
  const warnings: string[] = [];
  const canvas = createCanvas(DESIGN.width, DESIGN.height);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, DESIGN.width, DESIGN.height);

  const terrainId = record.terrain ?? 'plain';
  const terrain = assets.get(TERRAIN_ASSET[terrainId as keyof typeof TERRAIN_ASSET] ?? TERRAIN_ASSET.plain) as
    | { width: number; height: number }
    | undefined;
  if (terrain) {
    // 地形图是 681×785（比设计画布略大一圈），按高度铺满
    const scale = HEX_SIZE.height / terrain.height;
    drawImageFit(ctx, terrain, DESIGN.width / 2, DESIGN.height / 2, terrain.width * scale, terrain.height * scale);
  } else {
    warnings.push('缺少地形素材');
    ctx.fillStyle = '#7d8f4a';
    ctx.fillRect(0, 0, DESIGN.width, DESIGN.height);
  }

  // 分层绘制（作者规定）：
  //   1 地形 → 2 左上/右上墙 → 3 地点 + 左右墙 → 4 左下/右下墙 → 5 地点特性
  const drawLocation = () => {
    if (!record.location) return;
    const loc = assets.get(locationAsset(record.location)) as { width: number; height: number } | undefined;
    if (!loc) { warnings.push(`缺少地点素材：${record.location}`); return; }
    const h = HEX_SIZE.height * 0.34;
    const w = (loc.width * h) / loc.height;
    drawImageFit(ctx, loc, DESIGN.width / 2, DESIGN.height / 2 - HEX_SIZE.height * 0.22, w, h);
  };

  const drawEdge = (index: number) => {
    const edge = record.edges?.[index];
    if (!edge) return;
    const mid = edgeMidpoint(index);
    const tangent = EDGE_ANGLES[index] + 90;
    if (edge.wall) {
      const rule = wallSprite(edge.wall, index);
      const asset = rule?.asset ?? WALL_ASSET[edge.wall as keyof typeof WALL_ASSET];
      const wall = assets.get(asset) as { width: number; height: number } | undefined;
      if (!wall) warnings.push(`缺少墙素材：${edge.wall}`);
      else {
        const scale = rule ? rule.scale : (EDGE_LEN / Math.max(wall.width, wall.height)) * 1.1;
        const rotation = rule ? rule.rotation : tangent - (WALL_BASE_ANGLE[edge.wall] ?? 0);
        drawImageTransform(ctx, wall, mid.x, mid.y, wall.width * scale, wall.height * scale, rotation, rule?.mirror ?? false);
      }
    }
    if (edge.marker) {
      const marker = assets.get(MARKER_ASSET[edge.marker as keyof typeof MARKER_ASSET]) as
        | { width: number; height: number }
        | undefined;
      if (!marker) warnings.push(`缺少标记素材：${edge.marker}`);
      else {
        const scale = (HEX_SIZE.width * 0.1) / marker.width;
        const inner = 0.86;
        drawImageFit(
          ctx,
          marker,
          DESIGN.width / 2 + (mid.x - DESIGN.width / 2) * inner,
          DESIGN.height / 2 + (mid.y - DESIGN.height / 2) * inner,
          marker.width * scale,
          marker.height * scale,
          tangent,
        );
      }
    }
  };

  drawEdge(5);
  drawEdge(4);
  drawLocation();
  drawEdge(0);
  drawEdge(3);
  drawEdge(1);
  drawEdge(2);

  // 地点特性
  const drawTrait = (asset: string, dx: number, dy: number, size: number) => {
    const img = assets.get(asset) as { width: number; height: number } | undefined;
    if (!img) return;
    const h = HEX_SIZE.height * size;
    const w = (img.width * h) / img.height;
    drawImageFit(ctx, img, DESIGN.width / 2 + dx, DESIGN.height / 2 + dy, w, h);
  };
  if (record.traits?.ambush) drawTrait(TRAIT_ASSET.ambush, HEX_SIZE.width * 0.22, HEX_SIZE.height * 0.28, 0.13);
  if (record.traits?.pursuit) drawTrait(TRAIT_ASSET.pursuit, HEX_SIZE.width * 0.3, HEX_SIZE.height * 0.16, 0.12);

  return { canvas, warnings };
}

/** 旧数据（整图导入）的直出 */
function legacyArt(record: SummonTileRecord, assets: SummonAssetStore) {
  return record.art?.assetId ? (assets.get(record.art.assetId) as { width: number; height: number } | undefined) : undefined;
}

/** 模板页导出：设计画布转 +30°，缩放成平顶六边形，居中放进模板页 */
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
  const warnings: string[] = [];
  let design: any;
  if (legacy) {
    // 整图导入：本身就是版面方向的板块图
    const width = legacy.width;
    const height = legacy.height;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(legacy as never, SUMMON_PAGE.width / 2 - width / 2, SUMMON_PAGE.height / 2 - height / 2, width, height);
    return { canvas, warnings };
  }
  const composed = renderSummonDesign(record, assets, createCanvas);
  design = composed.canvas;
  warnings.push(...composed.warnings);

  const cx = SUMMON_PAGE.width / 2;
  const cy = SUMMON_PAGE.height / 2;
  // 从设计画布里裁出六边形区域，再转 +30° 放进模板的平顶六边形
  const cropped = createCanvas(HEX_SIZE.width, HEX_SIZE.height);
  cropped
    .getContext('2d')
    .drawImage(
      design,
      DESIGN_MARGIN,
      DESIGN_MARGIN,
      HEX_SIZE.width,
      HEX_SIZE.height,
      0,
      0,
      HEX_SIZE.width,
      HEX_SIZE.height,
    );
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(((SUMMON_PREVIEW_ROTATION_DEG >= 0 ? 30 : -30) * Math.PI) / 180);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cropped, -HEX_SIZE.width / 2, -HEX_SIZE.height / 2);
  ctx.restore();
  return { canvas, warnings };
}

/** 预览：设计画布正向（尖顶），可带参考线 */
export const PREVIEW_SCALE = 1;
export function renderSummonPreview(
  record: SummonTileRecord,
  assets: SummonAssetStore,
  createCanvas: CreateCanvas,
  options: { drawGuides?: boolean } = {},
): { canvas: any; warnings: string[] } {
  const legacy = legacyArt(record, assets);
  if (legacy && record.art) {
    // 旧整图：按原样显示
    const canvas = createCanvas(DESIGN.width, DESIGN.height);
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, DESIGN.width, DESIGN.height);
    const scale = Math.min(DESIGN.width / legacy.width, DESIGN.height / legacy.height);
    ctx.drawImage(
      legacy as never,
      DESIGN.width / 2 - (legacy.width * scale) / 2,
      DESIGN.height / 2 - (legacy.height * scale) / 2,
      legacy.width * scale,
      legacy.height * scale,
    );
    return { canvas, warnings: [] };
  }
  const { canvas, warnings } = renderSummonDesign(record, assets, createCanvas);
  if (options.drawGuides) {
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.save();
    ctx.beginPath();
    const R = HEX_SIZE.height / 2;
    const points: [number, number][] = [
      [DESIGN.width / 2, DESIGN.height / 2 - R],
      [DESIGN.width / 2 + (R * Math.sqrt(3)) / 2, DESIGN.height / 2 - R / 2],
      [DESIGN.width / 2 + (R * Math.sqrt(3)) / 2, DESIGN.height / 2 + R / 2],
      [DESIGN.width / 2, DESIGN.height / 2 + R],
      [DESIGN.width / 2 - (R * Math.sqrt(3)) / 2, DESIGN.height / 2 + R / 2],
      [DESIGN.width / 2 - (R * Math.sqrt(3)) / 2, DESIGN.height / 2 - R / 2],
    ];
    points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255, 0, 200, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 6]);
    ctx.stroke();
    ctx.restore();
  }
  return { canvas, warnings };
}

/** 对照用裁切图：从版面里按裁切六边形取一块 */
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
