/** 卡牌工作室（法术 / 神器 / 部队）的共享记录类型；行动卡见 core/action。 */

export type CardKind = 'spell' | 'artifact' | 'unit';
export type CardTier = 'basic' | 'advanced';
/** 卡牌等级：行动卡 2–5；部队卡 1–5（共用同一套等级角标）。 */
export type CardLevel = 1 | 2 | 3 | 4 | 5;

/** 黑夜法术只允许单色；双色法术只允许四组指定搭配；神圣法术无色。 */
export type SpellCategory = 'night' | 'dual' | 'holy';
export type SpellColor = 'red' | 'green' | 'blue' | 'white';
export type DualColor = 'red-white' | 'red-green' | 'blue-white' | 'blue-green';
export type SpellColorChoice = SpellColor | DualColor;

/** 左上角时机图标（对齐参考卡的五种：行动/战斗/影响/移动/特殊）。 */
export type TimingIcon = 'action' | 'combat' | 'influence' | 'movement' | 'special';

export interface SpellRecord {
  schemaVersion: 1;
  id: string;
  number: string;
  /** 基本效果标题。 */
  title: string;
  /** 强力效果标题；空则沿用基本标题。 */
  powerTitle?: string;
  category: SpellCategory;
  /** 黑夜=单色；双色=两色组合；神圣=无。 */
  color?: SpellColorChoice;
  timing: TimingIcon;
  /** 强力效果时机；空则沿用基本时机。 */
  powerTiming?: TimingIcon;
  /** 基本效果文字。 */
  basicText: string;
  /** 强力效果文字。 */
  powerText: string;
  /** @deprecated 旧版单段正文；载入时拆分为 basicText/powerText。 */
  bodyText?: string;
  notes?: string;
}

export interface ArtifactRecord {
  schemaVersion: 1;
  id: string;
  number: string;
  title: string;
  /** 左上角时机/使用图标，占位版用“手”“剑”表示。 */
  hand: boolean;
  combat: boolean;
  basicText: string;
  powerText: string;
  notes?: string;
}

export interface UnitRecord {
  schemaVersion: 1;
  id: string;
  number: string;
  title: string;
  tier: CardTier;
  /** 左上圆形费用；参考卡为 5 等数字。 */
  cost: number;
  /** 右上等级；部队有 1–5，使用与行动卡相同的等级角标素材。 */
  level: CardLevel;
  /** 右侧盾牌数字；参考卡为 4。 */
  defence: number;
  bodyText: string;
  notes?: string;
}
