/**
 * 召唤板块的元素资产表。
 *
 * 地形、地点、元素墙、城墙、特性都直接使用作者 PSD 的图层像素与原始坐标，
 * 编辑器只负责按 id 选素材，不再适配尺寸或反推位置。
 */
import wallLayout from '../../data/summon-element-wall-layout.json';
import cityWallLayout from '../../data/summon-city-wall-layout.json';
import traitLayout from '../../data/summon-trait-layout.json';
import terrainLayout from '../../data/summon-terrain-layout.json';

export type TerrainId = 'plain' | 'forest' | 'hills' | 'mountain' | 'lake' | 'desert' | 'waste' | 'swamp';
export type MarkerId = 'green0' | 'green1' | 'brown0' | 'brown1' | 'blue0' | 'blue1';
export type ElementWallId = 'ice' | 'fire' | 'wind';
export type WallId = 'wall' | ElementWallId;

export const TERRAIN_LABEL: Record<TerrainId, { zh: string; en: string }> = {
  plain: { zh: '平原', en: 'Plains' },
  forest: { zh: '森林', en: 'Forest' },
  hills: { zh: '丘陵', en: 'Hills' },
  mountain: { zh: '山脉', en: 'Mountain' },
  lake: { zh: '湖', en: 'Lake' },
  desert: { zh: '沙漠', en: 'Desert' },
  waste: { zh: '废土', en: 'Wasteland' },
  swamp: { zh: '沼泽', en: 'Swamp' },
};

/** 地形图层摆放（作者 PSD「地形」组，生成脚本 `scripts/build-summon-terrains.mjs`） */
export interface TerrainPlacement {
  asset: string;
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
  rotate: number;
  sourceLayer: string;
  /** 智能对象（森林、湖）在 PSD 里是置入图层，已按 transform 光栅化 */
  smartObject?: boolean;
}

const TERRAIN_PLACEMENTS = terrainLayout.terrains as Record<TerrainId, TerrainPlacement>;

export function terrainPlacement(id: string): TerrainPlacement | undefined {
  return TERRAIN_PLACEMENTS[id as TerrainId];
}

/** 地形素材：作者 PSD 图层原样导出（`public/assets/summon/terrain-psd/*.png`） */
export const TERRAIN_ASSET: Record<TerrainId, string> = {
  plain: TERRAIN_PLACEMENTS.plain.asset,
  forest: TERRAIN_PLACEMENTS.forest.asset,
  hills: TERRAIN_PLACEMENTS.hills.asset,
  mountain: TERRAIN_PLACEMENTS.mountain.asset,
  lake: TERRAIN_PLACEMENTS.lake.asset,
  desert: TERRAIN_PLACEMENTS.desert.asset,
  waste: TERRAIN_PLACEMENTS.waste.asset,
  swamp: TERRAIN_PLACEMENTS.swamp.asset,
};

export const MARKER_LABEL: Record<MarkerId, { zh: string; en: string }> = {
  green0: { zh: '绿0', en: 'Green 0' },
  green1: { zh: '绿1', en: 'Green 1' },
  brown0: { zh: '棕0', en: 'Brown 0' },
  brown1: { zh: '棕1', en: 'Brown 1' },
  blue0: { zh: '蓝0', en: 'Blue 0' },
  blue1: { zh: '蓝1', en: 'Blue 1' },
};

export const MARKER_ASSET: Record<MarkerId, string> = {
  green0: 'summon/markers/green0.png',
  green1: 'summon/markers/green1.png',
  brown0: 'summon/markers/brown0.png',
  brown1: 'summon/markers/brown1.png',
  blue0: 'summon/markers/blue0.png',
  blue1: 'summon/markers/blue1.png',
};

export const WALL_IDS = ['wall', 'ice', 'fire', 'wind'] as const;

/**
 * 边的分组（作者 2026-12-04 规则）：
 *  - 下方四条边（右 0、右下 1、左下 2、左 3）：只允许四种墙。
 *    墙面素材带立面透视，放到上方两条边会占掉太多画面。
 *  - 上方两条边（左上 4、右上 5）：只允许「蓝1 / 绿1 / 棕1」三种召唤标记，
 *    表示该边召唤另一个蓝／绿／棕六角格。
 */
export const WALL_EDGES = [0, 1, 2, 3] as const;
export const SUMMON_EDGES = [4, 5] as const;
export const EDGE_IDS = [0, 1, 2, 3, 4, 5] as const;
/** 兼容旧名字：下方四条可放墙的边。 */
export const EDITABLE_WALL_EDGES = WALL_EDGES;

