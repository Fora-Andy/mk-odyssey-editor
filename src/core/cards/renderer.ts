/** 法术 / 神器 / 部队卡原型渲染（程序绘制占位，不依赖实际素材）。 */

import { withPngDpiDataUrl } from '../png-dpi';
import { bodyFont, bodyScale, getFontLang, numeralFont, titleFont, titleScale } from '../fonts';
import { drawTimingStack } from '../timing';
import {
  ARTIFACT_LAYOUT,
  CARD_COLORS,
  SPELL_COLORS,
  SPELL_LAYOUT,
  SPELL_SIZE,
  SPELL_TRIM,
  TIMING_ASSET,
  TIMING_LIMIT,
  TIMING_VISIBLE_BOX,
  UNIT_LAYOUT,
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
  shieldPath,
  shade,
  readableOn,
  strokeRoundRect,
} from './draw';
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

/** 法术卡：作者竖版 822×1122 模板；双色/神圣有背景板，黑夜为程序底。 */
export function renderSpellCard(
  record: SpellRecord,
  createCanvas: CanvasFactory,
  assets?: CardAssetStore,
): CardRenderResult {
  const warnings: string[] = [];
  const canvas = createCanvas(SPELL_SIZE.width, SPELL_SIZE.height);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, SPELL_SIZE.width, SPELL_SIZE.height);

  const backgroundAsset = spellBackgroundAsset(record.category, record.color);
  const background = backgroundAsset ? assets?.get(backgroundAsset) : undefined;
  if (background) {
    ctx.drawImage(background as never, 0, 0, SPELL_SIZE.width, SPELL_SIZE.height);
  } else {
    if (backgroundAsset) warnings.push(`法术背景板未加载：${backgroundAsset}`);
    drawNightSpellBackground(ctx, record);
  }

  // 基本效果、强力效果各自最多 2 个时机，各自排成一列（自上而下）。
  const { basic: basicTimings, power: powerTimings } = normalizeSpellTimings(record);
  const timingStore = assets ?? { get: () => undefined };
  drawSpellTimingColumn(ctx, basicTimings, SPELL_LAYOUT.timing1.x, SPELL_LAYOUT.timing1.y, timingStore, warnings);
  drawSpellTimingColumn(ctx, powerTimings, SPELL_LAYOUT.timing2.x, SPELL_LAYOUT.timing2.y, timingStore, warnings);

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
    { glow, clip: true, boldStrokeFactor: getFontLang() === 'zh' ? 0.08 : undefined },
  );
  drawCenteredText(
    ctx,
    basicText.trim() || '基本效果（占位）',
    SPELL_LAYOUT.text1.x + SPELL_LAYOUT.text1.width / 2,
    SPELL_LAYOUT.text1.y,
    SPELL_LAYOUT.text1.width,
    SPELL_LAYOUT.text1.height,
    bodyFamily,
    basicTextColor,
    Math.round(29 * bodyScale()),
    16,
    '700',
    bodyTextOptions,
  );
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
    { glow: powerTitleGlow, clip: true, boldStrokeFactor: getFontLang() === 'zh' ? 0.08 : undefined },
  );
  drawCenteredText(
    ctx,
    powerText.trim() || '强力效果（占位）',
    SPELL_LAYOUT.text2.x + SPELL_LAYOUT.text2.width / 2,
    SPELL_LAYOUT.text2.y,
    SPELL_LAYOUT.text2.width,
    SPELL_LAYOUT.text2.height,
    bodyFamily,
    powerTextColor,
    Math.round(29 * bodyScale()),
    16,
    '700',
    { ...bodyTextOptions, glow: isHoly ? darkGlow : glow },
  );

  // 右下编号
  ctx.save();
  ctx.fillStyle = 'rgba(248, 238, 212, 0.78)';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 3;
  ctx.font = '600 15px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(record.number, SPELL_LAYOUT.number.x, SPELL_LAYOUT.number.y);
  ctx.restore();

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

