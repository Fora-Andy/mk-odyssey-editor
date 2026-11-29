/** 三套卡牌的尺寸、颜色、标签与排版分区（原型版，全部为程序绘制占位）。 */

import type {
  CardLevel,
  CardTier,
  DualColor,
  SpellCategory,
  SpellColor,
  SpellColorChoice,
  TimingIcon,
} from './types';

/* ---------- 画布与成品裁切 ---------- */

/** 行动/神器/部队为竖版 822×1122，成品 750×1050（与现有行动卡一致）。 */
export const PORTRAIT_SIZE = { width: 822, height: 1122 };
export const PORTRAIT_TRIM = { x: 36, y: 36, width: 750, height: 1050 };
export const PORTRAIT_SAFE = { x: 72, y: 68, width: 680, height: 985 };

/** 法术卡参考卡为横版；采用 1050×750，成品 978×678。 */
export const SPELL_SIZE = { width: 1050, height: 750 };
export const SPELL_TRIM = { x: 36, y: 36, width: 978, height: 678 };
export const SPELL_SAFE = { x: 72, y: 60, width: 906, height: 630 };

/* ---------- 颜色 ---------- */

export interface CardColorSpec {
  zh: string;
  en: string;
  /** 主色（徽章、边框强调）。 */
  hex: string;
  /** 浅色（高光/文字底）。 */
  light: string;
  /** 深色（阴影/描边）。 */
  dark: string;
}

export const CARD_COLORS: Record<SpellColor, CardColorSpec> = {
  red: { zh: '红', en: 'Red', hex: '#a93a2f', light: '#e2a295', dark: '#5e1b16' },
  green: { zh: '绿', en: 'Green', hex: '#4f7d3a', light: '#a9c98b', dark: '#273f1d' },
  blue: { zh: '蓝', en: 'Blue', hex: '#2f5f9e', light: '#9bbcdf', dark: '#172f50' },
  white: { zh: '白', en: 'White', hex: '#e8e2d0', light: '#fffdf4', dark: '#8b8269' },
};

export const DUAL_COLORS: Record<DualColor, { parts: [SpellColor, SpellColor]; zh: string; en: string }> = {
  'red-white': { parts: ['red', 'white'], zh: '红白', en: 'Red-White' },
  'red-green': { parts: ['red', 'green'], zh: '红绿', en: 'Red-Green' },
  'blue-white': { parts: ['blue', 'white'], zh: '蓝白', en: 'Blue-White' },
  'blue-green': { parts: ['blue', 'green'], zh: '蓝绿', en: 'Blue-Green' },
};

export const SPELL_COLORS: Record<SpellCategory, SpellColorChoice[]> = {
  night: ['red', 'green', 'blue', 'white'],
  dual: ['red-white', 'red-green', 'blue-white', 'blue-green'],
  holy: [],
};

export const SPELL_CATEGORY_LABEL: Record<SpellCategory, { zh: string; en: string }> = {
  night: { zh: '黑夜法术', en: 'Night Spell' },
  dual: { zh: '双色法术', en: 'Dual-Color Spell' },
  holy: { zh: '神圣法术', en: 'Holy Spell' },
};

export const TIMING_LABEL: Record<TimingIcon, { zh: string; en: string }> = {
  action: { zh: '行动', en: 'Action' },
  combat: { zh: '战斗', en: 'Combat' },
  influence: { zh: '影响', en: 'Influence' },
  movement: { zh: '移动', en: 'Movement' },
  special: { zh: '特殊', en: 'Special' },
};

export const ACTION_TIER_LABEL: Record<CardTier, { zh: string; en: string }> = {
  basic: { zh: '基础行动', en: 'Basic Action' },
  advanced: { zh: '高级行动', en: 'Advanced Action' },
};

export const UNIT_TIER_LABEL: Record<CardTier, { zh: string; en: string }> = {
  basic: { zh: '基本部队', en: 'Basic Unit' },
  advanced: { zh: '高级部队', en: 'Advanced Unit' },
};

export const UNIT_TIER_FRAME: Record<CardTier, { metal: string; edge: string; glow: string }> = {
  basic: { metal: '#b7bcc4', edge: '#6f757e', glow: 'rgba(220,226,235,0.35)' },
  advanced: { metal: '#d4af57', edge: '#8c6a24', glow: 'rgba(255,222,140,0.4)' },
};

/* ---------- 共用等级角标（行动 2–5 / 部队 1–5） ---------- */