/** 上方两条边允许的召唤标记：只有 1 号，代表召唤其他六角格。 */
export const SUMMON_MARKER_IDS = ['blue1', 'green1', 'brown1'] as const;

export type SummonMarkerId = (typeof SUMMON_MARKER_IDS)[number];
export type EdgeKind = 'wall' | 'summon';

export function edgeKind(edge: number): EdgeKind | null {
  if ((WALL_EDGES as readonly number[]).includes(edge)) return 'wall';
  if ((SUMMON_EDGES as readonly number[]).includes(edge)) return 'summon';
  return null;
}

export function isSummonMarkerId(id: string | undefined): id is SummonMarkerId {
  return !!id && (SUMMON_MARKER_IDS as readonly string[]).includes(id);
}

/** 某条边可选的墙（下方四边 → 四种墙；上方两边 → 空） */
export function wallChoicesFor(edge: number): readonly WallId[] {
  return edgeKind(edge) === 'wall' ? WALL_IDS : [];
}

/** 某条边可选的召唤标记（上方两边 → 蓝1/绿1/棕1；下方四边 → 空） */
export function markerChoicesFor(edge: number): readonly SummonMarkerId[] {
  return edgeKind(edge) === 'summon' ? SUMMON_MARKER_IDS : [];
}

export const WALL_LABEL: Record<WallId, { zh: string; en: string }> = {
  wall: { zh: '城墙', en: 'City wall' },
  ice: { zh: '冰墙', en: 'Ice wall' },
  fire: { zh: '火墙', en: 'Fire wall' },
  wind: { zh: '风墙', en: 'Wind wall' },
};

export interface ElementWallPlacement {
  asset: string;
  x: number;
  y: number;
  width: number;
  height: number;
  scale: 1;
  rotate: 0;
  sourceLayer: string;
}

const ELEMENT_WALLS = wallLayout.walls as Record<ElementWallId, Record<string, ElementWallPlacement>>;
const CITY_WALLS = cityWallLayout.placements as Record<string, ElementWallPlacement>;

export function elementWallPlacement(wallId: ElementWallId, edge: number): ElementWallPlacement | undefined {
  return ELEMENT_WALLS[wallId]?.[String(edge)];
}

export function cityWallPlacement(edge: number): ElementWallPlacement | undefined {
  return CITY_WALLS[String(edge)];
}

export const ELEMENT_WALL_ASSETS = Object.values(ELEMENT_WALLS).flatMap((edges) =>
  Object.values(edges).map((placement) => placement.asset),
);

/** 城墙同样只使用作者 PSD 中四个智能对象的原始合成像素、尺寸与坐标。 */
export const CITY_WALL_ASSETS = Object.values(CITY_WALLS).map((placement) => placement.asset);

/** 兼容旧记录：不再让用户选择竖版 / 斜版，统一归并成元素墙类型。 */
export function normalizeWallId(id: string): WallId | undefined {
  if (id === 'fire_vert' || id === 'fire_diag') return 'fire';
  if (id === 'wind_vert' || id === 'wind_diag') return 'wind';
  return (WALL_IDS as readonly string[]).includes(id) ? (id as WallId) : undefined;
}

export type TraitId = 'ambush' | 'pursuit';
const TRAIT_PLACEMENTS = traitLayout.traits as Record<TraitId, ElementWallPlacement>;

export function traitPlacement(trait: TraitId): ElementWallPlacement {
  return TRAIT_PLACEMENTS[trait];
}

/** 地点特性只使用作者 PSD「能力」组的原始图层与坐标。 */
export const TRAIT_ASSET: Record<TraitId, string> = {
  ambush: TRAIT_PLACEMENTS.ambush.asset,
  pursuit: TRAIT_PLACEMENTS.pursuit.asset,
};

/** 地点图标（`物料/地点` 下的文件名去掉扩展名） */
export const LOCATION_IDS = [
  '修道院', '地下城', '塔庙', '墓地', '墓穴', '巢穴',
  '智慧之书-刺杀', '智慧之书-剧毒', '智慧之书-残忍', '智慧之书-迅捷',
  '村庄', '法术塔', '法术要塞', '瘴气喷涌点',
  '矿山-白', '矿山-红', '矿山-绿', '矿山-蓝', '红白矿', '绿洲', '蓝绿矿',
  '要塞', '迷城', '迷宫', '遗迹', '金字塔', '难民营', '魔法林地',
] as const;

export type LocationId = (typeof LOCATION_IDS)[number];

export function locationAsset(id: string): string {
  return `summon/locations/${id}.png`;
}
