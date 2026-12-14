/** 法术 / 神器 / 部队卡原型渲染（程序绘制占位，不依赖实际素材）。 */

import { canvasToJpegDataUrl } from '../export-jpeg';
import { localizePlaceholder } from '../psd/layer-labels';
import { bodyFont, bodyScale, getFontLang, numeralFont, titleFont, titleScale } from '../fonts';
import { drawTimingStack } from '../timing';
import {
  ARTIFACT_LAYOUT,
  ARTIFACT_PSD_ASSET,
  ARTIFACT_PSD_LAYOUT,
  ARTIFACT_TITLE,
  artifactPanelAsset,
  CARD_COLORS,
  SPELL_LAYOUT,
  SPELL_NIGHT_BASE_ASSET,
  SPELL_SIZE,
  spellBaseAsset,
  spellNightPlateAsset,
  SPELL_TRIM,
  TIMING_ASSET,
  TIMING_LIMIT,
  TIMING_VISIBLE_BOX,
  UNIT_LAYOUT,
  UNIT_ARMOUR_BOX,
  UNIT_ART_FADE,
  UNIT_PSD_ASSET,
  UNIT_PSD_LAYOUT,
  UNIT_PRICE_LAYOUT,
  UNIT_EFFECT_DIVIDER,
  UNIT_MAGIC_LABEL,
  UNIT_MAGIC_LAYOUT,
  UNIT_MAGIC_BG,
  UNIT_MAGIC_BG_FADE,
  UNIT_ACTION_LABEL,
  UNIT_ACTION_LAYOUT,
  UNIT_RECRUIT_LAYOUT,
  unitRecruitAsset,
  unitRecruitRects,
  UNIT_RESISTANCE_LABEL,
  unitResistanceRects,
  UNIT_STATUS_LABEL,
  unitEffectTextColumn,
  unitActionAsset,
  unitMagicAsset,
  unitMagicBgAsset,
  unitPriceAsset,
  unitStatusMarkerLayers,
  UNIT_STATUS_MAX,
  enemyArmourAsset,
  unitArmourDrawRect,
  PORTRAIT_SIZE,
  UNIT_TIER_FRAME,
  levelBadgeAsset,
  normalizeSpellTimings,
  spellBackgroundAsset,
} from './template';
import {
  drawCenteredText,
  drawCornerFlourish,
  drawDivider,
  drawHolyMedallion,
  drawLeftText,
  drawMedallion,
  drawParchment,
  drawPlaceholderArt,
  measureCenteredText,
  measureLeftText,
  shieldPath,
  shade,
  readableOn,
  strokeRoundRect,
} from './draw';
import { psBodyFont, psCardNumberFont, psNumeralFont, psTitleFont } from '../psd/text';
import { layoutUnitEffects, unitEffectEntries, unitMagicBgBands } from './unit-effects';
import { drawHighlightRect, HIGHLIGHT_STYLE } from './highlight';
import type { TextHighlight } from './highlight';

/**
 * 卡面正文的排版参数（供界面上的「拖选命中测试」复用）。
 * 与渲染器里 `drawCenteredText` 的实参**必须是同一份**，否则选区会和文字错位。
 */
export interface CardTextBlock {
  cx: number;
  top: number;
  maxWidth: number;
  maxHeight: number;
  fontFamily: string;
  startSize: number;
  minSize: number;
  weight: string;
  lineHeightFactor: number;
}

/** 法术卡：基本 / 强力效果两块。 */
export function spellTextBlock(field: 'basicText' | 'powerText'): CardTextBlock {
  const box = field === 'basicText' ? SPELL_LAYOUT.text1 : SPELL_LAYOUT.text2;
  return {
    cx: box.x + box.width / 2,
    top: box.y,
    maxWidth: box.width,
    maxHeight: box.height,
    fontFamily: bodyFont(),
    startSize: Math.round(29 * bodyScale()),
    minSize: 16,
    weight: '700',
    lineHeightFactor: 1.43,
  };
}

/** 神器卡：单效果模板整段一块，双效果模板上下两块。 */
export function artifactTextBlock(
  field: 'basicText' | 'powerText',
  effectMode: 'dual' | 'single' = 'dual',
): CardTextBlock {
  const layout = ARTIFACT_PSD_LAYOUT;
  const box = field === 'basicText' || effectMode === 'single' ? (effectMode === 'single' ? layout.single : layout.text1) : layout.text2;
  return {
    cx: box.x + box.width / 2,
    top: box.y,
    maxWidth: box.width,
    maxHeight: box.height,
    fontFamily: bodyFont(),
    startSize: Math.round(26 * bodyScale()),
    minSize: 18,
    weight: '400',
    lineHeightFactor: 1.38,
  };
}

/**
 * 取某文本字段的高亮区间（行动 / 法术 / 神器的正文都是单块，paragraph 只认 0）。
 * 部队卡的正文是 1–4 段，走 unit-effects 自己那套，不经过这里。
 */
/** 行内图标取图器（行动 / 法术 / 神器共用）；素材沿用敌人图标的现成渲染图。 */
const INLINE_ICON_ASSET = new Map(INLINE_ICONS.map((icon) => [icon.id, icon.asset]));
function richInlineIcons(assets?: CardAssetStore) {
  return (id: string) => {
    const asset = INLINE_ICON_ASSET.get(id);
    if (!asset) return undefined;
    return assets?.get(asset) as { width: number; height: number } | undefined;
  };
}

function fieldHighlights(
  record: { highlights?: TextHighlight[] },
  field: 'basicText' | 'powerText',
): Array<{ start: number; end: number }> {
  return (record.highlights ?? [])
    .filter((highlight) => highlight.field === field && highlight.paragraph === 0)
    .map((highlight) => ({ start: highlight.start, end: highlight.end }));
}
import { INLINE_ICONS, richTextRects } from './inline-icons';
import type { DrawOp, PsdTextSpec } from '../psd/layers';
import type { ArtifactRecord, CardKind, SpellRecord, TimingIcon, UnitRecord } from './types';
import { spellColorParts } from './template';

export type CanvasFactory = (width: number, height: number) => any;

export interface CardAssetStore {
  get(path: string): unknown;
}

export interface CardRenderResult {
  canvas: any;
  warnings: string[];
}

interface FrameStyle {
  base: string;
  edge: string;
  accent: string;
  inner: string;
}

function frameStyleForSpell(record: SpellRecord): FrameStyle {
  if (record.category === 'holy') {
    return { base: '#342a1b', edge: '#a8863f', accent: '#e8cf83', inner: '#5b4727' };
  }
  if (record.category === 'dual') {
    return { base: '#2f2238', edge: '#9b7a4f', accent: '#d8b87a', inner: '#4e3a52' };
  }
  return { base: '#241b36', edge: '#7b689d', accent: '#b9a3df', inner: '#3d3057' };
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  base: string,
): void {
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, shade(base, 0.1));
  gradient.addColorStop(0.55, base);
  gradient.addColorStop(1, shade(base, -0.18));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

function drawNoise(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let i = 0; i < 120; i += 1) {
    const x = (i * 97) % width;
    const y = (i * 53) % height;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.restore();
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  base: string,
  edge: string,
  accent: string,
  radius = 26,
): void {
  drawBackground(ctx, width, height, base);
  drawNoise(ctx, width, height);
  strokeRoundRect(ctx, 10, 10, width - 20, height - 20, radius, edge, 3);
  strokeRoundRect(ctx, 18, 18, width - 36, height - 36, radius - 6, 'rgba(255,255,255,0.18)', 1);
  // 四角装饰
  const corner = 62;
  drawCornerFlourish(ctx, 28, 28, corner, accent);
  drawCornerFlourish(ctx, width - 28, 28, corner, accent, true, false);
  drawCornerFlourish(ctx, 28, height - 28, corner, accent, false, true);
  drawCornerFlourish(ctx, width - 28, height - 28, corner, accent, true, true);
}

function drawSpellMedallion(
  ctx: CanvasRenderingContext2D,
  record: SpellRecord,
  x: number,
  y: number,
  radius: number,
): void {
  if (record.category === 'holy') {
    drawHolyMedallion(ctx, x, y, radius);
    return;
  }
  const parts = spellColorParts(record.color);
  if (parts.length === 1) {
    const spec = CARD_COLORS[parts[0]];
    drawMedallion(ctx, x, y, radius, spec.hex, spec[getFontLang()]);
    return;
  }
  // 双色/神圣的背景板已经烘焙了两枚徽章；这里只给黑夜程序底用，双色兜底时上下分开。
  const gap = 42;
  parts.forEach((part, index) => {
    const spec = CARD_COLORS[part];
    drawMedallion(ctx, x, y - gap + index * gap * 2, radius - 12, spec.hex, spec[getFontLang()]);
  });
}

/** 黑夜法术的程序绘制底；双色/神圣使用作者背景板。 */
function drawNightSpellBackground(ctx: CanvasRenderingContext2D, record: SpellRecord): void {
  const style = frameStyleForSpell(record);
  drawFrame(ctx, SPELL_SIZE.width, SPELL_SIZE.height, style.base, style.edge, style.accent);
  drawParchment(ctx, 150, 110, 630, 390, 12, ['#f6ead0', '#ddc9a6'], style.edge);
  drawParchment(ctx, 150, 630, 630, 435, 12, ['#f6ead0', '#ddc9a6'], style.edge);
  drawParchment(
    ctx,
    SPELL_LAYOUT.title1.x,
    SPELL_LAYOUT.title1.y,
    SPELL_LAYOUT.title1.width,
    SPELL_LAYOUT.title1.height,
    8,
  );
  drawParchment(
    ctx,
    SPELL_LAYOUT.title2.x,
    SPELL_LAYOUT.title2.y,
    SPELL_LAYOUT.title2.width,
    SPELL_LAYOUT.title2.height,
    8,
  );
  drawSpellMedallion(
    ctx,
    record,
    SPELL_LAYOUT.medallion1.x,
    SPELL_LAYOUT.medallion1.y,
    SPELL_LAYOUT.medallion1.radius,
  );
  drawSpellMedallion(
    ctx,
    record,
    SPELL_LAYOUT.medallion2.x,
    SPELL_LAYOUT.medallion2.y,
    SPELL_LAYOUT.medallion2.radius,
  );
}

