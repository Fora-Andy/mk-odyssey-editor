/** 召唤板块记录：地形 + 地点 + 6 条边（墙/召唤标记）+ 地点特性。 */

export type SummonTileColor = 'blue' | 'green' | 'brown' | 'purple' | 'gray' | 'red' | 'white';

export interface SummonTileArt {
  assetId: string;
  dataUrl?: string;
  offsetX?: number;
  offsetY?: number;
  scale?: number;
}

export interface EdgeContent {
  wall?: string;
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
