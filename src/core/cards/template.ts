/** 三套卡牌的尺寸、颜色、标签与排版分区（原型版，全部为程序绘制占位）。 */

import type {
  CardLevel,
  CardTier,
  DualColor,
  SpellCategory,
  SpellColor,
  SpellColorChoice,
  TimingIcon,
  UnitActionIcon,
  UnitMagicColor,
  UnitResistance,
  UnitStatusMarker,
} from './types';
import { ICONS } from '../icons';
import { getIconShape } from '../geometry';
import unitPriceLayout from '../../data/unit-price-layout.json';
import unitEffectDivider from '../../data/unit-effect-divider.json';
import unitMagicLayout from '../../data/unit-magic-layout.json';
import unitStatusLayout from '../../data/unit-status-layout.json';
import unitMagicBg from '../../data/unit-magic-bg.json';
import unitRecruitLayout from '../../data/unit-recruit-layout.json';
import unitActionLayout from '../../data/unit-action-layout.json';

/* ---------- 画布与成品裁切 ---------- */

/** 行动/神器/部队为竖版 822×1122，成品 750×1050（与现有行动卡一致）。 */
export const PORTRAIT_SIZE = { width: 822, height: 1122 };
export const PORTRAIT_TRIM = { x: 36, y: 36, width: 750, height: 1050 };

/** 法术卡现在使用作者额外法术扩模板：竖版 822×1122，成品 750×1050。 */
export const SPELL_SIZE = { width: 822, height: 1122 };
export const SPELL_TRIM = { x: 36, y: 36, width: 750, height: 1050 };

/* ---------- 颜色 ---------- */