/**
 * 同一段（基本/强力效果）左侧的时机列：最多 2 个。
 * 按**可见左上角**定位（素材四周有透明边），第一个可见左上角落在 (anchorX, anchorY)，其余向下排。
 */
function drawSpellTimingColumn(
  ctx: CanvasRenderingContext2D,
  timings: readonly TimingIcon[],
  anchorX: number,
  anchorY: number,
  assets: CardAssetStore,
  warnings: string[],
): void {
  const list = timings.slice(0, TIMING_LIMIT.spell);
  let cursor = anchorY;
  for (const timing of list) {
    const image = assets.get(TIMING_ASSET[timing]) as { width: number; height: number } | undefined;
    if (!image || !image.width) {
      warnings.push(`缺少时机素材：${TIMING_ASSET[timing]}`);
      continue;
    }
    const box = TIMING_VISIBLE_BOX[timing];
    ctx.drawImage(image as never, anchorX - box.x, cursor - box.y, image.width, image.height);
    cursor += box.height + SPELL_LAYOUT.timingGap;
  }
}

const PAGE_FULL_BOX = { x: 0, y: 0, width: 822, height: 1122 };

function paddedBox(box: { x: number; y: number; width: number; height: number }, pad = 16) {
  return { x: box.x - pad, y: box.y - pad, width: box.width + pad * 2, height: box.height + pad * 2 };
}

/* ---------- 法术 ---------- */

/** 法术卡的共享 draw-ops：背景 / 两列时机 / 标题与正文 / 编号。数组顺序 = Canvas 从底到顶。 */
export function spellCardOps(
  record: SpellRecord,
  createCanvas: CanvasFactory,
  assets?: CardAssetStore,
): { ops: DrawOp[]; warnings: string[] } {
  const warnings: string[] = [];
  const ops: DrawOp[] = [];

  // 2026-12-13 黑夜法术：作者通用紫色底纹 + 每色面板（透明底）两段叠放。
  // 某色还没有面板素材时，退回原来的程序绘制底（与双色缺板的处理一致，不报 warning）。
  const nightPlatePath =
    record.category === 'night' ? spellNightPlateAsset(record.color) : undefined;
  const nightPlate = nightPlatePath ? assets?.get(nightPlatePath) : undefined;
  const nightBase =
    record.category === 'night' && nightPlate ? assets?.get(SPELL_NIGHT_BASE_ASSET) : undefined;

  const backgroundAsset = spellBackgroundAsset(record.category, record.color);
  const background = backgroundAsset ? assets?.get(backgroundAsset) : undefined;
  if (nightPlate) {
    ops.push({
      key: 'background',
      name: '背景（黑夜底纹）',
      group: '背景',
      required: true,
      box: PAGE_FULL_BOX,
      draw: (ctx) => {
        if (nightBase) {
          ctx.drawImage(nightBase as never, 0, 0, SPELL_SIZE.width, SPELL_SIZE.height);
        } else {
          drawNightSpellBackground(ctx, record);
        }
      },
    });
    if (!nightBase) warnings.push(`缺少黑夜底纹素材：${SPELL_NIGHT_BASE_ASSET}`);
    ops.push({
      key: 'night-plate',
      name: '背景（黑夜面板）',
      group: '背景',
      required: true,
      box: PAGE_FULL_BOX,
      draw: (ctx) => {
        ctx.drawImage(nightPlate as never, 0, 0, SPELL_SIZE.width, SPELL_SIZE.height);
      },
    });
  } else if (background) {
    // 2026-12-14：双色/神圣模板改成透明底后，底色单独一张 → 先底色、再模板（与黑夜同构）
    const baseAsset = spellBaseAsset(record.category, record.color);
    const base = baseAsset ? assets?.get(baseAsset) : undefined;
    if (baseAsset && !base) warnings.push(`缺少法术底色素材：${baseAsset}`);
    ops.push({
      key: 'background',
      name: base ? '背景（底色）' : '背景',
      group: '背景',
      required: true,
      box: PAGE_FULL_BOX,
      draw: (ctx) => {
        if (base) ctx.drawImage(base as never, 0, 0, SPELL_SIZE.width, SPELL_SIZE.height);
      },
    });
    if (base) {
      ops.push({
        key: 'spell-plate',
        name: '背景（模板）',
        group: '背景',
        required: true,
        box: PAGE_FULL_BOX,
        draw: (ctx) => {
          ctx.drawImage(background as never, 0, 0, SPELL_SIZE.width, SPELL_SIZE.height);
        },
      });
    }
  } else {
    if (backgroundAsset) warnings.push(`法术背景板未加载：${backgroundAsset}`);
    ops.push({
      key: 'background',
      name: '背景',
      group: '背景',
      required: true,
      box: PAGE_FULL_BOX,
      draw: (ctx) => drawNightSpellBackground(ctx, record),
    });
  }

  // 基本效果、强力效果各自最多 2 个时机，各自排成一列（自上而下）。
  const { basic: basicTimings, power: powerTimings } = normalizeSpellTimings(record);
  const timingStore = assets ?? { get: () => undefined };
  for (const [key, name, timings, anchor] of [
    ['timing1', '基本时机', basicTimings, SPELL_LAYOUT.timing1],
    ['timing2', '强力时机', powerTimings, SPELL_LAYOUT.timing2],
  ] as const) {
    for (const timing of timings) {
      if (!timingStore.get(TIMING_ASSET[timing])) warnings.push(`缺少时机素材：${TIMING_ASSET[timing]}`);
    }
    if (timings.length > 0) {
      ops.push({
        key,
        name,
        group: '时机',
        box: { x: anchor.x - 12, y: anchor.y - 12, width: 140, height: 250 },
        draw: (ctx) => drawSpellTimingColumn(ctx, timings, anchor.x, anchor.y, timingStore, []),
      });
    }
  }

  const glow = { color: 'rgba(255, 250, 235, 0.92)', blur: 4 };
  const bodyTextOptions = { glow, clip: true, lineHeight: 1.43 };
  const basicText = record.basicText ?? record.bodyText ?? '';
  const powerText = record.powerText ?? '';
  const basicTitle = record.title.trim() || '法术';
  const powerTitle = (record.powerTitle ?? '').trim() || basicTitle;
  // 字体按文字内容取：中文用 STSong/SimHei，英文界面下纯英文用 Bangle/MoolBoran。
  const titleFamily = titleFont();
  const bodyFamily = bodyFont();

  const isHoly = record.category === 'holy';
  const lightText = '#f1e8d4';
  const darkGlow = { color: 'rgba(22, 18, 14, 0.88)', blur: 5 };
  const basicTitleColor = '#211910';
  const powerTitleColor = isHoly ? lightText : '#211910';
  const powerTitleGlow = isHoly ? darkGlow : glow;
  const basicTextColor = basicText.trim() ? '#1f1710' : 'rgba(57, 43, 27, 0.5)';
  const powerTextColor = isHoly
    ? (powerText.trim() ? lightText : 'rgba(235, 225, 205, 0.45)')
    : (powerText.trim() ? '#1f1710' : 'rgba(57, 43, 27, 0.5)');

  const measureCtx = createCanvas(8, 8).getContext('2d') as CanvasRenderingContext2D;
  const title1Layout = measureCenteredText(
    measureCtx,
    basicTitle,
    SPELL_LAYOUT.title1.width - 18,
    SPELL_LAYOUT.title1.height,
    titleFamily,
    Math.round(42 * titleScale()),
    22,
    getFontLang() === 'zh' ? '400' : '700',
  );
  const title2Layout = measureCenteredText(
    measureCtx,
    powerTitle,
    SPELL_LAYOUT.title2.width - 18,
    SPELL_LAYOUT.title2.height,
    titleFamily,
    Math.round(42 * titleScale()),
    22,
    getFontLang() === 'zh' ? '400' : '700',
  );
  const text1Layout = measureCenteredText(
    measureCtx,
    basicText.trim() || localizePlaceholder('基本效果（占位）'),
    SPELL_LAYOUT.text1.width,
    SPELL_LAYOUT.text1.height,
    bodyFamily,
    Math.round(29 * bodyScale()),
    16,
    '700',
    1.43,
  );
  const text2Layout = measureCenteredText(
    measureCtx,
    powerText.trim() || localizePlaceholder('强力效果（占位）'),
    SPELL_LAYOUT.text2.width,
    SPELL_LAYOUT.text2.height,
    bodyFamily,
    Math.round(29 * bodyScale()),
    16,
    '700',
    1.43,
  );
  const title1Text: PsdTextSpec = {
    content: title1Layout.lines.join('\n'),
    fontName: psTitleFont(),
    fontSize: title1Layout.size,
    lineHeight: title1Layout.lineHeight,
    color: basicTitleColor,
    align: 'center',
    anchorX: SPELL_LAYOUT.title1.x + SPELL_LAYOUT.title1.width / 2,
    anchorY: SPELL_LAYOUT.title1.y + title1Layout.top + title1Layout.lineHeight / 2 + title1Layout.size * 0.36,
    fauxBold: getFontLang() === 'zh',
  };
  const title2Text: PsdTextSpec = {
    content: title2Layout.lines.join('\n'),
    fontName: psTitleFont(),
    fontSize: title2Layout.size,
    lineHeight: title2Layout.lineHeight,
    color: powerTitleColor,
    align: 'center',
    anchorX: SPELL_LAYOUT.title2.x + SPELL_LAYOUT.title2.width / 2,
    anchorY: SPELL_LAYOUT.title2.y + title2Layout.top + title2Layout.lineHeight / 2 + title2Layout.size * 0.36,
    fauxBold: getFontLang() === 'zh',
  };
  const text1Text: PsdTextSpec = {
    content: text1Layout.lines.join('\n'),
    fontName: psBodyFont(),
    fontSize: text1Layout.size,
    lineHeight: text1Layout.lineHeight,
    color: basicTextColor,
    align: 'center',
    anchorX: SPELL_LAYOUT.text1.x + SPELL_LAYOUT.text1.width / 2,
    anchorY: SPELL_LAYOUT.text1.y + text1Layout.top + text1Layout.lineHeight / 2 + text1Layout.size * 0.36,
  };
  const text2Text: PsdTextSpec = {
    content: text2Layout.lines.join('\n'),
    fontName: psBodyFont(),
    fontSize: text2Layout.size,
    lineHeight: text2Layout.lineHeight,
    color: powerTextColor,
    align: 'center',
    anchorX: SPELL_LAYOUT.text2.x + SPELL_LAYOUT.text2.width / 2,
    anchorY: SPELL_LAYOUT.text2.y + text2Layout.top + text2Layout.lineHeight / 2 + text2Layout.size * 0.36,
  };

  ops.push({
    key: 'title1',
    name: '基本标题',
    group: '文字',
    box: paddedBox(SPELL_LAYOUT.title1, 24),
    text: title1Text,
    draw: (ctx) => {
      drawCenteredText(
        ctx,
        basicTitle,
        SPELL_LAYOUT.title1.x + SPELL_LAYOUT.title1.width / 2,
        SPELL_LAYOUT.title1.y,
        SPELL_LAYOUT.title1.width - 18,
        SPELL_LAYOUT.title1.height,
        titleFamily,
        basicTitleColor,
        Math.round(42 * titleScale()),
        22,
        getFontLang() === 'zh' ? '400' : '700',
        { glow, clip: true, boldStrokeFactor: getFontLang() === 'zh' ? 0.05 : undefined },
      );
    },
  });

  ops.push({
    key: 'text1',
    name: '基本效果',
    group: '文字',
    box: paddedBox(SPELL_LAYOUT.text1, 24),
    text: text1Text,
    draw: (ctx) => {
      drawCenteredText(
        ctx,
        basicText.trim() || localizePlaceholder('基本效果（占位）'),
        SPELL_LAYOUT.text1.x + SPELL_LAYOUT.text1.width / 2,
        SPELL_LAYOUT.text1.y,
        SPELL_LAYOUT.text1.width,
        SPELL_LAYOUT.text1.height,
        bodyFamily,
        basicTextColor,
        Math.round(29 * bodyScale()),
        16,
        '700',
        { ...bodyTextOptions, highlights: fieldHighlights(record, 'basicText'), icon: richInlineIcons(assets) },
      );
    },
  });

  ops.push({
    key: 'title2',
    name: '强力标题',
    group: '文字',
    box: paddedBox(SPELL_LAYOUT.title2, 24),
    text: title2Text,
    draw: (ctx) => {
      drawCenteredText(
        ctx,
        powerTitle,
        SPELL_LAYOUT.title2.x + SPELL_LAYOUT.title2.width / 2,
        SPELL_LAYOUT.title2.y,
        SPELL_LAYOUT.title2.width - 18,
        SPELL_LAYOUT.title2.height,
        titleFamily,
        powerTitleColor,
        Math.round(42 * titleScale()),
        22,
        getFontLang() === 'zh' ? '400' : '700',
        { glow: powerTitleGlow, clip: true, boldStrokeFactor: getFontLang() === 'zh' ? 0.05 : undefined },
      );
    },
  });

  ops.push({
    key: 'text2',
    name: '强力效果',
    group: '文字',
    box: paddedBox(SPELL_LAYOUT.text2, 24),
    text: text2Text,
    draw: (ctx) => {
      drawCenteredText(
        ctx,
        powerText.trim() || localizePlaceholder('强力效果（占位）'),
        SPELL_LAYOUT.text2.x + SPELL_LAYOUT.text2.width / 2,
        SPELL_LAYOUT.text2.y,
        SPELL_LAYOUT.text2.width,
        SPELL_LAYOUT.text2.height,
        bodyFamily,
        powerTextColor,
        Math.round(29 * bodyScale()),
        16,
        '700',
        { ...bodyTextOptions, glow: isHoly ? darkGlow : glow, highlights: fieldHighlights(record, 'powerText'), icon: richInlineIcons(assets) },
      );
    },
  });

  // 右下编号
  ops.push({
    key: 'number',
    name: '编号',
    group: '编号',
    box: { x: SPELL_LAYOUT.number.x - 100, y: SPELL_LAYOUT.number.y - 24, width: 110, height: 48 },
    text: {
      content: record.number,
      fontName: psCardNumberFont(),
      fontSize: 15,
      lineHeight: 20,
      color: 'rgba(248, 238, 212, 0.78)',
      align: 'right',
      anchorX: SPELL_LAYOUT.number.x,
      anchorY: SPELL_LAYOUT.number.y + 15 * 0.36,
    },
    draw: (ctx) => {
      ctx.save();
      ctx.fillStyle = 'rgba(248, 238, 212, 0.78)';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = 3;
      ctx.font = '600 15px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(record.number, SPELL_LAYOUT.number.x, SPELL_LAYOUT.number.y);
      ctx.restore();
    },
  });

  return { ops, warnings };
}