/** 神器卡：竖版 822×1122，全幅插画 + 标题 + 两段效果。 */
export function renderArtifactCard(
  record: ArtifactRecord,
  createCanvas: CanvasFactory,
  assets?: CardAssetStore,
): CardRenderResult {
  const warnings: string[] = [];
  const canvas = createCanvas(822, 1122);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 822, 1122);
  drawFrame(ctx, 822, 1122, '#251f19', '#b08b4e', '#e2c983');

  drawPlaceholderArt(
    ctx,
    ARTIFACT_LAYOUT.art.x,
    ARTIFACT_LAYOUT.art.y,
    ARTIFACT_LAYOUT.art.width,
    ARTIFACT_LAYOUT.art.height,
    ARTIFACT_LAYOUT.art.radius,
    '#6b5133',
    '神器插画占位',
  );
  drawArtifactTimings(ctx, record, assets, warnings);

  drawParchment(ctx, ARTIFACT_LAYOUT.title.x, ARTIFACT_LAYOUT.title.y, ARTIFACT_LAYOUT.title.width, ARTIFACT_LAYOUT.title.height, 8);
  drawCenteredText(
    ctx,
    record.title,
    ARTIFACT_LAYOUT.title.x + ARTIFACT_LAYOUT.title.width / 2,
    ARTIFACT_LAYOUT.title.y + 6,
    ARTIFACT_LAYOUT.title.width - 50,
    ARTIFACT_LAYOUT.title.height - 10,
    titleFont(),
    '#2b2118',
    Math.round(40 * titleScale()),
    24,
    getFontLang() === 'zh' ? '400' : '700',
    { boldStrokeFactor: getFontLang() === 'zh' ? 0.08 : undefined },
  );

  drawParchment(ctx, ARTIFACT_LAYOUT.body.x, ARTIFACT_LAYOUT.body.y, ARTIFACT_LAYOUT.body.width, ARTIFACT_LAYOUT.body.height, 10);
  drawCenteredText(
    ctx,
    record.basicText.trim() || '基础效果（占位）',
    ARTIFACT_LAYOUT.text1.x + ARTIFACT_LAYOUT.text1.width / 2,
    ARTIFACT_LAYOUT.text1.y,
    ARTIFACT_LAYOUT.text1.width,
    ARTIFACT_LAYOUT.text1.height,
    bodyFont(),
    record.basicText.trim() ? '#2a2119' : 'rgba(70,52,30,0.45)',
    Math.round(26 * bodyScale()),
    18,
  );
  drawDivider(ctx, ARTIFACT_LAYOUT.divider.x, ARTIFACT_LAYOUT.divider.y, ARTIFACT_LAYOUT.divider.width);
  drawCenteredText(
    ctx,
    record.powerText.trim() || '强化效果（占位）',
    ARTIFACT_LAYOUT.text2.x + ARTIFACT_LAYOUT.text2.width / 2,
    ARTIFACT_LAYOUT.text2.y,
    ARTIFACT_LAYOUT.text2.width,
    ARTIFACT_LAYOUT.text2.height,
    bodyFont(),
    record.powerText.trim() ? '#2a2119' : 'rgba(70,52,30,0.45)',
    Math.round(26 * bodyScale()),
    18,
  );

  ctx.save();
  ctx.fillStyle = 'rgba(240, 226, 190, 0.7)';
  ctx.font = '600 16px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(record.number, ARTIFACT_LAYOUT.number.x, ARTIFACT_LAYOUT.number.y);
  ctx.restore();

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

