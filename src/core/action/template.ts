/** 基础行动卡模板：几何按 `白I.psd` 的 Layer 1 实测。 */

import type { ActionBadge, ActionCharacter, ActionColorSet, ActionHero, ActionLevel, ActionRank } from './types';
import { ACTION_CHARACTER_IDS, ACTION_CHARACTERS, ACTION_HEROES, ACTION_LEVELS, DEFAULT_ACTION_BADGE } from './types';
import { LEVEL_BADGE_ASSET } from '../cards/template';

export const ACTION_TIER_LABEL = {
  basic: { zh: '基础行动', en: 'Basic Action' },
  advanced: { zh: '高级行动', en: 'Advanced Action' },
} as const;

export const ACTION_SIZE = { width: 822, height: 1122 };

/** 成品裁切线（深色圆角框外沿中心） */
export const ACTION_TRIM = { x: 36, y: 36, width: 750, height: 1050 };

/** 安全线（红色虚线） */
export const ACTION_SAFE = { x: 72, y: 68, width: 680, height: 985 };

/**
 * 大图渐隐：中线固定=标题牌中心（作者红线 604），对称上下各 26px。
 * 起点 578 = 标题牌雕花边框上沿（大图在这里还是 100%，主图区域不出现半透明），
 * 终点 630 = 对称位；整条渐隐基本落在标题牌背后，只在两侧雕花缝隙里看得见。
 */
export const ACTION_ART_FADE_CENTER = 604;
export const ACTION_ART_FADE = { start: 578, end: 630 };
/** 文本框中段起点；下半部 UI 面板从这里压住大图（渐隐已下移到标题牌上沿 578）。 */
export const ACTION_TEXT_BOX_TOP = 546;
/**
 * 牌框拆成两层（`scripts/build-action-frame-layers-2026-11-30.ts` 生成）：
 * - `{color}-back.png` 底色，不含文本框；
 * - `{color}-panel.png` 作者导出的下部 UI 文本框（RGBA，自带投影）。
 * 渲染顺序：底色 → 大图 → 文本框 → 文字，大图真正夹在中间，不用任何遮罩硬凑。
 */
export const ACTION_FRAME_BACK_ASSET: Record<ActionColorSet, string> = {
  green: 'action/frames/green-back.png',
  blue: 'action/frames/blue-back.png',
  white: 'action/frames/white-back.png',
  red: 'action/frames/red-back.png',
  'blue-green': 'action/frames/blue-green-back.png',
  'blue-white': 'action/frames/blue-white-back.png',
  'red-white': 'action/frames/red-white-back.png',
  'red-green': 'action/frames/red-green-back.png',
};
export const ACTION_FRAME_PANEL_ASSET: Record<ActionColorSet, string> = {
  green: 'action/frames/green-panel.png',
  blue: 'action/frames/blue-panel.png',
  white: 'action/frames/white-panel.png',
  red: 'action/frames/red-panel.png',
  'blue-green': 'action/frames/blue-green-panel.png',
  'blue-white': 'action/frames/blue-white-panel.png',
  'red-white': 'action/frames/red-white-panel.png',
  'red-green': 'action/frames/red-green-panel.png',
};
/**
 * 2026-12-13 作者 `卡牌模板.psd`「高级行动」组导出的面板（`scripts/build-card-template-assets-2026-12-13.mjs`）。
 *
 * - 整张 822×1122 画布，落位 (0,0)，渲染时 `drawImage(img, 0, 0)`；
 * - 已烘焙：雕花边框 + 白色标题牌 + 该色魔力徽章符号（双色组另含中缝直线）；
 * - **底色不另出**：高级行动的 back 与基础行动同源（色彩统计差 ≤1/255），复用 `ACTION_FRAME_BACK_ASSET`；
 * - 标题牌中心实测 (409.5, 605)，与 `ACTION_TITLE(411,604)` 差 ≤1.5px，文字位置沿用基础行动。
 */
export const ADVANCED_ACTION_PANEL_ASSET: Record<ActionColorSet, string> = {
  green: 'action/advanced/green-panel.png',
  blue: 'action/advanced/blue-panel.png',
  white: 'action/advanced/white-panel.png',
  red: 'action/advanced/red-panel.png',
  'blue-green': 'action/advanced/blue-green-panel.png',
  'blue-white': 'action/advanced/blue-white-panel.png',
  'red-white': 'action/advanced/red-white-panel.png',
  'red-green': 'action/advanced/red-green-panel.png',
};
/** 高级行动面板是整张画布，偏移固定为 (0,0)。 */
export const ADVANCED_ACTION_PANEL_OFFSET = { x: 0, y: 0 };