/** 法术卡：作者竖版 822×1122 模板；双色/神圣有背景板，黑夜为程序底。 */
export function renderSpellCard(
  record: SpellRecord,
  createCanvas: CanvasFactory,
  assets?: CardAssetStore,
): CardRenderResult {
  const { ops, warnings } = spellCardOps(record, createCanvas, assets);
  const canvas = createCanvas(SPELL_SIZE.width, SPELL_SIZE.height);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, SPELL_SIZE.width, SPELL_SIZE.height);
  for (const op of ops) op.draw(ctx);
  return { canvas, warnings };
}

/* ---------- 神器 ---------- */

function drawArtifactTimings(
  ctx: CanvasRenderingContext2D,
  record: ArtifactRecord,
  assets: CardAssetStore | undefined,
  warnings: string[],
): void {
  drawTimingStack(ctx, record.timings, ARTIFACT_LAYOUT.icons, assets ?? { get: () => undefined }, warnings);
}

/** 神器卡的共享 draw-ops：牌框 / 插画 / 时机 / 标题 / 正文 / 编号。 */
export function artifactCardOps(
  record: ArtifactRecord,
  createCanvas: CanvasFactory,
  assets?: CardAssetStore,
): { ops: DrawOp[]; warnings: string[] } {
  const warnings: string[] = [];
  const ops: DrawOp[] = [];
  const get = (path: string) => assets?.get(path) as { width: number; height: number } | undefined;
  // 2026-12-13：改用作者 `卡牌模板.psd`「神器」组导出的木纹底 + 两种文本框。
  const mode: 'dual' | 'single' = record.effectMode === 'single' ? 'single' : 'dual';
  const layout = ARTIFACT_PSD_LAYOUT;

  const wood = get(ARTIFACT_PSD_ASSET.wood);
  if (wood) {
    ops.push({
      key: 'frame',
      name: '底纹（PSD）',
      group: '牌框',
      required: true,
      box: PAGE_FULL_BOX,
      draw: (ctx) => {
        ctx.drawImage(wood as never, 0, 0);
      },
    });
  } else {
    warnings.push(`缺少神器底纹素材：${ARTIFACT_PSD_ASSET.wood}`);
    ops.push({
      key: 'frame',
      name: '牌框',
      group: '牌框',
      required: true,
      box: PAGE_FULL_BOX,
      draw: (ctx) => drawFrame(ctx, 822, 1122, '#251f19', '#b08b4e', '#e2c983'),
    });
  }

  const panelPath = artifactPanelAsset(mode);
  const panelImage = get(panelPath);
  if (panelImage) {
    ops.push({
      key: 'panel',
      name: mode === 'single' ? '文本框（单效果）' : '文本框（双效果）',
      group: '牌框',
      required: true,
      box: PAGE_FULL_BOX,
      draw: (ctx) => {
        ctx.drawImage(panelImage as never, 0, 0);
      },
    });
  } else {
    warnings.push(`缺少神器面板素材：${panelPath}`);
  }

  for (const timing of record.timings) {
    if (!assets?.get(TIMING_ASSET[timing])) warnings.push(`缺少时机素材：${TIMING_ASSET[timing]}`);
  }
  if (record.timings.length > 0) {
    ops.push({
      key: 'timings',
      name: '时机',
      group: '时机',
      box: { x: ARTIFACT_LAYOUT.icons.x - 12, y: ARTIFACT_LAYOUT.icons.y - 12, width: 130, height: 560 },
      draw: (ctx) => drawArtifactTimings(ctx, record, assets, []),
    });
  }

  const measureCtx = createCanvas(8, 8).getContext('2d') as CanvasRenderingContext2D;
  // 标题：字号与行动卡 / 法术卡统一（42），只按标题牌宽度缩字，不受高度挤压
  const titleFamily = titleFont();
  const titleWeight = getFontLang() === 'zh' ? '400' : '700';
  const titlePlateCenterX = layout.title.x + layout.title.width / 2;
  const titlePlateCenterY = layout.title.y + layout.title.height / 2;
  let titleSize = Math.round(ARTIFACT_TITLE.size * titleScale());
  for (; titleSize > ARTIFACT_TITLE.minSize; titleSize -= 1) {
    measureCtx.font = `${titleWeight} ${titleSize}px ${titleFamily}`;
    if (measureCtx.measureText(record.title).width <= ARTIFACT_TITLE.maxWidth) break;
  }
  const artifactTitleText: PsdTextSpec = {
    content: record.title,
    fontName: psTitleFont(),
    fontSize: titleSize,
    lineHeight: Math.round(titleSize * 1.2),
    color: '#2b2118',
    align: 'center',
    anchorX: titlePlateCenterX,
    anchorY: titlePlateCenterY + titleSize * 0.36,
    fauxBold: getFontLang() === 'zh',
  };
  const basicText = record.basicText.trim() || localizePlaceholder('基础效果（占位）');
  const powerText = record.powerText.trim() || localizePlaceholder('强化效果（占位）');
  // 单效果模板只有一整段正文，用 single 区；双效果用上/下两段
  const text1Box = mode === 'single' ? layout.single : layout.text1;
  const text2Box = layout.text2;
  const text1Layout = measureCenteredText(
    measureCtx,
    basicText,
    text1Box.width,
    text1Box.height,
    bodyFont(),
    Math.round(26 * bodyScale()),
    18,
    '400',
  );
  const text2Layout = measureCenteredText(
    measureCtx,
    powerText,
    text2Box.width,
    text2Box.height,
    bodyFont(),
    Math.round(26 * bodyScale()),
    18,
    '400',
  );
  const artifactText1: PsdTextSpec = {
    content: text1Layout.lines.join('\n'),
    fontName: psBodyFont(),
    fontSize: text1Layout.size,
    lineHeight: text1Layout.lineHeight,
    color: record.basicText.trim() ? '#2a2119' : 'rgba(70,52,30,0.45)',
    align: 'center',
    anchorX: text1Box.x + text1Box.width / 2,
    anchorY: text1Box.y + text1Layout.top + text1Layout.lineHeight / 2 + text1Layout.size * 0.36,
  };
  const artifactText2: PsdTextSpec = {
    content: text2Layout.lines.join('\n'),
    fontName: psBodyFont(),
    fontSize: text2Layout.size,
    lineHeight: text2Layout.lineHeight,
    color: record.powerText.trim() ? '#2a2119' : 'rgba(70,52,30,0.45)',
    align: 'center',
    anchorX: text2Box.x + text2Box.width / 2,
    anchorY: text2Box.y + text2Layout.top + text2Layout.lineHeight / 2 + text2Layout.size * 0.36,
  };

  // 标题牌已经烘焙在面板里，这里只画文字
  ops.push({
    key: 'title',
    name: '标题',
    group: '标题',
    box: paddedBox(layout.title, 30),
    text: artifactTitleText,
    draw: (ctx) => {
      drawCenteredText(
        ctx,
        record.title,
        titlePlateCenterX,
        titlePlateCenterY - ARTIFACT_TITLE.boxHalfHeight,
        ARTIFACT_TITLE.maxWidth,
        ARTIFACT_TITLE.boxHalfHeight * 2,
        titleFont(),
        '#2b2118',
        titleSize,
        titleSize, // 定死字号，不再自动缩
        titleWeight,
        { boldStrokeFactor: getFontLang() === 'zh' ? 0.05 : undefined },
      );
    },
  });

  // 单效果模板整段一块；双效果模板才画下半段（分隔线本身已烘焙在面板里）
  ops.push({
    key: 'text1',
    name: mode === 'single' ? '效果（单段）' : '基础效果',
    group: '正文',
    box: paddedBox(text1Box, 20),
    text: artifactText1,
    draw: (ctx) => {
      drawCenteredText(
        ctx,
        record.basicText.trim() || localizePlaceholder('基础效果（占位）'),
        text1Box.x + text1Box.width / 2,
        text1Box.y,
        text1Box.width,
        text1Box.height,
        bodyFont(),
        record.basicText.trim() ? '#2a2119' : 'rgba(70,52,30,0.45)',
        Math.round(26 * bodyScale()),
        18,
        '400',
        { highlights: fieldHighlights(record, 'basicText'), icon: richInlineIcons(assets) },
      );
    },
  });
  if (mode === 'dual') {
    ops.push({
      key: 'text2',
      name: '强化效果',
      group: '正文',
      box: paddedBox(text2Box, 20),
      text: artifactText2,
      draw: (ctx) => {
        drawCenteredText(
          ctx,
          record.powerText.trim() || localizePlaceholder('强化效果（占位）'),
          text2Box.x + text2Box.width / 2,
          text2Box.y,
          text2Box.width,
          text2Box.height,
          bodyFont(),
          record.powerText.trim() ? '#2a2119' : 'rgba(70,52,30,0.45)',
          Math.round(26 * bodyScale()),
          18,
          '400',
          { highlights: fieldHighlights(record, 'powerText'), icon: richInlineIcons(assets) },
        );
      },
    });
  }

  ops.push({
    key: 'number',
    name: '编号',
    group: '编号',
    box: { x: layout.number.x - 100, y: layout.number.y - 24, width: 110, height: 48 },
    text: {
      content: record.number,
      fontName: psCardNumberFont(),
      fontSize: 16,
      lineHeight: 21,
      color: 'rgba(240, 226, 190, 0.7)',
      align: 'right',
      anchorX: layout.number.x,
      anchorY: layout.number.y + 16 * 0.36,
    },
    draw: (ctx) => {
      ctx.save();
      ctx.fillStyle = 'rgba(240, 226, 190, 0.7)';
      ctx.font = '600 16px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(record.number, layout.number.x, layout.number.y);
      ctx.restore();
    },
  });

  return { ops, warnings };
}

