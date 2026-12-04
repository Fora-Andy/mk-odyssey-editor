/** 召唤板块记录：地形 + 地点 + 边内容 + 特性；6 条边都可编辑，但下方四边只放墙、上方两边只放召唤标记。 */

/**
 * 板块颜色（作者 2026-12-04 限定：只有绿、棕、蓝三种）。
 * 旧记录里的紫／灰／红／白在载入时按 `normalizeSummonColor` 归并到这三种。
 */
export const SUMMON_COLORS = ['green', 'brown', 'blue'] as const;

export type SummonTileColor = (typeof SUMMON_COLORS)[number];

export const SUMMON_COLOR_LABEL: Record<SummonTileColor, { zh: string; en: string }> = {
  green: { zh: '绿', en: 'Green' },
  brown: { zh: '棕', en: 'Brown' },
  blue: { zh: '蓝', en: 'Blue' },
};

/** 旧颜色的归并规则：只保留绿／棕／蓝，其余按色相接近归并 */
const LEGACY_COLOR_MAP: Record<string, SummonTileColor> = {
  purple: 'blue',
  red: 'brown',
  gray: 'brown',
  white: 'green',
};

export function normalizeSummonColor(color: string | undefined): SummonTileColor {
  if ((SUMMON_COLORS as readonly string[]).includes(color ?? '')) return color as SummonTileColor;
  return LEGACY_COLOR_MAP[color ?? ''] ?? 'green';
}

export interface SummonTileArt {
  assetId: string;
  dataUrl?: string;
  offsetX?: number;
  offsetY?: number;
  scale?: number;
}

export interface EdgeContent {
  /** 墙：wall / ice / fire / wind（只允许下方四条边） */
  wall?: string;
  /** 召唤标记：blue1 / green1 / brown1（只允许上方两条边） */
  marker?: string;
}

export interface SummonTileRecord {
  schemaVersion: 1;
  id: string;
  number: string;
  title: string;
  color: SummonTileColor;
  /** 旧数据：整张导入的板块图（优先于组合渲染） */
  art?: SummonTileArt;
  /** 地形，默认平原 */
  terrain?: string;
  /** 地点（`物料/地点` 文件名） */
  location?: string;
  /** 6 条边的内容，索引 0..5（外法线方向 0°=右，顺时针每 60°） */
  edges?: (EdgeContent | null)[];
  /** 地点单独微调（设计画布像素；scale 为倍率） */
  locationOffset?: { dx?: number; dy?: number; scale?: number };
  /** 地点特性 */
  traits?: { ambush?: boolean; pursuit?: boolean };
  notes?: string;
}
