/** 基础行动卡牌记录（第二阶段）。 */

import type { CardTier, TimingIcon } from '../cards/types';

export type ActionColorSet =
  | 'green'
  | 'blue'
  | 'white'
  | 'red'
  | 'blue-green'
  | 'blue-white'
  | 'red-white'
  | 'red-green';

/** 高级行动的右上角等级：无 / I / II；I、II 使用与部队一致的等级徽标。 */
export type ActionRank = 'none' | 'I' | 'II';

/** 基础行动右上角角标：无 / 角色（1级） / 等级（2–5级共用卡） / 英雄盾徽，四者互斥。 */
export type ActionCharacter = 'AAA' | 'BBB' | 'CCC' | 'DDD';
export type ActionLevel = 2 | 3 | 4 | 5;
export type ActionHero =
  | 'arythea'
  | 'goldyx'
  | 'norowas'
  | 'tovak'
  | 'wolfhawk'
  | 'krang'
  | 'braevalar'
  | 'coral';
/** “角色”合并了官方 8 英雄与旧 AAA–DDD 占位；旧数据仍可渲染。 */
type ActionCharacterId = ActionHero | ActionCharacter;
export type ActionBadge =
  | { kind: 'none' }
  | { kind: 'character'; character: ActionCharacterId }
  | { kind: 'level'; level: ActionLevel };

export const ACTION_CHARACTERS: ActionCharacter[] = ['AAA', 'BBB', 'CCC', 'DDD'];
export const ACTION_LEVELS: ActionLevel[] = [2, 3, 4, 5];
export const ACTION_HEROES: ActionHero[] = [
  'arythea',
  'goldyx',
  'norowas',
  'tovak',
  'wolfhawk',
  'krang',
  'braevalar',
  'coral',
];
export const ACTION_CHARACTER_IDS: ActionCharacterId[] = [...ACTION_HEROES, ...ACTION_CHARACTERS];
/** 无角标是默认项，放在第一位。 */
export const DEFAULT_ACTION_BADGE: ActionBadge = { kind: 'none' };

interface ActionArt {
  assetId: string;
  dataUrl?: string;
  offsetX?: number;
  offsetY?: number;
  scale?: number;
  /** 2026-12-05：从作者 PSD 取出的完整插画层，按图层边界 1:1 摆放（缺省时退回旧的铺满裁切） */
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

interface ActionIcon {
  assetId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ActionRecord {
  schemaVersion: 1;
  id: string;
  number: string;
  title: string;
  colorSet: ActionColorSet;
  /** 高级行动右上角等级；无 = 不绘制，I/II 使用与部队一致的等级徽标（基础行动不绘制 rank）。 */
  rank: ActionRank;
  /** 基础行动右上角标；角色=1级，等级=2–5级。高级行动不使用此字段。 */
  badge?: ActionBadge;
  /** 左上角时机，最多 5 个不同项，从上到下排列。 */
  timings?: TimingIcon[];
  /** 基础行动 = 现有 8 色牌框；高级行动 = 程序绘制的全幅插画占位版。 */
  tier?: CardTier;
  basicText: string;
  powerText: string;
  /** 2026-12-13 瘴气符文：文本高亮区间（field 用 basicText / powerText）。 */
  highlights?: import('../cards/highlight').TextHighlight[];
  /** 打印份数（导出时按份数重复，编号连续）；默认 1 */
  quantity?: number;
  art?: ActionArt;
  /** 卡面小图标（战斗/治疗/笨重等），位置为设计画布坐标 */
  icons?: ActionIcon[];
  notes?: string;
}