/**
 * 文本框在 822×1122 卡面上的落位（作者按视觉对齐后，脚本再用像素差复核，误差 ~1 灰阶）。
 * 8 套扫描件各自有轻微歪斜/裁切差，所以是逐套的偏移，不能共用。
 */
export const ACTION_PANEL_OFFSET: Record<ActionColorSet, { x: number; y: number }> = {
  // 2026-12-14：作者改给 822×1122 的整幅透明面板（新阴影），与原「裁剪面板 + 逐色偏移」
  // 的纯色区实测对齐（差 ≤4px），所以偏移统一为 0。
  green: { x: 0, y: 0 },
  blue: { x: 0, y: 0 },
  white: { x: 0, y: 0 },
  red: { x: 0, y: 0 },
  'blue-green': { x: 0, y: 0 },
  'blue-white': { x: 0, y: 0 },
  'red-white': { x: 0, y: 0 },
  'red-green': { x: 0, y: 0 },
};

/** 标题牌中心 */
export const ACTION_TITLE = { x: 411, y: 604 };

/** 基础效果 / 强力效果 文本中心 */
export const ACTION_BASIC = { x: 411, y: 719 };
export const ACTION_POWER = { x: 411, y: 956 };

/* ---------- 基础行动右上角标 ---------- */

/** 白I.psd 中 4 个纹章层的设计坐标。 */
export const ACTION_BADGE_BOX = { x: 674, y: 58, width: 96, height: 96 };

export const ACTION_BADGE_ASSET: Record<'character' | 'level', Record<string, string>> = {
  character: {
    arythea: 'action/badges/hero/arythea.png',
    goldyx: 'action/badges/hero/goldyx.png',
    norowas: 'action/badges/hero/norowas.png',
    tovak: 'action/badges/hero/tovak.png',
    wolfhawk: 'action/badges/hero/wolfhawk.png',
    krang: 'action/badges/hero/krang.png',
    braevalar: 'action/badges/hero/braevalar.png',
    coral: 'action/badges/hero/coral.png',
    AAA: 'action/badges/character/AAA.png',
    BBB: 'action/badges/character/BBB.png',
    CCC: 'action/badges/character/CCC.png',
    DDD: 'action/badges/character/DDD.png',
  },
  level: LEVEL_BADGE_ASSET,
};

export const ACTION_BADGE_KIND_LABEL = {
  none: { zh: '无', en: 'None' },
  character: { zh: '角色', en: 'Character' },
  level: { zh: '等级', en: 'Level' },
} as const;

/** 高级行动等级：无 / I / II。 */
export const ACTION_RANKS: ActionRank[] = ['none', 'I', 'II'];
export const ACTION_RANK_LABEL: Record<ActionRank, { zh: string; en: string }> = {
  none: { zh: '无', en: 'None' },
  I: { zh: 'I', en: 'I' },
  II: { zh: 'II', en: 'II' },
};
/** I/II 与部队 1/2 级共用同一套官方等级素材。 */
export const ACTION_RANK_ASSET: Record<'I' | 'II', string> = {
  I: LEVEL_BADGE_ASSET[1],
  II: LEVEL_BADGE_ASSET[2],
};
/**
 * 高级行动等级角标统一使用基础行动右上角标的坐标：
 * 中心与基础行动 ACTION_BADGE_BOX 相同，高度 93 与等级徽标素材一致；
 * 不能再用部队 UNIT_LAYOUT.level 的 (738, 92)，否则和基础行动对不上。
 */
export const ACTION_RANK_LAYOUT = {
  x: ACTION_BADGE_BOX.x + ACTION_BADGE_BOX.width / 2,
  y: ACTION_BADGE_BOX.y + ACTION_BADGE_BOX.height / 2,
  height: 93,
  maxWidth: ACTION_BADGE_BOX.width,
};
export function actionRankAsset(rank: ActionRank): string | undefined {
  return rank === 'none' ? undefined : ACTION_RANK_ASSET[rank];
}
export function actionRankLabel(rank: ActionRank, lang: 'zh' | 'en' = 'zh'): string {
  return ACTION_RANK_LABEL[rank][lang];
}