export const CARD_LEVELS: CardLevel[] = [1, 2, 3, 4, 5];
export const LEVEL_BADGE_ASSET: Record<CardLevel, string> = {
  1: 'action/badges/level/1.png',
  2: 'action/badges/level/2.png',
  3: 'action/badges/level/3.png',
  4: 'action/badges/level/4.png',
  5: 'action/badges/level/5.png',
};
/** 官方等级图标原生高度（宽 48–124px）。 */
export const LEVEL_BADGE_HEIGHT = 93;

export function levelBadgeAsset(level: CardLevel): string {
  return LEVEL_BADGE_ASSET[level];
}

export const UNIT_LEVEL_LABEL: Record<CardLevel, { zh: string; en: string }> = {
  1: { zh: '1 级', en: 'Level 1' },
  2: { zh: '2 级', en: 'Level 2' },
  3: { zh: '3 级', en: 'Level 3' },
  4: { zh: '4 级', en: 'Level 4' },
  5: { zh: '5 级', en: 'Level 5' },
};

export function spellColorParts(color: SpellColorChoice | undefined): SpellColor[] {
  if (!color) return [];
  if (color in DUAL_COLORS) return [...DUAL_COLORS[color as DualColor].parts];
  return [color as SpellColor];
}

export function spellColorLabel(color: SpellColorChoice | undefined, lang: 'zh' | 'en' = 'zh'): string {
  if (!color) return lang === 'zh' ? '无色' : 'Colorless';
  if (color in DUAL_COLORS) return DUAL_COLORS[color as DualColor][lang];
  return CARD_COLORS[color as SpellColor][lang];
}

/* ---------- 法术排版 ---------- */

export const SPELL_LAYOUT = {
  frame: { x: 10, y: 10, width: 1030, height: 730, radius: 26 },
  rail: { x: 12, y: 12, width: 146, height: 726 },
  title: { x: 168, y: 34, width: 832, height: 82 },
  body: { x: 168, y: 132, width: 832, height: 572, radius: 10 },
  text: { x: 202, y: 176, width: 764, height: 480 },
  medallion: { x: 85, y: 360, radius: 58 },
  timing: { x: 46, y: 48, radius: 26 },
  badge: { x: 188, y: 662 },
  number: { x: 946, y: 706 },
};

/* ---------- 神器排版（竖版） ---------- */

export const ARTIFACT_LAYOUT = {
  frame: { x: 10, y: 10, width: 802, height: 1102, radius: 24 },
  art: { x: 18, y: 18, width: 786, height: 512, radius: 14 },
  title: { x: 82, y: 546, width: 658, height: 64 },
  body: { x: 72, y: 622, width: 678, height: 430, radius: 10 },
  text1: { x: 104, y: 662, width: 614, height: 128 },
  divider: { x: 128, y: 818, width: 566 },
  text2: { x: 104, y: 852, width: 614, height: 150 },
  icons: { x: 44, y: 40, size: 42, gap: 58 },
  number: { x: 742, y: 1068 },
};

/* ---------- 部队排版（竖版） ---------- */

export const UNIT_LAYOUT = {
  frame: { x: 10, y: 10, width: 802, height: 1102, radius: 24 },
  art: { x: 18, y: 18, width: 786, height: 512, radius: 14 },
  cost: { x: 84, y: 96, radius: 54 },
  /** 右上等级角标中心；使用官方 I–V 素材，按原生比例绘制。 */
  level: { x: 738, y: 92, height: 93, maxWidth: 150 },
  banner: { x: 36, y: 176, width: 84, height: 294 },
  defence: { x: 728, y: 452, radius: 48 },
  title: { x: 156, y: 546, width: 566, height: 64 },
  body: { x: 78, y: 622, width: 666, height: 430, radius: 10 },
  text: { x: 112, y: 664, width: 598, height: 366 },
  number: { x: 742, y: 1068 },
};

/* ---------- 高级行动排版（竖版；第一期用程序占位框） ---------- */

export const ADVANCED_ACTION_LAYOUT = {
  frame: { x: 10, y: 10, width: 802, height: 1102, radius: 24 },
  art: { x: 18, y: 18, width: 786, height: 512, radius: 14 },
  title: { x: 100, y: 546, width: 622, height: 64 },
  body: { x: 70, y: 622, width: 682, height: 430, radius: 10 },
  text1: { x: 106, y: 662, width: 610, height: 128 },
  medallion: { x: 411, y: 822, radius: 40 },
  text2: { x: 106, y: 862, width: 610, height: 140 },
  icons: { x: 44, y: 40, size: 42, gap: 58 },
  rank: { x: 738, y: 88, size: 70 },
  number: { x: 742, y: 1068 },
};