/** 神器卡：竖版 822×1122，全幅插画 + 标题 + 两段效果。 */
export function renderArtifactCard(
  record: ArtifactRecord,
  createCanvas: CanvasFactory,
  assets?: CardAssetStore,
): CardRenderResult {
  const { ops, warnings } = artifactCardOps(record, createCanvas, assets);
  const canvas = createCanvas(822, 1122);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 822, 1122);
  for (const op of ops) op.draw(ctx);
  return { canvas, warnings };
}

/* ---------- 部队 ---------- */

function drawUnitBanner(ctx: CanvasRenderingContext2D, metal: string): void {
  const { x, y, width, height } = UNIT_LAYOUT.banner;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x + width / 2, y);
  ctx.lineTo(x + width, y + 26);
  ctx.lineTo(x + width, y + height - 30);
  ctx.lineTo(x + width / 2, y + height);
  ctx.lineTo(x, y + height - 30);
  ctx.lineTo(x, y + 26);
  ctx.closePath();
  const gradient = ctx.createLinearGradient(x, y, x + width, y);
  gradient.addColorStop(0, shade(metal, -0.2));
  gradient.addColorStop(0.45, shade(metal, 0.18));
  gradient.addColorStop(1, shade(metal, -0.28));
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,24,18,0.75)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // 房屋图标（占位）
  const cx = x + width / 2;
  const cy = y + height - 66;
  ctx.fillStyle = 'rgba(28,24,20,0.75)';
  ctx.beginPath();
  ctx.moveTo(cx - 18, cy);
  ctx.lineTo(cx, cy - 16);
  ctx.lineTo(cx + 18, cy);
  ctx.lineTo(cx + 12, cy);
  ctx.lineTo(cx + 12, cy + 18);
  ctx.lineTo(cx - 12, cy + 18);
  ctx.lineTo(cx - 12, cy);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawUnitDefenceShield(ctx: CanvasRenderingContext2D, metal: string): void {
  const { x, y, radius } = UNIT_LAYOUT.defence;
  ctx.save();
  shieldPath(ctx, x, y, radius * 1.45, radius * 1.85);
  const gradient = ctx.createLinearGradient(x - radius, y - radius, x + radius, y + radius);
  gradient.addColorStop(0, shade(metal, 0.12));
  gradient.addColorStop(1, shade(metal, -0.3));
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,24,18,0.8)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

