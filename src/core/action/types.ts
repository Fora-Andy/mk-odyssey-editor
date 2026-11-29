/** 基础行动卡牌记录（第二阶段）。 */

import type { CardTier } from '../cards/types';

export type ActionColorSet =
  | 'green'
  | 'blue'
  | 'white'
  | 'red'
  | 'blue-green'
  | 'blue-white'
  | 'red-white'
  | 'red-green';

export type ActionRank = 'I' | 'II';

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
export type ActionBadge =
  | { kind: 'none' }
  | { kind: 'hero'; hero: ActionHero }
  | { kind: 'character'; character: ActionCharacter }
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
/** 无角标是默认项，放在第一位。 */
export const DEFAULT_ACTION_BADGE: ActionBadge = { kind: 'none' };

export interface ActionArt {
  assetId: string;
  dataUrl?: string;
  offsetX?: number;
  offsetY?: number;
  scale?: number;
}

export interface ActionIcon {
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
  rank: ActionRank;
  /** 基础行动右上角标；角色=1级，等级=2–5级。高级行动仍用 rank。 */
  badge?: ActionBadge;
  /** 基础行动 = 现有 8 色牌框；高级行动 = 程序绘制的全幅插画占位版。 */
  tier?: CardTier;
  basicText: string;
  powerText: string;
  art?: ActionArt;
  /** 卡面小图标（战斗/治疗/笨重等），位置为设计画布坐标 */
  icons?: ActionIcon[];
  notes?: string;
}