function drawUnitDefence(ctx: CanvasRenderingContext2D, value: number, metal: string): void {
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
  ctx.fillStyle = readableOn(metal);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(radius * 0.95)}px ${numeralFont()}`;
  ctx.fillText(String(value), x, y + 2);
  ctx.restore();
}

/** 部队卡：竖版 822×1122；基本银 / 高级金；等级角标使用官方 I–V 素材。 */
export function renderUnitCard(
  record: UnitRecord,
  createCanvas: CanvasFactory,
  assets?: CardAssetStore,
): CardRenderResult {
  const warnings: string[] = [];
  const canvas = createCanvas(822, 1122);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 822, 1122);
  const frame = UNIT_TIER_FRAME[record.tier];
  drawFrame(
    ctx,
    822,
    1122,
    record.tier === 'advanced' ? '#2a2218' : '#23262b',
    frame.edge,
    frame.metal,
  );

  drawPlaceholderArt(
    ctx,
    UNIT_LAYOUT.art.x,
    UNIT_LAYOUT.art.y,
    UNIT_LAYOUT.art.width,
    UNIT_LAYOUT.art.height,
    UNIT_LAYOUT.art.radius,
    record.tier === 'advanced' ? '#6d5626' : '#445064',
    record.tier === 'advanced' ? '高级部队插画占位' : '基本部队插画占位',
  );

  // 费用圆
  const cost = UNIT_LAYOUT.cost;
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
  ctx.fillStyle = '#f4efe2';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 58px ${numeralFont()}`;
  ctx.fillText(String(record.cost), cost.x, cost.y + 3);
  ctx.restore();

  // 等级：使用作者官方 I–V 角标，按原生比例绘制，不拉伸成方形
  const levelAsset = levelBadgeAsset(record.level);
  const levelImage = assets?.get(levelAsset) as { width: number; height: number } | undefined;
  if (levelImage && levelImage.width > 0 && levelImage.height > 0) {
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
  } else {
    warnings.push(`缺少部队等级角标：${levelAsset}`);
  }

  drawUnitBanner(ctx, frame.metal);
  drawUnitDefence(ctx, record.defence, frame.metal);

  // 标题
  drawParchment(ctx, UNIT_LAYOUT.title.x, UNIT_LAYOUT.title.y, UNIT_LAYOUT.title.width, UNIT_LAYOUT.title.height, 8);
  strokeRoundRect(ctx, UNIT_LAYOUT.title.x, UNIT_LAYOUT.title.y, UNIT_LAYOUT.title.width, UNIT_LAYOUT.title.height, 8, frame.edge, 2);
  drawCenteredText(
    ctx,
    record.title,
    UNIT_LAYOUT.title.x + UNIT_LAYOUT.title.width / 2,
    UNIT_LAYOUT.title.y + 6,
    UNIT_LAYOUT.title.width - 40,
    UNIT_LAYOUT.title.height - 10,
    titleFont(),
    '#2b2118',
    Math.round(38 * titleScale()),
    22,
    getFontLang() === 'zh' ? '400' : '700',
    { boldStrokeFactor: getFontLang() === 'zh' ? 0.08 : undefined },
  );

  // 正文
  drawParchment(ctx, UNIT_LAYOUT.body.x, UNIT_LAYOUT.body.y, UNIT_LAYOUT.body.width, UNIT_LAYOUT.body.height, 10);
  const paragraphs = record.bodyText
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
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
    paragraphs[0] ?? '部队能力文字（占位）',
    left,
    top,
    width,
    bodyFont(),
    '#2a2119',
    Math.round(26 * bodyScale()),
    Math.round(35 * bodyScale()),
  );
  if (paragraphs.length > 1) {
    drawDivider(ctx, left + 20, Math.max(y + 28, 846), width - 40);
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
  ctx.save();
  ctx.fillStyle = 'rgba(240, 226, 190, 0.7)';
  ctx.font = '600 16px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(record.number, UNIT_LAYOUT.number.x, UNIT_LAYOUT.number.y);
  ctx.restore();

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
    dataUrl: withPngDpiDataUrl(canvas.toDataURL('image/png')),
    size: trim.width,
    warnings: rendered.warnings,
  };
}

export { SPELL_COLORS };