function drawUnitDefenceNumber(ctx: CanvasRenderingContext2D, value: number, metal: string): void {
  const { x, y, radius } = UNIT_LAYOUT.defence;
  ctx.save();
  ctx.fillStyle = readableOn(metal);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(radius * 0.95)}px ${numeralFont()}`;
  ctx.fillText(String(value), x, y + 2);
  ctx.restore();
}

/**
 * 部队插画：铺满全卡，按作者标题牌中线（UNIT_ART_FADE）向下淡出；
 * 之后由 PSD 牌框的羊皮纸盖住下半部，和行动卡同一套渐隐做法。
 */
function drawFadedUnitArt(
  ctx: CanvasRenderingContext2D,
  record: UnitRecord,
  assets: CardAssetStore | undefined,
  createCanvas: CanvasFactory,
  warnings: string[],
): boolean {
  const art = assets?.get(record.art?.assetId ?? '') as { width: number; height: number } | undefined;
  if (!art || !art.width || !art.height) {
    if (record.art?.assetId) warnings.push(`缺少插画资产：${record.art.assetId}`);
    return false;
  }
  const scale = record.art?.scale ?? 1;
  const offsetX = record.art?.offsetX ?? 0;
  const offsetY = record.art?.offsetY ?? 0;
  const cover = Math.max(PORTRAIT_SIZE.width / art.width, PORTRAIT_SIZE.height / art.height) * scale;
  const width = art.width * cover;
  const height = art.height * cover;
  const layer = createCanvas(PORTRAIT_SIZE.width, PORTRAIT_SIZE.height);
  const lctx = layer.getContext('2d') as CanvasRenderingContext2D;
  lctx.drawImage(
    art as never,
    (PORTRAIT_SIZE.width - width) / 2 + offsetX,
    (PORTRAIT_SIZE.height - height) / 2 + offsetY,
    width,
    height,
  );
  const mask = createCanvas(PORTRAIT_SIZE.width, PORTRAIT_SIZE.height);
  const mctx = mask.getContext('2d') as CanvasRenderingContext2D;
  const { start, end } = UNIT_ART_FADE;
  mctx.fillStyle = '#000';
  mctx.fillRect(0, 0, PORTRAIT_SIZE.width, start);
  const gradient = mctx.createLinearGradient(0, start, 0, end);
  gradient.addColorStop(0, 'rgba(0,0,0,1)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  mctx.fillStyle = gradient;
  mctx.fillRect(0, start, PORTRAIT_SIZE.width, end - start);
  lctx.globalCompositeOperation = 'destination-in';
  lctx.drawImage(mask as never, 0, 0);
  lctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(layer, 0, 0);
  return true;
}
/**
 * 作者 `影响力价格` 组：1–9 用 `single` 居中大数字；10–99 用 `tens` + `units`。
 * 每个数字按 PSD 图层 left/top 原样绘制，不做缩放或重新居中。
 */
function unitPricePaths(cost: number): string[] {
  if (!Number.isInteger(cost) || cost < 1 || cost > 99) return [];
  if (cost < 10) return [unitPriceAsset('single', cost)];
  return [unitPriceAsset('tens', Math.floor(cost / 10)), unitPriceAsset('units', cost % 10)];
}

function drawUnitPrice(
  ctx: CanvasRenderingContext2D,
  cost: number,
  get: (path: string) => { width: number; height: number } | undefined,
): boolean {
  const paths = unitPricePaths(cost);
  if (paths.length === 0) return false;
  const drawPart = (part: 'single' | 'tens' | 'units', digit: number): boolean => {
    const rect = UNIT_PRICE_LAYOUT[part][String(digit)];
    const image = get(unitPriceAsset(part, digit));
    if (!rect || !image) return false;
    ctx.drawImage(image as never, rect.x, rect.y, rect.width, rect.height);
    return true;
  };
  if (cost < 10) return drawPart('single', cost);
  return drawPart('tens', Math.floor(cost / 10)) && drawPart('units', cost % 10);
}

/**
 * 部队抗性：普通渲染与 PSD 导出共用；每枚图标独立成层，便于后续编辑。
 * 层叠顺序：越早出现的抗性越在上层（中间 → 左 → 右）。draw-ops 与 PSD `children`
 * 都是「从底到顶」，所以这里要倒序 push：先右、再左、最后中。
 */
function unitResistanceOps(record: UnitRecord, assets?: CardAssetStore): { ops: DrawOp[]; warnings: string[] } {
  const ops: DrawOp[] = [];
  const warnings: string[] = [];
  for (const rect of [...unitResistanceRects(record.resistances ?? [])].reverse()) {
    const image = assets?.get(rect.asset) as { width: number; height: number } | undefined;
    if (!image) {
      warnings.push(`缺少部队抗性素材：${rect.asset}`);
      continue;
    }
    const label = UNIT_RESISTANCE_LABEL[rect.id];
    ops.push({
      key: `resistance.${rect.id}`,
      name: `抗性·${label.zh}`,
      group: '抗性',
      box: paddedBox(rect, 4),
      draw: (ctx) => ctx.drawImage(image as never, rect.x, rect.y, rect.width, rect.height),
    });
  }
  return { ops, warnings };
}

/**
 * 2026-12-06：作者新部队 PSD（`新部队/新基础部队.psd`）的完整图层版式。
 * 背景 / 牌框 / 费用 / 护甲 / 等级五层都是 822×1122 整张画布，按 PSD 坐标 1:1 叠放；
 * 文字（标题、正文、编号）由编辑器动态绘制，费用数字用作者 2026-12-08 新增的
 * `影响力价格` 组（1–9 单数字 / 10–99 十位+个位）叠加在费用徽章的人头上。
 */
function unitPsdCardOps(
  record: UnitRecord,
  createCanvas: CanvasFactory,
  assets?: CardAssetStore,
): { ops: DrawOp[]; warnings: string[] } {
  const warnings: string[] = [];
  const ops: DrawOp[] = [];
  const get = (path: string) => assets?.get(path) as { width: number; height: number } | undefined;
  const measureCanvas = createCanvas(8, 8);
  const measureCtx = measureCanvas.getContext('2d') as CanvasRenderingContext2D;

  // 正文分段要**先算**：魔力底色色带以效果分割线为界，和正文/分割线共用同一份布局
  const text = UNIT_PSD_LAYOUT.text;
  const effectEntries = unitEffectEntries(record);
  const effects = effectEntries.map((entry) => entry.text);
  const effectColumns = effectEntries.map((entry) => unitEffectTextColumn(entry));
  const bodyLayout = layoutUnitEffects(effects.length > 0 ? effects : [localizePlaceholder('部队能力文字（占位）')], {
    width: (index) => effectColumns[index]?.width ?? text.width,
    left: (index) => effectColumns[index]?.left ?? text.x,
    top: text.y,
    maxHeight: text.height,
    startSize: Math.round(26 * bodyScale()),
    startLineHeight: Math.round(35 * bodyScale()),
    dividerHeight: UNIT_EFFECT_DIVIDER.height,
    measure: (value, size) => {
      measureCtx.font = `400 ${size}px ${bodyFont()}`;
      return measureCtx.measureText(value).width;
    },
  });

  const background = UNIT_PSD_ASSET.background[record.tier];
  const frameAsset = UNIT_PSD_ASSET.frame[record.tier];
  ops.push({
    key: 'psd-bg',
    name: '部队背景（PSD）',
    group: '牌框',
    required: true,
    box: PAGE_FULL_BOX,
    draw: (ctx) => {
      const image = get(background);
      if (!image) {
        warnings.push(`缺少部队图层：${background}`);
        return;
      }
      ctx.drawImage(image as never, 0, 0);
    },
  });
  if (record.art?.assetId) {
    ops.push({
      key: 'art',
      name: '插画',
      group: '插画',
      box: PAGE_FULL_BOX,
      draw: (ctx) => {
        if (!drawFadedUnitArt(ctx, record, assets, createCanvas, warnings)) {
          warnings.push(`缺少插画资产：${record.art?.assetId}`);
        }
      },
    });
  }
  ops.push({
    key: 'psd-frame',
    name: '部队牌框（PSD）',
    group: '牌框',
    required: true,
    box: PAGE_FULL_BOX,
    draw: (ctx) => {
      for (const path of [frameAsset, UNIT_PSD_ASSET.cost[record.tier], UNIT_PSD_ASSET.level[record.level]]) {
        const image = get(path);
        if (!image) {
          warnings.push(`缺少部队图层：${path}`);
          continue;
        }
        ctx.drawImage(image as never, 0, 0);
      }
    },
  });

  // 2026-12-13：效果魔力底色。每条选了魔力的效果，用它所在的纵向色带整块换底。
  // 色带边界 = 第一条取对话框顶、最后一条取对话框底，中间以**效果分割线中心**为界，
  // 所以「只有一条效果」时整块对话框都会被铺满（= 作者的单一效果样张）。
  //
  // 渐隐：上一条在分割线前 fade 内淡出、下一条向上多铺 fade 当不透明底，
  // 因此**必须从下往上画**（后画的盖住先画的），否则下一条的实心区会盖掉上一条的渐隐。
  const magicFlags = effectEntries.map((entry) => Boolean(entry.magic));
  const magicBands = unitMagicBgBands(
    bodyLayout,
    UNIT_MAGIC_BG.box,
    magicFlags,
    UNIT_MAGIC_BG_FADE.length,
    UNIT_MAGIC_BG_FADE.maxRatio,
  );
  let magicBandCount = 0;
  for (let index = effectEntries.length - 1; index >= 0; index -= 1) {
    const entry = effectEntries[index];
    if (!entry.magic) continue;
    const band = magicBands[index];
    if (!band) continue;
    const path = unitMagicBgAsset(entry.magic);
    const image = get(path);
    if (!image) {
      warnings.push(`缺少魔力底色素材：${path}`);
      continue;
    }
    magicBandCount += 1;
    const drawTop = band.drawTop;
    const bandHeight = Math.max(1, Math.ceil(band.drawBottom - band.drawTop));
    ops.push({
      key: `magic-bg.${index}`,
      name: `魔力底色 ${UNIT_MAGIC_LABEL[entry.magic].zh}（效果 ${index + 1}）`,
      group: '魔力底色',
      box: { x: 0, y: drawTop, width: PAGE_FULL_BOX.width, height: bandHeight },
      draw: (ctx) => {
        // 与插画渐隐同一套做法：先画纹理，再用「实心区 + 线性渐变」的 mask 做 destination-in
        const layer = createCanvas(PAGE_FULL_BOX.width, bandHeight);
        const lctx = layer.getContext('2d') as CanvasRenderingContext2D;
        lctx.drawImage(image as never, 0, -drawTop);
        if (band.fadeIn || band.fadeOut) {
          const local = (y: number) => y - drawTop;
          const mask = createCanvas(PAGE_FULL_BOX.width, bandHeight);
          const mctx = mask.getContext('2d') as CanvasRenderingContext2D;
          mctx.fillStyle = '#000';
          const solidStart = band.fadeIn ? band.fadeIn.end : drawTop;
          const solidEnd = band.fadeOut ? band.fadeOut.start : band.drawBottom;
          if (solidEnd > solidStart) {
            mctx.fillRect(0, local(solidStart), PAGE_FULL_BOX.width, solidEnd - solidStart);
          }
          if (band.fadeIn && band.fadeIn.end > band.fadeIn.start) {
            const gradient = mctx.createLinearGradient(
              0, local(band.fadeIn.start),
              0, local(band.fadeIn.end),
            );
            gradient.addColorStop(0, 'rgba(0,0,0,0)');
            gradient.addColorStop(1, 'rgba(0,0,0,1)');
            mctx.fillStyle = gradient;
            mctx.fillRect(
              0, local(band.fadeIn.start),
              PAGE_FULL_BOX.width, band.fadeIn.end - band.fadeIn.start,
            );
          }
          if (band.fadeOut && band.fadeOut.end > band.fadeOut.start) {
            const gradient = mctx.createLinearGradient(
              0, local(band.fadeOut.start),
              0, local(band.fadeOut.end),
            );
            gradient.addColorStop(0, 'rgba(0,0,0,1)');
            gradient.addColorStop(1, 'rgba(0,0,0,0)');
            mctx.fillStyle = gradient;
            mctx.fillRect(
              0, local(band.fadeOut.start),
              PAGE_FULL_BOX.width, band.fadeOut.end - band.fadeOut.start,
            );
          }
          lctx.globalCompositeOperation = 'destination-in';
          lctx.drawImage(mask as never, 0, 0);
          lctx.globalCompositeOperation = 'source-over';
        }
        ctx.drawImage(layer as never, 0, drawTop);
      },
    });
  }
  // 底色盖住了牌框里的装饰（藤蔓 / 标题牌 / 横幅），按作者 `普通部队 拷贝` 的镂空把本 tier 牌框盖回去
  if (magicBandCount > 0) {
    const ornamentPath = UNIT_MAGIC_BG.ornaments;
    const ornamentMask = get(ornamentPath);
    if (!ornamentMask) {
      warnings.push(`缺少牌框装饰镂空素材：${ornamentPath}`);
    } else {
      ops.push({
        key: 'magic-bg-ornaments',
        name: '牌框装饰覆盖',
        group: '魔力底色',
        required: true,
        box: PAGE_FULL_BOX,
        draw: (ctx) => {
          const frame = get(frameAsset);
          if (!frame) {
            warnings.push(`缺少部队图层：${frameAsset}`);
            return;
          }
          const layer = createCanvas(PAGE_FULL_BOX.width, PAGE_FULL_BOX.height);
          const lctx = layer.getContext('2d') as CanvasRenderingContext2D;
          lctx.drawImage(frame as never, 0, 0);
          lctx.globalCompositeOperation = 'destination-in';
          lctx.drawImage(ornamentMask as never, 0, 0);
          lctx.globalCompositeOperation = 'source-over';
          ctx.drawImage(layer as never, 0, 0);
        },
      });
    }
  }

  // 招募地点：实心形状限制在竖幅安全区，纵向槽位由 unitRecruitRects 统一计算
  const recruitIds = (record.recruits ?? []).slice(0, UNIT_RECRUIT_LAYOUT.max);
  if (recruitIds.length > 0) {
    const rects = unitRecruitRects(recruitIds, record.tier);
    const missing = rects.filter((rect) => !get(unitRecruitAsset(rect.id)));
    for (const rect of missing) warnings.push(`缺少招募地点素材：${unitRecruitAsset(rect.id)}`);
    if (missing.length < rects.length) {
      const minX = Math.min(...rects.map((r) => r.x));
      const minY = Math.min(...rects.map((r) => r.y));
      const maxX = Math.max(...rects.map((r) => r.x + r.width));
      const maxY = Math.max(...rects.map((r) => r.y + r.height));
      ops.push({
        key: 'recruits',
        name: '招募地点',
        group: '招募地点',
        box: { x: minX - 4, y: minY - 4, width: maxX - minX + 8, height: maxY - minY + 8 },
        draw: (ctx) => {
          for (const rect of rects) {
            const image = get(unitRecruitAsset(rect.id));
            if (!image) continue;
            ctx.drawImage(image as never, rect.x, rect.y, rect.width, rect.height);
          }
        },
      });
    }
  }

  const armourValue = record.armour ?? record.defence ?? 0;
  ops.push({
    key: 'armour',
    name: '护甲',
    group: '护甲',
    box: {
      x: UNIT_ARMOUR_BOX.x - 30,
      y: UNIT_ARMOUR_BOX.y - 30,
      width: UNIT_ARMOUR_BOX.width + 60,
      height: UNIT_ARMOUR_BOX.height + 60,
    },
    draw: (ctx) => {
      const armourRect = unitArmourDrawRect();
      const enemyArmour = armourValue >= 1 && armourValue <= 29 ? get(enemyArmourAsset(armourValue)) : undefined;
      if (enemyArmour) {
        ctx.drawImage(enemyArmour as never, armourRect.x, armourRect.y, armourRect.width, armourRect.height);
        return;
      }
      const psdArmour = get(UNIT_PSD_ASSET.armour);
      if (psdArmour) {
        ctx.drawImage(psdArmour as never, 0, 0);
        return;
      }
      warnings.push(`缺少护甲图：${armourValue}`);
    },
  });

  // 抗性画在护甲之后：按作者 PSD「护甲」组的 3 个绝对槽位（中/左/右）叠放。
  const psdResistances = unitResistanceOps(record, assets);
  ops.push(...psdResistances.ops);
  warnings.push(...psdResistances.warnings);

  const cost = UNIT_PSD_LAYOUT.cost;
  const pricePaths = unitPricePaths(record.cost);
  const priceMissing = pricePaths.filter((path) => !get(path));
  const usePrice = pricePaths.length > 0 && priceMissing.length === 0;
  if (!usePrice) {
    if (pricePaths.length === 0) warnings.push(`费用 ${record.cost} 不在 1–99 的影响力价格范围`);
    else warnings.push(`缺少影响力价格素材：${priceMissing.join('、')}`);
  }
  ops.push({
    key: 'cost',
    name: '费用',
    group: '费用与等级',
    box: { x: 60, y: 70, width: 100, height: 110 },
    draw: (ctx) => {
      if (usePrice && drawUnitPrice(ctx, record.cost, get)) return;
      // 素材缺失 / 非法费用时才回退到代码文字，保证仍能看到数值
      ctx.save();
      ctx.fillStyle = '#f4efe2';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 52px ${numeralFont()}`;
      ctx.fillText(String(record.cost), cost.x, cost.y + 2);
      ctx.restore();
    },
  });

  // 2026-12-14 特殊标记可多选：第 1 枚用固定坐标，之后往右排（纵坐标仍各自固定）
  const statusMarkers = (record.statusMarkers ?? (record.statusMarker ? [record.statusMarker] : [])).slice(0, UNIT_STATUS_MAX);
  if (statusMarkers.length > 0) {
    const layers = unitStatusMarkerLayers(statusMarkers, record.tier);
    layers.forEach((layer, index) => {
      const marker = statusMarkers[index];
      const image = get(layer.asset);
      if (!image) {
        warnings.push(`缺少部队特殊标记素材：${layer.asset}`);
        return;
      }
      ops.push({
        key: index === 0 ? 'status-marker' : `status-marker.${index}`,
        name: UNIT_STATUS_LABEL[marker].zh,
        group: '费用与等级',
        box: { x: layer.x - 4, y: layer.y - 4, width: layer.width + 8, height: layer.height + 8 },
        draw: (ctx) => {
          ctx.drawImage(image as never, layer.x, layer.y, layer.width, layer.height);
        },
      });
    });
  }

  const title = UNIT_PSD_LAYOUT.title;
  // 2026-12-14 与其它卡牌统一：标题字号 42（原来 34 会在标题牌里显得小一圈）。
  // 标题牌只有 50 高，而 drawCenteredText 的换行约束是 lineHeight=1.38×字号，
  // 所以这里用一个更高的绘制框（以牌面中心为基准）保住 42 号字不被自动缩小。
  const unitTitleSize = Math.round(42 * titleScale());
  ops.push({
    key: 'title',
    name: '标题',
    group: '标题',
    box: { x: title.x + 10, y: title.y + 4, width: title.width - 20, height: title.height - 8 },
    text: {
      content: record.title,
      fontName: psTitleFont(),
      fontSize: unitTitleSize,
      lineHeight: Math.round(unitTitleSize * 1.2),
      color: '#2b2118',
      align: 'center',
      anchorX: title.x + title.width / 2,
      anchorY: title.y + title.height / 2 + unitTitleSize * 0.36,
      fauxBold: getFontLang() === 'zh',
    },
    draw: (ctx) => {
      drawCenteredText(
        ctx,
        record.title,
        title.x + title.width / 2,
        title.y + title.height / 2 - 32,
        title.width - 20,
        64,
        titleFont(),
        '#2b2118',
        unitTitleSize,
        unitTitleSize,
        getFontLang() === 'zh' ? '400' : '700',
        { boldStrokeFactor: getFontLang() === 'zh' ? 0.05 : undefined },
      );
    },
  });

  const bodyContent = bodyLayout.effects.map((effect) => effect.text).join('\n\n');
  const dividerMissing = bodyLayout.dividers.length > 0 && !get(UNIT_EFFECT_DIVIDER.asset);
  if (dividerMissing) warnings.push(`缺少效果分割线素材：${UNIT_EFFECT_DIVIDER.asset}`);
  ops.push({
    key: 'body',
    name: '正文',
    group: '正文',
    box: { x: text.x - 10, y: text.y - 10, width: text.width + 20, height: text.height + 40 },
    text: {
      content: bodyContent,
      fontName: psBodyFont(),
      fontSize: bodyLayout.fontSize,
      lineHeight: bodyLayout.lineHeight,
      color: '#2a2119',
      align: 'left',
      anchorX: text.x,
      anchorY: bodyLayout.effects[0].top + bodyLayout.lineHeight / 2 + bodyLayout.fontSize * 0.36,
    },
    draw: (ctx) => {
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const highlights = (record.highlights ?? []).filter((highlight) => highlight.field === 'bodyText');
      bodyLayout.effects.forEach((effect, paragraphIndex) => {
        const size = bodyLayout.fontSize;
        const lineHeight = bodyLayout.lineHeight;
        ctx.font = `400 ${size}px ${bodyFont()}`;
        ctx.fillStyle = '#2a2119';
        for (const highlight of highlights) {
          if (highlight.paragraph !== paragraphIndex) continue;
          const rects = richTextRects(effect.layout, highlight.start, highlight.end, {
            left: effect.left,
            top: effect.top,
            lineHeight,
            fontSize: size,
            padX: HIGHLIGHT_STYLE.padX,
          });
          for (const rect of rects) {
            if (rect.width > 0) drawHighlightRect(ctx, rect);
          }
        }
        effect.layout.lines.forEach((line, lineIndex) => {
          const lineTop = effect.top + lineIndex * lineHeight;
          for (const item of line.items) {
            if (item.kind === 'text') {
              ctx.fillText(item.text, effect.left + item.x, lineTop + lineHeight / 2);
              continue;
            }
            if (!item.icon) continue;
            const image = get(item.icon.asset);
            if (!image) {
              warnings.push(`缺少行内图标：${item.icon.asset}`);
              continue;
            }
            ctx.drawImage(
              image as never,
              effect.left + item.x,
              lineTop + (lineHeight - effect.layout.iconHeight) / 2,
              item.width,
              effect.layout.iconHeight,
            );
          }
        });
      });
      ctx.restore();
    },
  });
  if (bodyLayout.dividers.length > 0) {
    const divider = get(UNIT_EFFECT_DIVIDER.asset);
    if (divider) {
      bodyLayout.dividers.forEach((position, index) => {
        ops.push({
          key: `effect-divider.${index}`,
          name: `效果分割线 ${index + 1}`,
          group: '正文',
          box: {
            x: UNIT_EFFECT_DIVIDER.x - 4,
            y: position.y - 4,
            width: UNIT_EFFECT_DIVIDER.width + 8,
            height: UNIT_EFFECT_DIVIDER.height + 8,
          },
          draw: (ctx) => {
            ctx.drawImage(
              divider as never,
              UNIT_EFFECT_DIVIDER.x,
              position.y,
              UNIT_EFFECT_DIVIDER.width,
              UNIT_EFFECT_DIVIDER.height,
            );
          },
        });
      });
    }
  }

  // 2026-12-09：每条效果的魔力图标；x 固定，y 取该效果文字块的正中心
  effectEntries.forEach((entry, index) => {
    if (!entry.magic) return;
    const effect = bodyLayout.effects[index];
    if (!effect) return;
    const image = get(unitMagicAsset(entry.magic));
    if (!image) {
      warnings.push(`缺少魔力素材：${unitMagicAsset(entry.magic)}`);
      return;
    }
    const y = effect.regionTop + effect.regionHeight / 2 - UNIT_MAGIC_LAYOUT.height / 2;
    ops.push({
      key: `magic.${index}`,
      name: `魔力 ${UNIT_MAGIC_LABEL[entry.magic].zh}（效果 ${index + 1}）`,
      group: '正文',
      box: {
        x: UNIT_MAGIC_LAYOUT.x - 4,
        y: y - 4,
        width: UNIT_MAGIC_LAYOUT.width + 8,
        height: UNIT_MAGIC_LAYOUT.height + 8,
      },
      draw: (ctx) => {
        ctx.drawImage(
          image as never,
          UNIT_MAGIC_LAYOUT.x,
          y,
          UNIT_MAGIC_LAYOUT.width,
          UNIT_MAGIC_LAYOUT.height,
        );
      },
    });
  });

  // 2026-12-14 晚：每条效果的行动图标；x 用 PSD 固定值，y 与魔力图标一样取该效果区域中心。
  // 放在魔力图标之后入栈，二者重叠时行动图标在上层。
  effectEntries.forEach((entry, index) => {
    if (!entry.action) return;
    const effect = bodyLayout.effects[index];
    if (!effect) return;
    const layer = UNIT_ACTION_LAYOUT[entry.action];
    const image = get(unitActionAsset(entry.action));
    if (!image) {
      warnings.push(`缺少行动图标素材：${layer.asset}`);
      return;
    }
    const y = effect.regionTop + effect.regionHeight / 2 - layer.height / 2;
    ops.push({
      key: `action.${index}`,
      name: `行动 ${UNIT_ACTION_LABEL[entry.action].zh}（效果 ${index + 1}）`,
      group: '正文',
      box: {
        x: layer.x - 4,
        y: y - 4,
        width: layer.width + 8,
        height: layer.height + 8,
      },
      draw: (ctx) => {
        ctx.drawImage(image as never, layer.x, y, layer.width, layer.height);
      },
    });
  });

  const number = UNIT_PSD_LAYOUT.number;
  ops.push({
    key: 'number',
    name: '编号',
    group: '编号',
    box: { x: number.x - 100, y: number.y - 24, width: 110, height: 48 },
    text: {
      content: record.number,
      fontName: psCardNumberFont(),
      fontSize: 16,
      lineHeight: 21,
      color: 'rgba(240, 226, 190, 0.7)',
      align: 'right',
      anchorX: number.x,
      anchorY: number.y + 16 * 0.36,
    },
    draw: (ctx) => {
      ctx.save();
      ctx.fillStyle = 'rgba(240, 226, 190, 0.7)';
      ctx.font = '600 16px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(record.number, number.x, number.y);
      ctx.restore();
    },
  });

  return { ops, warnings };
}

