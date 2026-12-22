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

/** 左上角时机图标（作者素材：回合行动/战斗/治疗/影响力/移动力/特殊）。 */
export type TimingIcon = 'round' | 'combat' | 'heal' | 'influence' | 'movement' | 'special';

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
  /**
   * 基本效果左侧的时机，最多 2 个，自上而下排列。
   * 旧数据里这一串是「第 1 个=基本、第 2 个=强力」的共享列表，载入时由
   * `normalizeSpellTimings` 拆到 `timings` / `powerTimings`。
   */
  timings: TimingIcon[];
  /** 强力效果左侧的时机，最多 2 个，自上而下排列。 */
  powerTimings: TimingIcon[];
  /** @deprecated 旧版基本时机；载入时迁移到 timings。 */
  timing?: TimingIcon;
  /** @deprecated 旧版强力时机；载入时迁移到 timings。 */
  powerTiming?: TimingIcon;
  /** 基本效果文字。 */
  basicText: string;
  /** 强力效果文字。 */
  powerText: string;
  /** @deprecated 旧版单段正文；载入时拆分为 basicText/powerText。 */
  bodyText?: string;
  /** 2026-12-13 瘴气符文：文本高亮区间（field 用 basicText / powerText）。 */
  highlights?: import('./highlight').TextHighlight[];
  notes?: string;
  /** 打印份数（导出时按份数重复，编号连续）；默认 1 */
  quantity?: number;
}

/** 神器插画：导入图 + 拖动/缩放偏移；可选 x/y/width/height 支持作者整幅 PSD 图层。 */
interface ArtifactArt {
  assetId: string;
  dataUrl?: string;
  offsetX?: number;
  offsetY?: number;
  scale?: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

export interface ArtifactRecord {
  schemaVersion: 1;
  id: string;
  number: string;
  title: string;
  /** 2026-12-15：可选插画，铺满全卡、位于正文面板下层，并在标题牌附近渐隐。 */
  art?: ArtifactArt;
  /** 神器左上角时机，最多 5 个，从上到下排列。 */
  timings: TimingIcon[];
  /** @deprecated 旧版“手”图标；载入时迁移到 timings 的 heal。 */
  hand?: boolean;
  /** @deprecated 旧版“剑”图标；载入时迁移到 timings 的 combat。 */
  combat?: boolean;
  basicText: string;
  powerText: string;
  /**
   * 2026-12-13 神器模板有两种：`dual`（双效果，中间有分界线、下半更深，默认）
   * 与 `single`（整段一块）。决定用哪张作者面板，以及是否渲染强化效果文本。
   */
  effectMode?: 'dual' | 'single';
  /** 2026-12-13 瘴气符文：文本高亮区间（field 用 basicText / powerText）。 */
  highlights?: import('./highlight').TextHighlight[];
  notes?: string;
  /** 打印份数（导出时按份数重复，编号连续）；默认 1 */
  quantity?: number;
}

interface UnitArt {
  assetId: string;
  dataUrl?: string;
  offsetX?: number;
  offsetY?: number;
  scale?: number;
}
export type UnitMagicColor = 'red' | 'white' | 'green' | 'blue' | 'gold' | 'black';
/** 2026-12-14 晚：部队效果的行动图标（来自作者 PSD「行动图标」组）。 */
export type UnitActionIcon =
  | 'attack'
  | 'ice-attack'
  | 'fire-attack'
  | 'ice-fire-attack'
  | 'block'
  | 'attack-or-block'
  | 'move'
  | 'heal'
  | 'ice-block'
  | 'siege-attack'
  | 'siege-fire-attack'
  | 'siege-ice-attack'
  | 'siege-ice-fire-attack'
  | 'ice-attack-or-block'
  | 'mana-gain-green'
  | 'mana-gain-blue'
  | 'mana-gain-red'
  | 'mana-gain-white'
  | 'fire-block'
  | 'fire-attack-or-block'
  | 'ice-fire-block'
  | 'ice-fire-attack-or-block'
  | 'clear-shield'
  | 'influence'
  | 'ranged-ice-attack'
  | 'ranged-fire-attack'
  | 'ranged-ice-fire-attack'
  | 'ranged-attack';
export type UnitStatusMarker =
  | 'cannot-recruit'
  | 'x2'
  | 'plus-minus'
  | 'mana-recruit-red'
  | 'mana-recruit-white'
  | 'mana-recruit-green'
  | 'mana-recruit-blue'
  | 'mana-recruit-gold'
  | 'mana-recruit-black'
  | 'mana-recruit-all';
/** 部队抗性：原版物理 / 冰 / 火，扩展耐药性 / 城防。 */
export type UnitResistance = 'physical' | 'ice' | 'fire' | 'resistant' | 'city';

export interface UnitRecord {
  schemaVersion: 1;
  id: string;
  number: string;
  title: string;
  /**
   * 部队类型：basic = 普通部队（Regular Unit，银色卡背）/ advanced = 精英部队（Elite Unit，金色卡背）。
   * token 保留 basic/advanced 以兼容旧项目数据。
   */
  tier: CardTier;
  /** 左上圆形费用；参考卡为 5 等数字。 */
  cost: number;
  /** 右上等级；部队有 1–5，使用与行动卡相同的等级角标素材。 */
  level: CardLevel;
  /** 右侧盾牌数字（旧字段，兼容 2026-12-06 前的记录；新记录用 armour）。 */
  defence?: number;
  /** 护甲值 1–29：与敌人图标的护甲一致，渲染时用 enemy/baked/armour/<值>.png。 */
  armour?: number;
  /** 2026-12-14：抗性最多 3 项；沿护甲下缘自适应环绕并轻微覆盖盾缘，不遮挡数字。 */
  resistances?: UnitResistance[];
  /** 2026-12-06 部队插画：导入的图片 + 拖动/缩放偏移（渲染时铺满全卡并按渐隐线淡出）。 */
  art?: UnitArt;
  bodyText: string;
  /**
   * 2026-12-08：部队效果 1–4 条（按种类）。
   * 新数据以此为准；旧数据只有 bodyText，载入时按空行拆分补 effects。
   */
  effects?: string[];
  /** 2026-12-09：与 effects 平行，每个效果对应的魔力颜色；null/缺省=无。 */
  effectMagic?: Array<UnitMagicColor | null>;
  /** 2026-12-14 晚：与 effects 平行，每个效果对应的行动图标；null/缺省=无。 */
  effectActions?: Array<UnitActionIcon | null>;
  /** @deprecated 2026-12-14 起用 statusMarkers（可多选）；旧字段仍读，渲染时归一。 */
  statusMarker?: UnitStatusMarker;
  /** 2026-12-14：部队特殊标记可多选，按勾选顺序从左往右排（纵坐标沿用各自的固定值）。 */
  statusMarkers?: UnitStatusMarker[];
  notes?: string;
  /** 打印份数（导出时按份数重复，编号连续）；默认 1 */
  quantity?: number;
  /** 2026-12-06 瘴气符文：按段内字符区间记录的高亮框 */
  highlights?: import('./highlight').TextHighlight[];
  /**
   * 2026-12-13 招募地点：最多 3 个、互不重复；图标画在左侧竖幅上（位置见 UNIT_RECRUIT_LAYOUT）。
   */
  recruits?: import('./template').UnitRecruitLocation[];
  /**
   * 2026-12-16 奥德赛部队：勾选后卡牌带背面，编辑器正背面同屏显示。
   * 背面内容与专用图片后续开发；当前预览/导出先用通用部队卡背景占位。
   */
  odysseyUnit?: boolean;
}
