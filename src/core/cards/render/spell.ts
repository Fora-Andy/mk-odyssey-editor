/** 法术卡 draw-ops 与渲染。 */

import { localizePlaceholder } from '../../psd/layer-labels';
import { bodyFont, bodyScale, getFontLang, titleFont, titleScale } from '../../fonts';
import type { DrawOp, PsdTextSpec } from '../../psd/layers';
import { psBodyFont, psCardNumberFont, psTitleFont } from '../../psd/text';
import {
  CARD_COLORS,
  SPELL_LAYOUT,
  SPELL_NIGHT_BASE_ASSET,
  SPELL_SIZE,
  normalizeSpellTimings,
  spellBackgroundAsset,
  spellBaseAsset,
  spellColorParts,
  spellNightPlateAsset,
  TIMING_ASSET,
  TIMING_LIMIT,
  TIMING_VISIBLE_BOX,
} from '../template';
import {
  drawCenteredText,
  drawHolyMedallion,
  drawMedallion,
  drawParchment,
  measureCenteredText,
} from '../draw';
import type { SpellRecord, TimingIcon } from '../types';
import {
  drawFrame,
  fieldHighlights,
  paddedBox,
  PAGE_FULL_BOX,
  richInlineIcons,
} from './shared';
import type { CanvasFactory, CardAssetStore, CardRenderResult, CardTextBlock } from './shared';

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
  const basicTitle = record.title.trim() || localizePlaceholder('法术');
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