/** 部队卡的共享 draw-ops：牌框 / 插画 / 费用与等级 / 横幅与防御 / 标题 / 正文 / 编号。 */
export function unitCardOps(
  record: UnitRecord,
  createCanvas: CanvasFactory,
  assets?: CardAssetStore,
): { ops: DrawOp[]; warnings: string[] } {
  // 作者新部队 PSD 的图层就位后走 PSD 版式；缺素材时退回程序绘制，保证旧测试/离线可用。
  if (assets?.get(UNIT_PSD_ASSET.background[record.tier]) && assets?.get(UNIT_PSD_ASSET.frame[record.tier])) {
    return unitPsdCardOps(record, createCanvas, assets);
  }
  const warnings: string[] = [];
  const ops: DrawOp[] = [];
  const frame = UNIT_TIER_FRAME[record.tier];

  ops.push({
    key: 'frame',
    name: '牌框',
    group: '牌框',
    required: true,
    box: PAGE_FULL_BOX,
    draw: (ctx) =>
      drawFrame(
        ctx,
        822,
        1122,
        record.tier === 'advanced' ? '#2a2218' : '#23262b',
        frame.edge,
        frame.metal,
      ),
  });

  ops.push({
    key: 'art',
    name: '插画占位',
    group: '插画',
    box: paddedBox(UNIT_LAYOUT.art, 4),
    draw: (ctx) =>
      drawPlaceholderArt(
        ctx,
        UNIT_LAYOUT.art.x,
        UNIT_LAYOUT.art.y,
        UNIT_LAYOUT.art.width,
        UNIT_LAYOUT.art.height,
        UNIT_LAYOUT.art.radius,
        record.tier === 'advanced' ? '#6d5626' : '#445064',
        record.tier === 'advanced' ? '高级部队插画占位' : '基本部队插画占位',
      ),
  });

  // 费用圆（圆底与数字拆层，数字是可编辑文本层）
  const cost = UNIT_LAYOUT.cost;
  ops.push({
    key: 'cost-circle',
    name: '费用底',
    group: '费用与等级',
    box: { x: cost.x - cost.radius - 12, y: cost.y - cost.radius - 12, width: cost.radius * 2 + 24, height: cost.radius * 2 + 24 },
    draw: (ctx) => {
      ctx.save();
      const costGradient = ctx.createRadialGradient(cost.x - 16, cost.y - 16, 8, cost.x, cost.y, cost.radius);
      costGradient.addColorStop(0, '#3b3a36');
      costGradient.addColorStop(1, '#141312');
      ctx.fillStyle = costGradient;
      ctx.beginPath();
      ctx.arc(cost.x, cost.y, cost.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = frame.metal;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cost.x, cost.y, cost.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cost.x, cost.y, cost.radius - 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    },
  });
  ops.push({
    key: 'cost',
    name: '费用',
    group: '费用与等级',
    box: { x: cost.x - 70, y: cost.y - 50, width: 140, height: 100 },
    text: {
      content: String(record.cost),
      fontName: psNumeralFont(),
      fontSize: 58,
      lineHeight: 70,
      color: '#f4efe2',
      align: 'center',
      anchorX: cost.x,
      anchorY: cost.y + 3 + 58 * 0.36,
      fauxBold: true,
    },
    draw: (ctx) => {
      ctx.save();
      ctx.fillStyle = '#f4efe2';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 58px ${numeralFont()}`;
      ctx.fillText(String(record.cost), cost.x, cost.y + 3);
      ctx.restore();
    },
  });

  // 等级：使用作者官方 I–V 角标，按原生比例绘制，不拉伸成方形
  const levelAsset = levelBadgeAsset(record.level);
  const levelImage = assets?.get(levelAsset) as { width: number; height: number } | undefined;
  if (levelImage && levelImage.width > 0 && levelImage.height > 0) {
    ops.push({
      key: 'level',
      name: '等级',
      group: '费用与等级',
      box: {
        x: UNIT_LAYOUT.level.x - UNIT_LAYOUT.level.maxWidth / 2 - 10,
        y: UNIT_LAYOUT.level.y - UNIT_LAYOUT.level.height / 2 - 10,
        width: UNIT_LAYOUT.level.maxWidth + 20,
        height: UNIT_LAYOUT.level.height + 20,
      },
      draw: (ctx) => {
        const scale = UNIT_LAYOUT.level.height / levelImage.height;
        const w = levelImage.width * scale;
        const h = levelImage.height * scale;
        ctx.drawImage(
          levelImage as never,
          UNIT_LAYOUT.level.x - w / 2,
          UNIT_LAYOUT.level.y - h / 2,
          w,
          h,
        );
      },
    });
  } else {
    warnings.push(`缺少部队等级角标：${levelAsset}`);
  }

  ops.push({
    key: 'banner',
    name: '横幅',
    group: '横幅与防御',
    box: paddedBox(UNIT_LAYOUT.banner, 4),
    draw: (ctx) => drawUnitBanner(ctx, frame.metal),
  });
  // 招募地点：普通渲染与 PSD 导出共用同一套竖幅安全区和固定槽位
  {
    const recruitIds = (record.recruits ?? []).slice(0, UNIT_RECRUIT_LAYOUT.max);
    if (recruitIds.length > 0) {
      const rects = unitRecruitRects(recruitIds, record.tier);
      const missing = rects.filter((rect) => !assets?.get(unitRecruitAsset(rect.id)));
      for (const rect of missing) warnings.push(`缺少招募地点素材：${unitRecruitAsset(rect.id)}`);
      if (missing.length < rects.length) {
        const minX = Math.min(...rects.map((r) => r.x));
        const minY = Math.min(...rects.map((r) => r.y));
        const maxX = Math.max(...rects.map((r) => r.x + r.width));
        const maxY = Math.max(...rects.map((r) => r.y + r.height));
        ops.push({
          key: 'recruits',
          name: '招募地点',
          group: '招募地点',
          box: { x: minX - 4, y: minY - 4, width: maxX - minX + 8, height: maxY - minY + 8 },
          draw: (ctx) => {
            for (const rect of rects) {
              const image = assets?.get(unitRecruitAsset(rect.id));
              if (!image) continue;
              ctx.drawImage(image as never, rect.x, rect.y, rect.width, rect.height);
            }
          },
        });
      }
    }
  }
  ops.push({
    key: 'defence-shield',
    name: '防御盾',
    group: '横幅与防御',
    box: { x: UNIT_LAYOUT.defence.x - 90, y: UNIT_LAYOUT.defence.y - 100, width: 180, height: 200 },
    draw: (ctx) => drawUnitDefenceShield(ctx, frame.metal),
  });
  ops.push({
    key: 'defence',
    name: '防御',
    group: '横幅与防御',
    box: { x: UNIT_LAYOUT.defence.x - 70, y: UNIT_LAYOUT.defence.y - 50, width: 140, height: 100 },
    text: {
      content: String(record.armour ?? record.defence ?? 0),
      fontName: psNumeralFont(),
      fontSize: Math.round(UNIT_LAYOUT.defence.radius * 0.95),
      lineHeight: 56,
      color: readableOn(frame.metal),
      align: 'center',
      anchorX: UNIT_LAYOUT.defence.x,
      anchorY: UNIT_LAYOUT.defence.y + 2 + Math.round(UNIT_LAYOUT.defence.radius * 0.95) * 0.36,
      fauxBold: true,
    },
    draw: (ctx) => drawUnitDefenceNumber(ctx, record.armour ?? record.defence ?? 0, frame.metal),
  });

  // 标题
  const unitMeasure = createCanvas(8, 8).getContext('2d') as CanvasRenderingContext2D;
  // 2026-12-14 与其它卡牌统一：标题 42 号（原 38 偏小）。标题牌 64 高，按中心给 64 的绘制框。
  const unitCardTitleSize = Math.round(42 * titleScale());
  const unitTitleLayout = measureCenteredText(
    unitMeasure,
    record.title,
    UNIT_LAYOUT.title.width - 40,
    64,
    titleFont(),
    unitCardTitleSize,
    unitCardTitleSize,
    getFontLang() === 'zh' ? '400' : '700',
  );
  const unitTitleText: PsdTextSpec = {
    content: unitTitleLayout.lines.join('\n'),
    fontName: psTitleFont(),
    fontSize: unitTitleLayout.size,
    lineHeight: unitTitleLayout.lineHeight,
    color: '#2b2118',
    align: 'center',
    anchorX: UNIT_LAYOUT.title.x + UNIT_LAYOUT.title.width / 2,
    anchorY:
      UNIT_LAYOUT.title.y + UNIT_LAYOUT.title.height / 2 - 32 + unitTitleLayout.top + unitTitleLayout.lineHeight / 2 + unitTitleLayout.size * 0.36,
    fauxBold: getFontLang() === 'zh',
  };
  ops.push({
    key: 'title-parchment',
    name: '标题底',
    group: '标题',
    box: paddedBox(UNIT_LAYOUT.title, 4),
    draw: (ctx) => {
      drawParchment(ctx, UNIT_LAYOUT.title.x, UNIT_LAYOUT.title.y, UNIT_LAYOUT.title.width, UNIT_LAYOUT.title.height, 8);
      strokeRoundRect(ctx, UNIT_LAYOUT.title.x, UNIT_LAYOUT.title.y, UNIT_LAYOUT.title.width, UNIT_LAYOUT.title.height, 8, frame.edge, 2);
    },
  });
  // 程序兜底也复用同一布局；放在标题底之后，避免下半部被标题牌盖住。
  const fallbackResistances = unitResistanceOps(record, assets);
  ops.push(...fallbackResistances.ops);
  warnings.push(...fallbackResistances.warnings);
  ops.push({
    key: 'title',
    name: '标题',
    group: '标题',
    box: paddedBox(UNIT_LAYOUT.title, 30),
    text: unitTitleText,
    draw: (ctx) => {
      drawCenteredText(
        ctx,
        record.title,
        UNIT_LAYOUT.title.x + UNIT_LAYOUT.title.width / 2,
        UNIT_LAYOUT.title.y + UNIT_LAYOUT.title.height / 2 - 32,
        UNIT_LAYOUT.title.width - 40,
        64,
        titleFont(),
        '#2b2118',
        unitCardTitleSize,
        unitCardTitleSize,
        getFontLang() === 'zh' ? '400' : '700',
        { boldStrokeFactor: getFontLang() === 'zh' ? 0.05 : undefined },
      );
    },
  });

  // 正文
  ops.push({
    key: 'body-parchment',
    name: '正文底',
    group: '正文',
    box: paddedBox(UNIT_LAYOUT.body, 4),
    draw: (ctx) =>
      drawParchment(ctx, UNIT_LAYOUT.body.x, UNIT_LAYOUT.body.y, UNIT_LAYOUT.body.width, UNIT_LAYOUT.body.height, 10),
  });
  const paragraphs = record.bodyText
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const unitBodySize = Math.round(26 * bodyScale());
  const unitBodyLineHeight = Math.round(35 * bodyScale());
  const unitBodyContent =
    (paragraphs.length > 0 ? paragraphs : [localizePlaceholder('部队能力文字（占位）')]).map((p) => `◆ ${p}`).join('\n\n');
  const unitBodyText: PsdTextSpec = {
    content: unitBodyContent,
    fontName: psBodyFont(),
    fontSize: unitBodySize,
    lineHeight: unitBodyLineHeight,
    color: '#2a2119',
    align: 'left',
    anchorX: UNIT_LAYOUT.text.x - 28,
    anchorY: UNIT_LAYOUT.text.y + unitBodyLineHeight / 2 + unitBodySize * 0.36,
  };
  const firstParagraphLines = measureLeftText(
    unitMeasure,
    paragraphs[0] ?? localizePlaceholder('部队能力文字（占位）'),
    UNIT_LAYOUT.text.width,
    bodyFont(),
    unitBodySize,
  );
  const firstParagraphEndY =
    UNIT_LAYOUT.text.y + firstParagraphLines.length * unitBodyLineHeight + unitBodyLineHeight / 2;
  const unitDividerY = Math.max(firstParagraphEndY + 28, 846);
  ops.push({
    key: 'body',
    name: '正文',
    group: '正文',
    box: { x: UNIT_LAYOUT.text.x - 50, y: UNIT_LAYOUT.text.y - 20, width: UNIT_LAYOUT.text.width + 70, height: UNIT_LAYOUT.text.height + 50 },
    text: unitBodyText,
    draw: (ctx) => {
      const left = UNIT_LAYOUT.text.x;
      const width = UNIT_LAYOUT.text.width;
      const top = UNIT_LAYOUT.text.y;
      const bottom = top + UNIT_LAYOUT.text.height;
      ctx.save();
      ctx.fillStyle = 'rgba(120, 88, 42, 0.85)';
      ctx.font = '22px "Microsoft YaHei", "SimHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('◆', left - 28, top + 22);
      ctx.restore();
      let y = drawLeftText(
        ctx,
        paragraphs[0] ?? localizePlaceholder('部队能力文字（占位）'),
        left,
        top,
        width,
        bodyFont(),
        '#2a2119',
        Math.round(26 * bodyScale()),
        Math.round(35 * bodyScale()),
      );
      if (paragraphs.length > 1) {
        let bottomY = Math.max(y + 56, 878);
        ctx.save();
        ctx.fillStyle = 'rgba(120, 88, 42, 0.85)';
        ctx.font = '22px "Microsoft YaHei", "SimHei", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('◆', left - 28, bottomY + 22);
        ctx.restore();
        for (const paragraph of paragraphs.slice(1)) {
          bottomY = drawLeftText(
            ctx,
            paragraph,
            left,
            bottomY,
            width,
            bodyFont(),
            '#2a2119',
            Math.round(26 * bodyScale()),
            Math.round(35 * bodyScale()),
          );
          if (bottomY > bottom + 34) break;
        }
      }
    },
  });

  if (paragraphs.length > 1) {
    ops.push({
      key: 'body-divider',
      name: '正文分隔线',
      group: '正文',
      box: { x: UNIT_LAYOUT.text.x - 4, y: unitDividerY - 12, width: UNIT_LAYOUT.text.width + 8, height: 24 },
      draw: (ctx) => drawDivider(ctx, UNIT_LAYOUT.text.x + 20, unitDividerY, UNIT_LAYOUT.text.width - 40),
    });
  }

  ops.push({
    key: 'number',
    name: '编号',
    group: '编号',
    box: { x: UNIT_LAYOUT.number.x - 100, y: UNIT_LAYOUT.number.y - 24, width: 110, height: 48 },
    text: {
      content: record.number,
      fontName: psCardNumberFont(),
      fontSize: 16,
      lineHeight: 21,
      color: 'rgba(240, 226, 190, 0.7)',
      align: 'right',
      anchorX: UNIT_LAYOUT.number.x,
      anchorY: UNIT_LAYOUT.number.y + 16 * 0.36,
    },
    draw: (ctx) => {
      ctx.save();
      ctx.fillStyle = 'rgba(240, 226, 190, 0.7)';
      ctx.font = '600 16px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(record.number, UNIT_LAYOUT.number.x, UNIT_LAYOUT.number.y);
      ctx.restore();
    },
  });

  return { ops, warnings };
}

/** 部队卡：竖版 822×1122；基本银 / 高级金；等级角标使用官方 I–V 素材。 */
export function renderUnitCard(
  record: UnitRecord,
  createCanvas: CanvasFactory,
  assets?: CardAssetStore,
): CardRenderResult {
  const { ops, warnings } = unitCardOps(record, createCanvas, assets);
  const canvas = createCanvas(822, 1122);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 822, 1122);
  for (const op of ops) op.draw(ctx);
  return { canvas, warnings };
}

/* ---------- 统一裁切导出 ---------- */

export function renderCardTrim(
  kind: CardKind,
  record: SpellRecord | ArtifactRecord | UnitRecord,
  createCanvas: CanvasFactory,
  assets?: CardAssetStore,
): { canvas: any; dataUrl: string; size: number; warnings: string[] } {
  let rendered: CardRenderResult;
  let trim: { x: number; y: number; width: number; height: number };
  if (kind === 'spell') {
    rendered = renderSpellCard(record as SpellRecord, createCanvas, assets);
    trim = SPELL_TRIM;
  } else if (kind === 'artifact') {
    rendered = renderArtifactCard(record as ArtifactRecord, createCanvas, assets);
    trim = { x: 36, y: 36, width: 750, height: 1050 };
  } else {
    rendered = renderUnitCard(record as UnitRecord, createCanvas, assets);
    trim = { x: 36, y: 36, width: 750, height: 1050 };
  }
  const canvas = createCanvas(trim.width, trim.height);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.drawImage(rendered.canvas, -trim.x, -trim.y);
  return {
    canvas,
    dataUrl: canvasToJpegDataUrl(canvas),
    size: trim.width,
    warnings: rendered.warnings,
  };
}