export const ACTION_HERO_LABEL: Record<ActionHero, { zh: string; en: string }> = {
  arythea: { zh: '爱莉希雅', en: 'Arythea' },
  goldyx: { zh: '歌迪克斯', en: 'Goldyx' },
  norowas: { zh: '诺罗瓦斯', en: 'Norowas' },
  tovak: { zh: '托维克', en: 'Tovak' },
  wolfhawk: { zh: '狼鹰', en: 'Wolfhawk' },
  krang: { zh: '朗格', en: 'Krang' },
  braevalar: { zh: '布雷维勒', en: 'Braevalar' },
  coral: { zh: '珊瑚', en: 'Coral' },
};

export const ACTION_CHARACTER_LABEL: Record<
  ActionCharacter,
  { zh: string; en: string; hint: string; hintEn: string }
> = {
  AAA: { zh: 'AAA', en: 'AAA', hint: '红／巨斧', hintEn: 'Red / battle axe' },
  BBB: { zh: 'BBB', en: 'BBB', hint: '白鹰／弓箭', hintEn: 'White eagle / bow' },
  CCC: { zh: 'CCC', en: 'CCC', hint: '蓝蛇／水波', hintEn: 'Blue snake / water wave' },
  DDD: { zh: 'DDD', en: 'DDD', hint: '绿树', hintEn: 'Green tree' },
};

export const ACTION_LEVEL_LABEL: Record<ActionLevel, { zh: string; en: string }> = {
  2: { zh: '2 级', en: 'Level 2' },
  3: { zh: '3 级', en: 'Level 3' },
  4: { zh: '4 级', en: 'Level 4' },
  5: { zh: '5 级', en: 'Level 5' },
};

export function actionBadgeAsset(badge: ActionBadge = DEFAULT_ACTION_BADGE): string | undefined {
  if (badge.kind === 'none') return undefined;
  return badge.kind === 'character'
    ? ACTION_BADGE_ASSET.character[badge.character]
    : ACTION_BADGE_ASSET.level[badge.level];
}

export function actionBadgeLabel(badge: ActionBadge = DEFAULT_ACTION_BADGE, lang: 'zh' | 'en' = 'zh'): string {
  if (badge.kind === 'none') return ACTION_BADGE_KIND_LABEL.none[lang];
  if (badge.kind === 'level') return ACTION_LEVEL_LABEL[badge.level][lang];
  const heroLabel = ACTION_HERO_LABEL[badge.character as ActionHero];
  if (heroLabel) return `${lang === 'en' ? 'Lv.1' : '1 级'} · ${heroLabel[lang]}`;
  return `${lang === 'en' ? 'Lv.1' : '1 级'} · ${ACTION_CHARACTER_LABEL[badge.character as ActionCharacter][lang]}`;
}

export const ACTION_TIMING = { x: 50, y: 46, width: 90, gap: 8 };

export { ACTION_CHARACTER_IDS, ACTION_CHARACTERS, ACTION_HEROES, ACTION_LEVELS, DEFAULT_ACTION_BADGE };

export const ACTION_TEXT = {
  title: { size: 42, color: '#241a10' },
  body: { size: 29, color: '#1c1c1c', lineHeight: 38 },
  maxWidth: 540,
  /** 标题最多占这么宽（标题栏内沿），超了自动缩字号 */
  titleMaxWidth: 470,
  titleMinSize: 26,
  /** 单段效果文字允许的最大高度；英文默认字号更大，超了逐级缩小 */
  bodyMaxHeight: 120,
};

export const ACTION_FRAME_ASSET: Record<ActionColorSet, string> = {
  green: 'action/frames/green.png',
  blue: 'action/frames/blue.png',
  white: 'action/frames/white.png',
  red: 'action/frames/red.png',
  'blue-green': 'action/frames/blue-green.png',
  'blue-white': 'action/frames/blue-white.png',
  'red-white': 'action/frames/red-white.png',
  'red-green': 'action/frames/red-green.png',
};

/** 行动卡小图标（来自物料） */
export const ACTION_ICON_ASSETS = [
  'action/icons/combat.png',
  'action/icons/heal.png',
  'action/icons/heavy.png',
  'action/icons/barrier.png',
];

export const ACTION_COLOR_LABEL: Record<ActionColorSet, { zh: string; en: string }> = {
  green: { zh: '绿', en: 'Green' },
  blue: { zh: '蓝', en: 'Blue' },
  white: { zh: '白', en: 'White' },
  red: { zh: '红', en: 'Red' },
  'blue-green': { zh: '蓝绿', en: 'Blue-Green' },
  'blue-white': { zh: '蓝白', en: 'Blue-White' },
  'red-white': { zh: '红白', en: 'Red-White' },
  'red-green': { zh: '红绿', en: 'Red-Green' },
};