interface CardColorSpec {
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

const DUAL_COLORS: Record<DualColor, { parts: [SpellColor, SpellColor]; zh: string; en: string }> = {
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

/** 作者额外法术扩的背景板（从 PSD 最下方图层导出，822×1122）。 */
export const SPELL_BACKGROUND_ASSET = {
  'red-white': 'cards/spells/red-white.png',
  'red-green': 'cards/spells/red-green.png',
  'blue-white': 'cards/spells/blue-white.png',
  'blue-green': 'cards/spells/blue-green.png',
  holy: 'cards/spells/holy.png',
} as const;

/**
 * 2026-12-13 黑夜法术素材（作者 `卡牌/额外法术扩/`）：
 * - `night-base.png`  所有黑夜法术**通用**的紫色石纹底；
 * - `night-{color}.png` 每色一张面板（透明底，含上下两段雕花边、白标题牌、魔力徽章），四色齐全。
 */
export const SPELL_NIGHT_BASE_ASSET = 'cards/spells/night-base.png';
export const SPELL_NIGHT_PLATE_ASSET: Record<SpellColor, string> = {
  red: 'cards/spells/night-red.png',
  green: 'cards/spells/night-green.png',
  blue: 'cards/spells/night-blue.png',
  white: 'cards/spells/night-white.png',
};

export function spellNightPlateAsset(color: SpellColorChoice | undefined): string | undefined {
  if (!color) return undefined;
  return SPELL_NIGHT_PLATE_ASSET[color as SpellColor];
}

/** 黑夜法术 PSD 模式需要预加载的全部图层。 */
export function spellNightAssets(): string[] {
  return [SPELL_NIGHT_BASE_ASSET, ...Object.values(SPELL_NIGHT_PLATE_ASSET)];
}

/**
 * 2026-12-14 双色 / 神圣的「底色」层。
 * 作者这一版把法术模板改成了透明底（只含上下两个框 + 新阴影），所以底色单独出一张；
 * 渲染时与黑夜一样是「底色 + 模板」两段叠放。
 */
const SPELL_BASE_ASSET = {
  'red-white': 'cards/spells/bg-red-white.png',
  'red-green': 'cards/spells/bg-red-green.png',
  'blue-white': 'cards/spells/bg-blue-white.png',
  'blue-green': 'cards/spells/bg-blue-green.png',
  holy: 'cards/spells/bg-holy.png',
} as const;

export function spellBaseAsset(
  category: SpellCategory,
  color?: SpellColorChoice,
): string | undefined {
  if (category === 'holy') return SPELL_BASE_ASSET.holy;
  if (category === 'dual' && color && color in SPELL_BASE_ASSET) {
    return SPELL_BASE_ASSET[color as keyof typeof SPELL_BASE_ASSET];
  }
  return undefined;
}

export function spellBaseAssets(): string[] {
  return Object.values(SPELL_BASE_ASSET);
}

export function spellBackgroundAsset(
  category: SpellCategory,
  color?: SpellColorChoice,
): string | undefined {
  if (category === 'holy') return SPELL_BACKGROUND_ASSET.holy;
  if (category === 'dual' && color && color in SPELL_BACKGROUND_ASSET) {
    return SPELL_BACKGROUND_ASSET[color as keyof typeof SPELL_BACKGROUND_ASSET];
  }
  // 黑夜走「通用底纹 + 每色面板」两段叠放，见渲染器；这里不返回单张板
  return undefined;
}

export const SPELL_CATEGORY_LABEL: Record<SpellCategory, { zh: string; en: string }> = {
  night: { zh: '黑夜法术', en: 'Night Spell' },
  dual: { zh: '双色法术', en: 'Dual-Color Spell' },
  holy: { zh: '神圣法术', en: 'Holy Spell' },
};

export const TIMING_ICONS: TimingIcon[] = ['round', 'combat', 'heal', 'influence', 'movement', 'special'];
export const TIMING_LABEL: Record<TimingIcon, { zh: string; en: string }> = {
  round: { zh: '回合行动', en: 'Round Action' },
  combat: { zh: '战斗', en: 'Combat' },
  heal: { zh: '治疗', en: 'Heal' },
  influence: { zh: '影响力', en: 'Influence' },
  movement: { zh: '移动力', en: 'Movement' },
  special: { zh: '特殊', en: 'Special' },
};
export const TIMING_ASSET: Record<TimingIcon, string> = {
  round: 'timings/round.png',
  combat: 'timings/combat.png',
  heal: 'timings/heal.png',
  influence: 'timings/influence.png',
  movement: 'timings/movement.png',
  special: 'timings/special.png',
};

/** 时机数量上限：行动 5 / 神器 5；法术的 2 是「每段最多 2 个」（基本、强力各一段）。 */
export const TIMING_LIMIT = { action: 5, spell: 2, artifact: 5 } as const;

/**
 * 时机素材的**可见内容**相对图片左上角的包围盒。
 * 作者卡面上的图标是人工拖的，对齐的是“看见的图案”而不是图片框（素材四周有透明边），
 * 所以法术卡按可见左上角定位，不同素材之间才不会差 5~10px。
 * 数值由 `public/assets/timings/*.png` 的 alpha>24 包围盒实测。
 */
export const TIMING_VISIBLE_BOX: Record<TimingIcon, { x: number; y: number; width: number; height: number }> = {
  round: { x: 2, y: 2, width: 78, height: 84 },
  combat: { x: 2, y: 1, width: 75, height: 74 },
  heal: { x: 2, y: 2, width: 55, height: 70 },
  influence: { x: 1, y: 1, width: 72, height: 85 },
  movement: { x: 2, y: 2, width: 57, height: 74 },
  special: { x: 2, y: 1, width: 79, height: 76 },
};

/**
 * 法术时机：基本效果、强力效果**各自**最多 2 个（不是全卡共用 2 个）。
 * 老数据是一条共享列表（第 1 个放在基本、第 2 个放在强力），这里统一拆开。
 */
export function normalizeSpellTimings(record: {
  timings?: TimingIcon[];
  powerTimings?: TimingIcon[];
  timing?: TimingIcon;
  powerTiming?: TimingIcon;
}): { basic: TimingIcon[]; power: TimingIcon[] } {
  const limit = TIMING_LIMIT.spell;
  const unique = (list: TimingIcon[]) => [...new Set(list)].slice(0, limit);
  if (Array.isArray(record.powerTimings)) {
    return { basic: unique(record.timings ?? []), power: unique(record.powerTimings) };
  }
  const legacy = record.timings ?? [];
  if (legacy.length >= 2) return { basic: [legacy[0]], power: [legacy[1]] };
  if (legacy.length === 1) return { basic: [legacy[0]], power: [] };
  return {
    basic: record.timing ? [record.timing] : [],
    power: record.powerTiming ? [record.powerTiming] : [],
  };
}

/**
 * 2026-12-15 官方口径：普通部队（银色卡背）/ 精英部队（金色卡背）。
 * 内部 token 仍保留 basic / advanced，兼容既有项目数据。
 */
export const UNIT_TIER_LABEL: Record<CardTier, { zh: string; en: string }> = {
  basic: { zh: '普通部队', en: 'Regular Unit' },
  advanced: { zh: '精英部队', en: 'Elite Unit' },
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
  /** 背景板整张 822×1122；竖版。 */
  frame: { x: 0, y: 0, width: 822, height: 1122, radius: 0 },
  title1: { x: 186, y: 62, width: 520, height: 58 },
  text1: { x: 180, y: 164, width: 540, height: 310 },
  title2: { x: 186, y: 586, width: 520, height: 58 },
  /** 作者卡牌下段文字可写到约 y=1006；不能再用之前过短的框。 */
  text2: { x: 180, y: 680, width: 540, height: 326 },
  /**
   * 时机列锚点：第一个图标**可见左上角**（不是图片框、也不是中心）。
   * 数值取作者导出卡 1–40 张实测中位数（可见左上角 74,69 / 74,593），
   * 作者是人工拖的，逐张有 ±5px 浮动。
   */
  timing1: { x: 74, y: 69 },
  timing2: { x: 74, y: 593 },
  /** 同一段里多个时机自上而下的间距（基本/强力各最多 2 个）。 */
  timingGap: 6,
  /** 黑夜法术的程序绘制占位徽章；双色/神圣背景已带两枚徽章。 */
  medallion1: { x: 105, y: 300, radius: 54 },
  medallion2: { x: 105, y: 820, radius: 54 },
  number: { x: 790, y: 1090 },
};

/* ---------- 部队「招募地点」（2026-12-13） ---------- */

/**
 * 作者 `新基础部队.psd`「招募地点」组的 12 个图标。
 *
 * 导出必须用 Photoshop 烘焙：12 层都带 **外发光**，`ag-psd` 的 `layer.canvas` 不含图层效果，
 * 裸导出会丢光。管线：
 *   1) `scripts/export-recruit-locations-2026-12-13.ps1`（PS 烘焙，先复制文档，不动作者的原文档）
 *   2) `scripts/build-unit-recruit-assets-2026-12-13.mjs`（裁到发光包围盒 + 生成布局表）
 *
 * 摆放规则**不是** PSD 里作者放的位置，而是用 32 张原版卡参考图做模板匹配回归出来的：
 * 竖幅中线 x=108、单枚 y=428、多枚间距 44、绘制高度 46（等比）。斥候（多枚/特殊摆放）不参与回归。
 */
export type UnitRecruitLocation =
  | 'occupation'
  | 'tomb'
  | 'keep'
  | 'monastery'
  | 'magic-glade'
  | 'refugee-camp'
  | 'oasis'
  | 'mine'
  | 'city'
  | 'dungeon'
  | 'mage-tower'
  | 'village';

export const UNIT_RECRUIT_ICONS = unitRecruitLayout.icons as Record<
  UnitRecruitLocation,
  {
    zh: string;
    width: number;
    height: number;
    solidX: number;
    solidY: number;
    solidWidth: number;
    solidHeight: number;
  }
>;
export const UNIT_RECRUIT_LAYOUT = unitRecruitLayout.layout;
export const UNIT_RECRUIT_LOCATIONS = Object.keys(UNIT_RECRUIT_ICONS) as UnitRecruitLocation[];

/**
 * 招募地点的中英文名（英文取自官方规则书 / 项目术语表）：
 * - City / Keep / Mage Tower / Monastery / Magical Glade / Mine / Dungeon / Tomb /
 *   Village / Oasis：基础游戏与终极版规则书原词；
 * - Refugee Camp：Lost Legion 扩展（官方英文名）；
 * - Occupied Site：终极版规则书 `Occupied Sites`（作者扩展里的「侵占地点」）。
 * 项目术语表：`F:\dsh\MK\奥德赛\英文版\术语表.md`。
 */
export const UNIT_RECRUIT_LABEL: Record<UnitRecruitLocation, { zh: string; en: string }> = {
  occupation: { zh: '侵占地点', en: 'Occupied Site' },
  tomb: { zh: '墓穴', en: 'Tomb' },
  keep: { zh: '要塞', en: 'Keep' },
  monastery: { zh: '修道院', en: 'Monastery' },
  'magic-glade': { zh: '魔法林地', en: 'Magical Glade' },
  'refugee-camp': { zh: '难民营', en: 'Refugee Camp' },
  oasis: { zh: '绿洲', en: 'Oasis' },
  mine: { zh: '矿山', en: 'Mine' },
  city: { zh: '城市', en: 'City' },
  dungeon: { zh: '地下城', en: 'Dungeon' },
  'mage-tower': { zh: '法师塔', en: 'Mage Tower' },
  village: { zh: '乡村', en: 'Village' },
};

export function unitRecruitAsset(id: UnitRecruitLocation): string {
  return `unit/psd/recruit/${id}.png`;
}
export function unitRecruitAssets(): string[] {
  return UNIT_RECRUIT_LOCATIONS.map((id) => unitRecruitAsset(id));
}

/**
 * 按选中数量算每个图标的绘制矩形（页面坐标）。
 *
 * 位置与尺寸以作者 PSD 卡左侧竖幅的**实心安全区**为准：
 * - 基础 / 高级分别限制实心宽度，避免压到竖幅描边；
 * - 纵向把 band 等分成固定槽位，1 枚居中，2 枚在 1/4、3/4，3 枚在 1/6、1/2、5/6；
 * - 槽位只随数量变化，不随图标形状变化；替换图标不影响其它槽位，增删则按数量切换整套槽位。
 * 外发光只影响 drawImage 的裁切宽高，不参与定位。
 */
export function unitRecruitRects(
  ids: readonly UnitRecruitLocation[],
  tier: 'basic' | 'advanced' = 'basic',
): Array<{ id: UnitRecruitLocation; x: number; y: number; width: number; height: number }> {
  const layout = UNIT_RECRUIT_LAYOUT;
  const centerX = tier === 'advanced' ? layout.centerX.advanced : layout.centerX.basic;
  const maxWidth = tier === 'advanced' ? layout.width.advanced : layout.width.basic;
  const band = tier === 'advanced' ? layout.band.advanced : layout.band.basic;
  const { height } = layout;
  const count = ids.length;
  return ids.map((id, index) => {
    const icon = UNIT_RECRUIT_ICONS[id];
    const solidW = icon?.solidWidth || icon?.width || maxWidth;
    const solidH = icon?.solidHeight || icon?.height || height;
    const cropW = icon?.width || solidW;
    const cropH = icon?.height || solidH;
    const scale = Math.min(maxWidth / solidW, height / solidH);
    const centerY = band[0] + ((band[1] - band[0]) * (index + 0.5)) / count;
    return {
      id,
      x: centerX - (icon?.solidX ?? 0) * scale - (solidW * scale) / 2,
      y: centerY - (icon?.solidY ?? 0) * scale - (solidH * scale) / 2,
      width: cropW * scale,
      height: cropH * scale,
    };
  });
}

/* ---------- 神器排版（2026-12-13 改用作者模板） ---------- *//**
 * 作者 `卡牌模板.psd`「神器」组导出的整卡素材（`scripts/build-card-template-assets-2026-12-13.mjs`）：
 * 都是整张 822×1122 画布，渲染时 `drawImage(img, 0, 0)`。
 *
 * - `wood`        整张深棕木纹底（原 832×1663 @ −5,−280，已贴进卡面）；
 * - `panelDual`   **双效果**文本框：中间笔刷分界线 + 下半更深的羊皮纸（默认）；
 * - `panelSingle` 单效果文本框：统一色。
 */
export const ARTIFACT_PSD_ASSET = {
  wood: 'cards/artifacts/wood.png',
  panelDual: 'cards/artifacts/panel-dual.png',
  panelSingle: 'cards/artifacts/panel-single.png',
} as const;

/**
 * 神器版式（按作者面板实测）。
 * - 白标题牌包围盒 173,564 479×43，中心 (412,585)；
 * - 双效果分界线中心 y≈873：上段 606–866、下段 881–1057；
 * - 单效果时整段 606–1057。
 * 文本区水平居中于 412（x 120 + 584/2）。
 */
export const ARTIFACT_PSD_LAYOUT = {
  title: { x: 173, y: 564, width: 479, height: 43 },
  text1: { x: 120, y: 612, width: 584, height: 250 },
  text2: { x: 120, y: 884, width: 584, height: 170 },
  single: { x: 120, y: 612, width: 584, height: 442 },
  number: { x: 760, y: 1082 },
} as const;

/**
 * 2026-12-15：神器插画渐隐带，与行动 / 部队同套逻辑，围绕标题牌中心。
 * 标题牌 y=564..607 → 渐隐带 563..608（中线 585.5）。
 */
export const ARTIFACT_ART_FADE = {
  start: ARTIFACT_PSD_LAYOUT.title.y - 1,
  end: ARTIFACT_PSD_LAYOUT.title.y + ARTIFACT_PSD_LAYOUT.title.height + 1,
  center: ARTIFACT_PSD_LAYOUT.title.y + ARTIFACT_PSD_LAYOUT.title.height / 2,
} as const;

export function artifactPanelAsset(mode: 'dual' | 'single' = 'dual'): string {
  return mode === 'single' ? ARTIFACT_PSD_ASSET.panelSingle : ARTIFACT_PSD_ASSET.panelDual;
}

/**
 * 神器标题字号：与行动卡 / 法术卡统一为 42（作者三套模板的标题牌宽度相近：475 / 479）。
 * 只按标题牌**宽度**缩字，不受高度挤压 —— 之前用 `measureCenteredText` 同时按高度收，
 * 43px 高的标题牌把 40 号一路压到 26 号，看起来「小了一圈」。
 */
export const ARTIFACT_TITLE = {
  size: 42,
  maxWidth: 470,
  minSize: 26,
  /** 竖向居中盒半高；撑够一行 42 号（行高 ≈58）不会被压 */
  boxHalfHeight: 32,
} as const;

/** 神器卡 PSD 模式需要预加载的图层。 */
export function artifactPsdLayerAssets(): string[] {
  return [ARTIFACT_PSD_ASSET.wood, ARTIFACT_PSD_ASSET.panelDual, ARTIFACT_PSD_ASSET.panelSingle];
}

/* ---------- 神器排版（竖版，旧的程序绘制版式，保留给缺素材时的回退） ---------- */

export const ARTIFACT_LAYOUT = {
  frame: { x: 10, y: 10, width: 802, height: 1102, radius: 24 },
  art: { x: 18, y: 18, width: 786, height: 512, radius: 14 },
  title: { x: 82, y: 546, width: 658, height: 64 },
  body: { x: 72, y: 622, width: 678, height: 430, radius: 10 },
  text1: { x: 104, y: 662, width: 614, height: 128 },
  divider: { x: 128, y: 818, width: 566 },
  text2: { x: 104, y: 852, width: 614, height: 150 },
  icons: { x: 50, y: 46, width: 90, gap: 8 },
  number: { x: 742, y: 1068 },
};

/* ---------- 部队排版（竖版） ---------- */

type UnitPricePart = 'single' | 'tens' | 'units';
interface UnitPriceRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export const UNIT_PRICE_LAYOUT = unitPriceLayout as Record<UnitPricePart, Record<string, UnitPriceRect>>;

/** 作者 2026-12-08「效果分割线」：横坐标/宽度固定，纵坐标由效果文本自适应。 */
export const UNIT_EFFECT_DIVIDER = unitEffectDivider as {
  asset: string;
  x: number;
  y: number;
  width: number;
  height: number;
};
export const MAX_UNIT_EFFECTS = 4;

/**
 * 2026-12-09 作者 PSD「魔力」图层：红 / 白 / 绿 / 蓝。
 * 2026-12-14 晚补充：金 / 黑（图标来自「魔力招募」智能对象的同名组合）。
 */
export const UNIT_MAGIC_COLORS = ['red', 'white', 'green', 'blue', 'gold', 'black'] as const satisfies readonly UnitMagicColor[];
export const UNIT_MAGIC_LABEL: Record<UnitMagicColor, { zh: string; en: string }> = {
  red: { zh: '红', en: 'Red' },
  white: { zh: '白', en: 'White' },
  green: { zh: '绿', en: 'Green' },
  blue: { zh: '蓝', en: 'Blue' },
  gold: { zh: '金', en: 'Gold' },
  black: { zh: '黑', en: 'Black' },
};
export const UNIT_MAGIC_LAYOUT = unitMagicLayout as {
  x: number;
  y: number;
  width: number;
  height: number;
};
export function unitMagicAsset(color: UnitMagicColor): string {
  return `unit/psd/magic/${color}.png`;
}
export function unitMagicAssets(): string[] {
  return UNIT_MAGIC_COLORS.map((color) => unitMagicAsset(color));
}

/** 2026-12-14 晚：部队效果「行动图标」（作者 PSD「行动图标」组）。 */
interface UnitActionLayer {
  asset: string;
  x: number;
  y: number;
  width: number;
  height: number;
}
export const UNIT_ACTION_LAYOUT = unitActionLayout as Record<UnitActionIcon, UnitActionLayer>;
export const UNIT_ACTION_ICONS = [
  'attack',
  'ice-attack',
  'fire-attack',
  'ice-fire-attack',
  'block',
  'attack-or-block',
  'move',
  'heal',
  'ice-block',
  'siege-attack',
  'siege-fire-attack',
  'siege-ice-attack',
  'siege-ice-fire-attack',
  'ice-attack-or-block',
  'mana-gain-green',
  'mana-gain-blue',
  'mana-gain-red',
  'mana-gain-white',
  'fire-block',
  'fire-attack-or-block',
  'ice-fire-block',
  'ice-fire-attack-or-block',
  'clear-shield',
  'influence',
  'ranged-ice-attack',
  'ranged-fire-attack',
  'ranged-ice-fire-attack',
  'ranged-attack',
] as const satisfies readonly UnitActionIcon[];
export const UNIT_ACTION_LABEL: Record<UnitActionIcon, { zh: string; en: string }> = {
  attack: { zh: '攻击', en: 'Attack' },
  'ice-attack': { zh: '寒冰攻击', en: 'Ice Attack' },
  'fire-attack': { zh: '火焰攻击', en: 'Fire Attack' },
  'ice-fire-attack': { zh: '冰火攻击', en: 'Ice/Fire Attack' },
  block: { zh: '格挡', en: 'Block' },
  'attack-or-block': { zh: '攻击或格挡', en: 'Attack or Block' },
  move: { zh: '移动力', en: 'Move' },
  heal: { zh: '治疗', en: 'Heal' },
  'ice-block': { zh: '寒冰格挡', en: 'Ice Block' },
  'siege-attack': { zh: '攻城攻击', en: 'Siege Attack' },
  'siege-fire-attack': { zh: '攻城火焰攻击', en: 'Siege Fire Attack' },
  'siege-ice-attack': { zh: '攻城寒冰攻击', en: 'Siege Ice Attack' },
  'siege-ice-fire-attack': { zh: '攻城冰火攻击', en: 'Siege Ice/Fire Attack' },
  'ice-attack-or-block': { zh: '寒冰攻击或格挡', en: 'Ice Attack or Block' },
  'mana-gain-green': { zh: '魔力收获绿', en: 'Mana Gain (Green)' },
  'mana-gain-blue': { zh: '魔力收获蓝', en: 'Mana Gain (Blue)' },
  'mana-gain-red': { zh: '魔力收获红', en: 'Mana Gain (Red)' },
  'mana-gain-white': { zh: '魔力收获白', en: 'Mana Gain (White)' },
  'fire-block': { zh: '火焰格挡', en: 'Fire Block' },
  'fire-attack-or-block': { zh: '火焰攻击或格挡', en: 'Fire Attack or Block' },
  'ice-fire-block': { zh: '冰火格挡', en: 'Ice/Fire Block' },
  'ice-fire-attack-or-block': { zh: '冰火攻击或格挡', en: 'Ice/Fire Attack or Block' },
  'clear-shield': { zh: '透明盾徽', en: 'Clear Shield' },
  influence: { zh: '影响力', en: 'Influence' },
  'ranged-ice-attack': { zh: '远程寒冰攻击', en: 'Ranged Ice Attack' },
  'ranged-fire-attack': { zh: '远程火焰攻击', en: 'Ranged Fire Attack' },
  'ranged-ice-fire-attack': { zh: '远程冰火攻击', en: 'Ranged Ice/Fire Attack' },
  'ranged-attack': { zh: '远程攻击', en: 'Ranged Attack' },
};
export function unitActionAsset(id: UnitActionIcon): string {
  return UNIT_ACTION_LAYOUT[id].asset;
}
export function unitActionAssets(): string[] {
  return UNIT_ACTION_ICONS.map((id) => unitActionAsset(id));
}

/**
 * 2026-12-09 部队特殊标记：无法特殊招募（低/高两色）/ x2 / +-。
 * 2026-12-14 新增「魔力招募」智能对象 5 个组合：红/白/绿/蓝/全魔力（见 unit-status-layout.json）。
 */
interface UnitStatusLayer {
  asset: string;
  x: number;
  y: number;
  width: number;
  height: number;
}
export const UNIT_STATUS_LAYOUT = unitStatusLayout as {
  'cannot-recruit': { low: UnitStatusLayer; high: UnitStatusLayer; x: number; y: number; width: number; height: number };
} & Record<Exclude<UnitStatusMarker, 'cannot-recruit'>, UnitStatusLayer>;
export const UNIT_STATUS_MARKERS = [
  'cannot-recruit',
  'x2',
  'plus-minus',
  'mana-recruit-red',
  'mana-recruit-white',
  'mana-recruit-green',
  'mana-recruit-blue',
  'mana-recruit-gold',
  'mana-recruit-black',
  'mana-recruit-all',
] as const satisfies readonly UnitStatusMarker[];
export const UNIT_STATUS_LABEL: Record<UnitStatusMarker, { zh: string; en: string }> = {
  'cannot-recruit': { zh: '无法特殊招募', en: 'Cannot special recruit' },
  x2: { zh: 'x2', en: 'x2' },
  'plus-minus': { zh: '+-', en: '+-' },
  'mana-recruit-red': { zh: '魔力招募（红）', en: 'Mana Recruit (Red)' },
  'mana-recruit-white': { zh: '魔力招募（白）', en: 'Mana Recruit (White)' },
  'mana-recruit-green': { zh: '魔力招募（绿）', en: 'Mana Recruit (Green)' },
  'mana-recruit-blue': { zh: '魔力招募（蓝）', en: 'Mana Recruit (Blue)' },
  'mana-recruit-gold': { zh: '魔力招募（金）', en: 'Mana Recruit (Gold)' },
  'mana-recruit-black': { zh: '魔力招募（黑）', en: 'Mana Recruit (Black)' },
  'mana-recruit-all': { zh: '魔力招募（全魔力）', en: 'Mana Recruit (All Mana)' },
};
export function unitStatusAsset(marker: UnitStatusMarker, tier: CardTier): string {
  if (marker === 'cannot-recruit') {
    return UNIT_STATUS_LAYOUT['cannot-recruit'][tier === 'advanced' ? 'high' : 'low'].asset;
  }
  return UNIT_STATUS_LAYOUT[marker].asset;
}
export function unitStatusLayer(marker: UnitStatusMarker, tier: CardTier): UnitStatusLayer {
  if (marker === 'cannot-recruit') {
    return UNIT_STATUS_LAYOUT['cannot-recruit'][tier === 'advanced' ? 'high' : 'low'];
  }
  return UNIT_STATUS_LAYOUT[marker];
}
/** 多枚特殊标记之间的横向间距（设计像素）。 */
export const UNIT_STATUS_GAP = 8;

/**
 * 一张卡上最多能放几个特殊标记。
 *
 * 固化说明（2026-12-14）：新增标记类型**不需要改这里**——只要
 * ① `UnitStatusMarker` 加一个 id；② `UNIT_STATUS_MARKERS` 加一行；
 * ③ `UNIT_STATUS_LABEL` 加中英文；④ `src/data/unit-status-layout.json` 加该 id 的
 * `{ asset, x, y, width, height }`；⑤ 放好素材 PNG；⑥ schema 的枚举同步加一项。
 * 摆放会自动接在「上一枚右边缘 + UNIT_STATUS_GAP」，纵坐标用它自己的 y。
 */
export const UNIT_STATUS_MAX = 3;

/**
 * 2026-12-14 特殊标记可多选：第 1 枚沿用各自的固定坐标（作者 PSD 位置），
 * 之后的依次往右排（纵坐标仍是各自固定的 y），横坐标 = 上一枚右边缘 + 间距。
 */
export function unitStatusMarkerLayers(
  markers: readonly UnitStatusMarker[],
  tier: CardTier,
): UnitStatusLayer[] {
  const out: UnitStatusLayer[] = [];
  let cursor = Number.NEGATIVE_INFINITY;
  markers.forEach((marker, index) => {
    const layer = unitStatusLayer(marker, tier);
    const x = index === 0 ? layer.x : cursor + UNIT_STATUS_GAP;
    out.push({ ...layer, x });
    cursor = x + layer.width;
  });
  return out;
}

export function unitStatusAssets(): string[] {
  const assets = new Set<string>();
  for (const marker of UNIT_STATUS_MARKERS) {
    for (const tier of ['basic', 'advanced'] as const) assets.add(unitStatusAsset(marker, tier));
  }
  return [...assets];
}

/**
 * 2026-12-13 作者 `物料/基础部队效果魔力蒙版.psd`：效果区域的魔力底色。
 *
 * 每条效果选了魔力颜色后，除左侧魔力图标外，该效果**所在的纵向色带**整块换成对应颜色纹理。
 * 色带以效果分割线为界：第一条从 `box.top` 起，最后一条到 `box.bottom` 止（所以「只有一条效果」
 * 时整块对话框都会被铺满，和作者的单一效果样张一致）。纹理是整张 822×1122 画布，1:1 叠放。
 *
 * 纹理只盖住羊皮纸；作者另给了「普通部队 拷贝」装饰层（横幅 / 标题牌 / 藤蔓），
 * 导出时转成 `ornaments.png` 的镂空 alpha，渲染时把本 tier 的牌框按它盖回去，
 * 否则底色会糊掉藤蔓和标题牌。
 */
interface UnitMagicBgLayout {
  box: { top: number; bottom: number };
  assets: Record<UnitMagicColor, string>;
  ornaments: string;
}
export const UNIT_MAGIC_BG = unitMagicBg as UnitMagicBgLayout;
/**
 * 色带在效果分割线处的渐隐。
 * 手法与插画渐隐一致（`UNIT_ART_FADE` 584→636，52px 的线性渐变 + `destination-in`），
 * **`length` 是渐隐区总长度，以分割线为中点上下各占一半**（作者要求分界线当渐变中线）。
 * 实际半宽还会被「相邻色带高度 × maxRatio」压住，保证每条带还留着实心区。
 */
export const UNIT_MAGIC_BG_FADE = { length: 40, maxRatio: 0.45 } as const;
/**
 * 2026-12-14 晚：部队效果魔力颜色加了金/黑。金/黑的效果底色素材目前是 822×1122 全透明占位
 * （`magic-bg/gold.png` / `black.png`，等于无色）；作者以后提供真实纹理时，直接覆盖这两个文件即可。
 */
export function unitMagicBgAsset(color: UnitMagicColor): string {
  return UNIT_MAGIC_BG.assets[color];
}
export function unitMagicBgAssets(): string[] {
  return [...UNIT_MAGIC_COLORS.map((color) => unitMagicBgAsset(color)), UNIT_MAGIC_BG.ornaments];
}

export function unitPriceAsset(part: UnitPricePart, digit: number): string {
  return `unit/psd/price/${part}-${digit}.png`;
}
export function unitPriceAssets(): string[] {
  const files: string[] = [];
  for (const part of ['single', 'tens', 'units'] as const) {
    for (const digit of Object.keys(UNIT_PRICE_LAYOUT[part])) {
      files.push(unitPriceAsset(part, Number(digit)));
    }
  }
  return files;
}

/**
 * 2026-12-06 作者新部队 PSD（`新部队/新基础部队.psd`）导出的完整图层：
 * 每张 PNG 都是 822×1122 整张画布，图层内容保持 PSD 里的相对坐标，
 * 渲染时一律 drawImage(img, 0, 0)，不要再缩放/移位。
 */
export const UNIT_PSD_ASSET = {
  background: { basic: 'unit/psd/base-bg.png', advanced: 'unit/psd/advanced-bg.png' },
  frame: { basic: 'unit/psd/base-frame.png', advanced: 'unit/psd/advanced-frame.png' },
  cost: { basic: 'unit/psd/cost-normal.png', advanced: 'unit/psd/cost-advanced.png' },
  armour: 'unit/psd/armour.png',
  level: {
    1: 'unit/psd/level-1.png',
    2: 'unit/psd/level-2.png',
    3: 'unit/psd/level-3.png',
    4: 'unit/psd/level-4.png',
    5: 'unit/psd/level-5.png',
  } as Record<CardLevel, string>,
} as const;

/**
 * 奥德赛部队的背面占位：先用普通/精英的通用部队卡背景，不额外加框或信息。
 * 作者后续提供专用背面图片后，只需替换这里的路径（预览与导出共用）。
 */
export const ODYSSEY_UNIT_BACK_ASSETS: Record<CardTier, string> = {
  basic: UNIT_PSD_ASSET.background.basic,
  advanced: UNIT_PSD_ASSET.background.advanced,
};

export function odysseyUnitBackAsset(tier: CardTier): string {
  return ODYSSEY_UNIT_BACK_ASSETS[tier];
}

/** 部队卡 PSD 模式需要预加载的全部图层。 */
export function unitPsdLayerAssets(): string[] {
  return [
    ...Object.values(UNIT_PSD_ASSET.background),
    ...Object.values(UNIT_PSD_ASSET.frame),
    ...Object.values(UNIT_PSD_ASSET.cost),
    UNIT_PSD_ASSET.armour,
    ...Object.values(UNIT_PSD_ASSET.level),
    ...unitPriceAssets(),
    UNIT_EFFECT_DIVIDER.asset,
    ...unitMagicAssets(),
    ...unitMagicBgAssets(),
    ...unitActionAssets(),
    ...unitStatusAssets(),
    ...unitRecruitAssets(),
    ...unitResistanceAssets(),
  ];
}

/**
 * 护甲：作者 PSD 里 Armour 图层的可见区域（alpha>8 口径）。
 * 2026-12-14 作者把 `新基础部队.psd` 的「护甲/Armour」图层移到 (603,402) 173×159，
 * 可见框随之变为 (611,406) 157×147；数值仍用敌人图标的现成渲染图。
 */
export const UNIT_ARMOUR_BOX = { x: 611, y: 406, width: 157, height: 147 };
/** 敌人护甲图（enemy/baked/armour/<值>.png）的图片尺寸与可见内边距。 */
const ENEMY_ARMOUR_IMAGE = { width: 106, height: 102, insetX: 5, insetY: 7, visibleWidth: 96, visibleHeight: 90 };

export function enemyArmourAsset(value: number): string {
  return `enemy/baked/armour/${value}.png`;
}

/** 把敌人护甲图按作者 Armour 图层的可见框缩放对齐（保持原生比例）。 */
export function unitArmourDrawRect(): { x: number; y: number; width: number; height: number } {
  const scale = UNIT_ARMOUR_BOX.height / ENEMY_ARMOUR_IMAGE.visibleHeight;
  return {
    x: UNIT_ARMOUR_BOX.x - ENEMY_ARMOUR_IMAGE.insetX * scale,
    y: UNIT_ARMOUR_BOX.y - ENEMY_ARMOUR_IMAGE.insetY * scale,
    width: ENEMY_ARMOUR_IMAGE.width * scale,
    height: ENEMY_ARMOUR_IMAGE.height * scale,
  };
}

/* ---------- 部队抗性（2026-12-14） ---------- */

export const UNIT_RESISTANCES: readonly UnitResistance[] = ['physical', 'ice', 'fire', 'resistant', 'city'];
const UNIT_RESISTANCE_ICON_ID: Record<UnitResistance, string> = {
  physical: 'resist.physical',
  ice: 'resist.ice',
  fire: 'resist.fire',
  resistant: 'def.resistant',
  city: 'def.city',
};
export const UNIT_RESISTANCE_LABEL: Record<UnitResistance, { zh: string; en: string }> = {
  physical: { zh: '物理抗性', en: 'Physical Resistance' },
  ice: { zh: '冰抗性', en: 'Ice Resistance' },
  fire: { zh: '火抗性', en: 'Fire Resistance' },
  resistant: { zh: '耐药性', en: 'Potion Resistance' },
  city: { zh: '城防', en: 'Fortified City' },
};

/**
 * 护甲 1–29 的数字差异像素联合下缘（设计坐标，旧实测约 548.97）。
 * 2026-12-14 护甲可见框整体上移 27px → 549 − 27 = 522。
 */
export const UNIT_ARMOUR_NUMBER_BOTTOM = 522;
/**
 * 部队抗性（2026-12-14 作者手工定位）：`新基础部队.psd` 的「护甲」组里有 3 枚
 * `Resistence - Blue` 作定位标准（完整图层 82×75，可见框 alpha>8 为 77×70）。
 * 顺序为中、左、右：1 枚 → 中；2 枚 → 中、左；3 枚 → 中、左、右。
 * 位置与尺寸对 1–3 枚都固定（绝对定位），不再随数量变化。
 */
export const UNIT_RESISTANCE_LAYOUT = {
  max: 3,
  slots: [
    { x: 669, y: 537, width: 77, height: 70 }, // 中（PSD 图层 666,533）
    { x: 628, y: 512, width: 77, height: 70 }, // 左（PSD 图层 625,508）
    { x: 697, y: 503, width: 77, height: 70 }, // 右（PSD 图层 694,499）
  ],
  /** 个别抗性的额外缩放（槽位与中心不变）：2026-12-14 作者选定耐药性 75%（选项 E）。 */
  iconScale: { resistant: 0.75 } as Partial<Record<UnitResistance, number>>,
} as const;

interface UnitResistanceRect {
  id: UnitResistance;
  asset: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** 真实 alpha 可见区域，用于对齐和遮挡验收。 */
  visible: { x: number; y: number; width: number; height: number; centerX: number; centerY: number };
}

function unitResistanceAsset(id: UnitResistance): string {
  return ICONS[UNIT_RESISTANCE_ICON_ID[id]].asset;
}
export function unitResistanceAssets(): string[] {
  return UNIT_RESISTANCES.map((id) => unitResistanceAsset(id));
}

/** 按作者 PSD 的 3 个绝对槽位依次放置（中→左→右）；不同素材按真实可见框等比缩放并对齐槽心。 */
export function unitResistanceRects(ids: readonly UnitResistance[]): UnitResistanceRect[] {
  const selected = ids.filter((id) => UNIT_RESISTANCES.includes(id)).slice(0, UNIT_RESISTANCE_LAYOUT.max);
  return selected.map((id, index) => {
    const slot = UNIT_RESISTANCE_LAYOUT.slots[index];
    const iconId = UNIT_RESISTANCE_ICON_ID[id];
    const icon = ICONS[iconId];
    const measured = getIconShape(iconId);
    const shape = measured ?? {
      width: icon.width,
      height: icon.height,
      visible: { left: 0, top: 0, right: icon.width, bottom: icon.height },
    };
    const visibleWidth = shape.visible.right - shape.visible.left;
    const visibleHeight = shape.visible.bottom - shape.visible.top;
    const scale = Math.min(slot.width / visibleWidth, slot.height / visibleHeight)
      * (UNIT_RESISTANCE_LAYOUT.iconScale[id] ?? 1);
    const scaledVisibleWidth = visibleWidth * scale;
    const scaledVisibleHeight = visibleHeight * scale;
    const centerX = slot.x + slot.width / 2;
    const centerY = slot.y + slot.height / 2;
    return {
      id,
      asset: unitResistanceAsset(id),
      x: centerX - (shape.visible.left + visibleWidth / 2) * scale,
      y: centerY - (shape.visible.top + visibleHeight / 2) * scale,
      width: shape.width * scale,
      height: shape.height * scale,
      visible: {
        x: centerX - scaledVisibleWidth / 2,
        y: centerY - scaledVisibleHeight / 2,
        width: scaledVisibleWidth,
        height: scaledVisibleHeight,
        centerX,
        centerY,
      },
    };
  });
}

/** 部队插画的渐隐带：以标题牌中心 610 为中线，584→636 淡出（与行动卡同一套做法）。 */
export const UNIT_ART_FADE = { start: 584, end: 636, center: 610 };

/** PSD 模式下的文字位置（按作者模板量取：标题牌 / 羊皮纸 / 费用徽章）。 */
export const UNIT_PSD_LAYOUT = {
  title: { x: 183, y: 585, width: 480, height: 50 },
  text: { x: 205, y: 660, width: 548, height: 380 },
  cost: { x: 137, y: 135 },
  number: { x: 760, y: 1082 },
};

/** 带魔力图标的效果文字列：从图标右侧 8px 开始，右侧边界与普通正文相同。 */
export const UNIT_MAGIC_TEXT_LEFT = UNIT_MAGIC_LAYOUT.x + UNIT_MAGIC_LAYOUT.width + 8;
export const UNIT_MAGIC_TEXT_WIDTH =
  UNIT_PSD_LAYOUT.text.x + UNIT_PSD_LAYOUT.text.width - UNIT_MAGIC_TEXT_LEFT;

interface UnitEffectTextColumn {
  left: number;
  width: number;
}

/**
 * 2026-12-14 晚：效果行的文字列。左边放「魔力图标（可选）+ 行动图标（可选）」，
 * 文字从最右图标右侧 8px 开始，右边界始终是正文右边界 753。
 *  - 无图标：205 / 548；
 *  - 只有魔力：243 / 510；
 *  - 有行动：按行动图标的 PSD 固定 x + 宽 + 8（不同图标宽度不同，所以文字起点可变）。
 */
export function unitEffectTextColumn(entry: {
  magic?: UnitMagicColor;
  action?: UnitActionIcon;
}): UnitEffectTextColumn {
  const text = UNIT_PSD_LAYOUT.text;
  let left = text.x;
  if (entry.magic) left = Math.max(left, UNIT_MAGIC_TEXT_LEFT);
  if (entry.action) {
    const layer = UNIT_ACTION_LAYOUT[entry.action];
    left = Math.max(left, layer.x + layer.width + 8);
  }
  return { left, width: text.x + text.width - left };
}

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
