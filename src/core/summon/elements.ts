/**
 * 召唤板块的元素资产表。
 *
 * 地形：`物料/地形`（8 种，点顶六边形 681×785）
 * 地点：`物料/地点`（29 个 PNG）
 * 召唤板块标记：`物料/召唤板块标记`（棕/绿/蓝 × 0/1，57×49）
 * 墙：从 `绿色独立板块/1.psd` 的「地点」组抽出（城墙/冰墙/火墙竖斜/风墙竖斜）
 * 地点特性：伏击 / 追击
 */

export type TerrainId = 'plain' | 'forest' | 'hills' | 'mountain' | 'lake' | 'desert' | 'waste' | 'swamp';
export type MarkerId = 'green0' | 'green1' | 'brown0' | 'brown1' | 'blue0' | 'blue1';
export type WallId = 'wall' | 'ice' | 'fire_vert' | 'fire_diag' | 'wind_vert' | 'wind_diag';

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

export const TERRAIN_ASSET: Record<TerrainId, string> = {
  plain: 'summon/terrain/plain.png',
  forest: 'summon/terrain/forest.png',
  hills: 'summon/terrain/hills.png',
  mountain: 'summon/terrain/mountain.png',
  lake: 'summon/terrain/lake.png',
  desert: 'summon/terrain/desert.png',
  waste: 'summon/terrain/waste.png',
  swamp: 'summon/terrain/swamp.png',
};

export const MARKER_LABEL: Record<MarkerId, { zh: string; en: string }> = {
  green0: { zh: '绿 0', en: 'Green 0' },
  green1: { zh: '绿 1', en: 'Green 1' },
  brown0: { zh: '棕 0', en: 'Brown 0' },
  brown1: { zh: '棕 1', en: 'Brown 1' },
  blue0: { zh: '蓝 0', en: 'Blue 0' },
  blue1: { zh: '蓝 1', en: 'Blue 1' },
};

export const MARKER_ASSET: Record<MarkerId, string> = {
  green0: 'summon/markers/green0.png',
  green1: 'summon/markers/green1.png',
  brown0: 'summon/markers/brown0.png',
  brown1: 'summon/markers/brown1.png',
  blue0: 'summon/markers/blue0.png',
  blue1: 'summon/markers/blue1.png',
};

export const WALL_LABEL: Record<WallId, { zh: string; en: string }> = {
  wall: { zh: '城墙', en: 'City wall' },
  ice: { zh: '冰墙', en: 'Ice wall' },
  fire_vert: { zh: '火墙（竖）', en: 'Fire wall (vertical)' },
  fire_diag: { zh: '火墙（斜）', en: 'Fire wall (diagonal)' },
  wind_vert: { zh: '风墙（竖）', en: 'Wind wall (vertical)' },
  wind_diag: { zh: '风墙（斜）', en: 'Wind wall (diagonal)' },
};

export const WALL_ASSET: Record<WallId, string> = {
  wall: 'summon/walls/wall.png',
  ice: 'summon/walls/ice.png',
  fire_vert: 'summon/walls/fire_vert.png',
  fire_diag: 'summon/walls/fire_diag.png',
  wind_vert: 'summon/walls/wind_vert.png',
  wind_diag: 'summon/walls/wind_diag.png',
};

/** 墙素材原本画的边（设计坐标系，0=右上斜边，顺时针每 60° 一条） */
export const WALL_BASE_EDGE: Record<WallId, number> = {
  fire_diag: 4, // 素材画在「上边」（PSD 平顶），换到设计坐标是右上斜边
  wind_vert: 5, // PSD 右上边 → 设计坐标右边
  wall: 0, // PSD 右下边 → 设计坐标右下斜边
  ice: 1, // PSD 下边 → 设计坐标左下斜边
  wind_diag: 1,
  fire_vert: 2, // PSD 左下边 → 设计坐标左边
};

/** 城墙的正式素材（左右用竖版、四个斜边用斜版） */
export const CITY_WALL_ASSETS = ['summon/walls/city_vert.png', 'summon/walls/city_diag.png'] as const;

export const TRAIT_ASSET = {
  ambush: 'summon/traits/ambush.png',
  pursuit: 'summon/traits/pursuit.png',
} as const;

/** 地点图标（`物料/地点` 下的文件名去掉扩展名） */
export const LOCATION_IDS = [
  '修道院', '地下城', '塔庙', '墓地', '墓穴', '巢穴',
  '智慧之书-刺杀', '智慧之书-剧毒', '智慧之书-残忍', '智慧之书-迅捷',
  '村庄', '法术塔', '法术要塞', '瘴气喷涌点',
  '矿山-白', '矿山-红', '矿山-绿', '矿山-蓝', '红白矿', '绿洲', '蓝绿矿',
  '蜘蛛巢穴', '要塞', '迷城', '迷宫', '遗迹', '金字塔', '难民营', '魔法林地',
] as const;

export type LocationId = (typeof LOCATION_IDS)[number];

export function locationAsset(id: string): string {
  return `summon/locations/${id}.png`;
}
