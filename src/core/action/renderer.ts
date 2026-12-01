/** 基础行动卡渲染：牌框 + 插画 + 标题/效果文字 + 等级。 */

import { withPngDpiDataUrl } from '../png-dpi';
import { bodyFont, bodyScale, numeralFont, titleBoldStroke, titleFont, titleScale } from '../fonts';
import type { ActionRecord } from './types';
import {
  ACTION_ART_FADE,
  ACTION_BADGE_BOX,
  ACTION_BASIC,
  ACTION_COLOR_HEX,
  ACTION_FRAME_ASSET,
  ACTION_FRAME_BACK_ASSET,
  ACTION_FRAME_PANEL_ASSET,
  ACTION_PANEL_OFFSET,
  ACTION_POWER,
  ACTION_SAFE,
  ACTION_SIZE,
  ACTION_TEXT,
  ACTION_TEXT_BOX_TOP,
  ACTION_TIMING,
  ACTION_TITLE,
  DEFAULT_ACTION_BADGE,
  actionBadgeAsset,
} from './template';
import { ADVANCED_ACTION_LAYOUT } from '../cards/template';
import { drawTimingStack } from '../timing';
import {
  drawCenteredText,
  drawCornerFlourish,
  drawMedallion,
  drawParchment,
  drawPlaceholderArt,
  strokeRoundRect,
} from '../cards/draw';

export interface ActionAssetStore {
  get(path: string): unknown;
}

export interface ActionRenderResult {
  warnings: string[];
}

/**
 * 行动卡大图：覆盖整张卡，以标题牌中心为中线向下羽化到透明；
 * 之后由「下部 UI 文本框」盖在它上面，所以大图既不会盖住文字，也不会在文本框外露边。
 */
function drawFadedActionArt(
  ctx: CanvasRenderingContext2D,
  record: ActionRecord,
  assets: ActionAssetStore,
  createCanvas: (w: number, h: number) => any,
  warnings: string[],
): boolean {
  const art = assets.get(record.art?.assetId ?? '') as { width: number; height: number } | undefined;
  if (!art || !art.width || !art.height) {
    if (record.art?.assetId) warnings.push(`缺少插画资产：${record.art.assetId}`);
    return false;
  }

  const layer = createCanvas(ACTION_SIZE.width, ACTION_SIZE.height);
  const lctx = layer.getContext('2d') as CanvasRenderingContext2D;
  const scale = record.art?.scale ?? 1;
  const cover = Math.max(ACTION_SIZE.width / art.width, ACTION_SIZE.height / art.height) * scale;
  const width = art.width * cover;
  const height = art.height * cover;
  lctx.drawImage(
    art as never,
    (ACTION_SIZE.width - width) / 2 + (record.art?.offsetX ?? 0),
    (ACTION_SIZE.height - height) / 2 + (record.art?.offsetY ?? 0),
    width,
    height,
  );

  const mask = createCanvas(ACTION_SIZE.width, ACTION_SIZE.height);
  const mctx = mask.getContext('2d') as CanvasRenderingContext2D;
  const { start, end } = ACTION_ART_FADE;
  mctx.fillStyle = '#000';
  mctx.fillRect(0, 0, ACTION_SIZE.width, start);
  const gradient = mctx.createLinearGradient(0, start, 0, end);
  gradient.addColorStop(0, 'rgba(0,0,0,1)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  mctx.fillStyle = gradient;
  mctx.fillRect(0, start, ACTION_SIZE.width, end - start);

  lctx.globalCompositeOperation = 'destination-in';
  lctx.drawImage(mask as never, 0, 0);
  lctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(layer, 0, 0);
  return true;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const ch of para) {
      const test = line + ch;
      if (line && ctx.measureText(test).width > maxWidth) {
        lines.push(line);
        line = ch;
      } else {
        line = test;
      }
    }
    lines.push(line);
  }
  return lines;
}

function drawCenteredLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  cx: number,
  cy: number,
  lineHeight: number,
): void {
  const total = lines.length * lineHeight;
  let y = cy - total / 2 + lineHeight / 2;
  for (const line of lines) {
    ctx.fillText(line, cx, y);
    y += lineHeight;
  }
}

/**
 * 旧行动牌框在 (674,58,96,96) 烘焙了默认白鹰；新的角色/等级角标盖不满时
 * 会露出白色圆环。除了清理 frame 资产，渲染时再做一次兜底：
 * 检测到旧白鹰环后，从同一张牌框正下方的干净纹理取 144×144 羽化补丁覆盖。
 * 这样即使以后从 PSD 重导牌框，卡面也不会再出现白色残留。
 */
const LEGACY_BADGE_CLEAR = {
  dest: { x: 646, y: 40, width: 144, height: 144 },
  source: { x: 646, y: 208, width: 144, height: 144 },
};

function hasBakedLegacyBadge(ctx: CanvasRenderingContext2D): boolean {
  try {
    const data = ctx.getImageData(
      ACTION_BADGE_BOX.x,
      ACTION_BADGE_BOX.y,
      ACTION_BADGE_BOX.width,
      ACTION_BADGE_BOX.height,
    ).data;
    let white = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 200 && data[i] > 185 && data[i + 1] > 165 && data[i + 2] > 135) white += 1;
    }
    return white > 80;
  } catch {
    return false;
  }
}

function clearBakedLegacyBadge(
  ctx: CanvasRenderingContext2D,
  frame: unknown,
  createCanvas: (w: number, h: number) => any,
): void {
  const { dest, source } = LEGACY_BADGE_CLEAR;
  const patch = createCanvas(dest.width, dest.height);
  const pctx = patch.getContext('2d') as CanvasRenderingContext2D;
  pctx.drawImage(frame as never, source.x, source.y, source.width, source.height, 0, 0, dest.width, dest.height);

  const mask = createCanvas(dest.width, dest.height);
  const mctx = mask.getContext('2d') as CanvasRenderingContext2D;
  const cx = dest.width / 2;
  const cy = dest.height / 2;
  const gradient = mctx.createRadialGradient(cx, cy, 58, cx, cy, 72);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  mctx.fillStyle = gradient;
  mctx.fillRect(0, 0, dest.width, dest.height);
  pctx.globalCompositeOperation = 'destination-in';
  pctx.drawImage(mask as never, 0, 0);
  ctx.drawImage(patch, dest.x, dest.y);
}

export function renderActionCard(
  record: ActionRecord,
  assets: ActionAssetStore,
  createCanvas: (w: number, h: number) => any,
  options: { drawGuides?: boolean } = {},
): { canvas: any; warnings: string[] } {
  if (record.tier === 'advanced') return renderAdvancedActionCard(record, assets, createCanvas, options);
  return renderBasicActionCard(record, assets, createCanvas, options);
}

/** 高级行动占位版：全幅插画 + 标题 + 两段效果 + 中央颜色徽章。 */
function renderAdvancedActionCard(
  record: ActionRecord,
  assets: ActionAssetStore,
  createCanvas: (w: number, h: number) => any,
  options: { drawGuides?: boolean } = {},
): { canvas: any; warnings: string[] } {
  const warnings: string[] = [];
  const canvas = createCanvas(ACTION_SIZE.width, ACTION_SIZE.height);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, ACTION_SIZE.width, ACTION_SIZE.height);
  const L = ADVANCED_ACTION_LAYOUT;

  const bg = ctx.createLinearGradient(0, 0, ACTION_SIZE.width, ACTION_SIZE.height);
  bg.addColorStop(0, '#2b241b');
  bg.addColorStop(0.55, '#221d17');
  bg.addColorStop(1, '#17130f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, ACTION_SIZE.width, ACTION_SIZE.height);
  strokeRoundRect(ctx, 10, 10, ACTION_SIZE.width - 20, ACTION_SIZE.height - 20, 24, '#b08a4e', 3);
  strokeRoundRect(ctx, 18, 18, ACTION_SIZE.width - 36, ACTION_SIZE.height - 36, 18, 'rgba(255,255,255,0.16)', 1);
  drawCornerFlourish(ctx, 28, 28, 62, '#e2c983');
  drawCornerFlourish(ctx, ACTION_SIZE.width - 28, 28, 62, '#e2c983', true, false);
  drawCornerFlourish(ctx, 28, ACTION_SIZE.height - 28, 62, '#e2c983', false, true);
  drawCornerFlourish(ctx, ACTION_SIZE.width - 28, ACTION_SIZE.height - 28, 62, '#e2c983', true, true);

  const artDrawn = drawFadedActionArt(ctx, record, assets, createCanvas, warnings);
  if (!artDrawn) {
    const { x, y, width, height, radius } = L.art;
    drawPlaceholderArt(ctx, x, y, width, height, radius, ACTION_COLOR_HEX[record.colorSet].primary, '插画占位');
  }

  // 左上角时机
  drawTimingStack(ctx, record.timings, L.icons, assets, warnings);

  // 标题
  drawParchment(ctx, L.title.x, L.title.y, L.title.width, L.title.height, 8);
  drawCenteredText(
    ctx,
    record.title,
    L.title.x + L.title.width / 2,
    L.title.y + 6,
    L.title.width - 50,
    L.title.height - 10,
    "'STSong', 'SimSun', serif",
    '#2b2118',
    40,
    24,
    '700',
  );

  // 效果文字
  drawParchment(ctx, L.body.x, L.body.y, L.body.width, L.body.height, 10);
  const bodyFont = "'Microsoft YaHei', 'SimHei', sans-serif";
  drawCenteredText(
    ctx,
    record.basicText.trim() || '基础效果（占位）',
    L.text1.x + L.text1.width / 2,
    L.text1.y,
    L.text1.width,
    L.text1.height,
    bodyFont,
    record.basicText.trim() ? '#2a2119' : 'rgba(70,52,30,0.45)',
    27,
    18,
  );
  const color = ACTION_COLOR_HEX[record.colorSet];
  if (color.secondary) {
    drawMedallion(ctx, L.medallion.x - 26, L.medallion.y, 34, color.primary, '•');
    drawMedallion(ctx, L.medallion.x + 26, L.medallion.y, 34, color.secondary, '•');
  } else {
    drawMedallion(ctx, L.medallion.x, L.medallion.y, L.medallion.radius, color.primary, '•');
  }
  drawCenteredText(
    ctx,
    record.powerText.trim() || '强化效果（占位）',
    L.text2.x + L.text2.width / 2,
    L.text2.y,
    L.text2.width,
    L.text2.height,
    bodyFont,
    record.powerText.trim() ? '#2a2119' : 'rgba(70,52,30,0.45)',
    27,
    18,
  );

  // 等级 + 编号
  ctx.save();
  ctx.font = `700 ${L.rank.size}px ${numeralFont()}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(40, 28, 10, 0.85)';
  ctx.strokeText(record.rank, L.rank.x, L.rank.y);
  ctx.fillStyle = '#f0d691';
  ctx.fillText(record.rank, L.rank.x, L.rank.y);
  ctx.restore();
  ctx.save();
  ctx.fillStyle = 'rgba(240, 226, 190, 0.7)';
  ctx.font = '600 15px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(record.number, L.number.x, L.number.y);
  ctx.restore();

  if (options.drawGuides) {
    ctx.save();
    ctx.strokeStyle = 'rgba(220, 40, 40, 0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(ACTION_SAFE.x, ACTION_SAFE.y, ACTION_SAFE.width, ACTION_SAFE.height);
    ctx.restore();
  }

  return { canvas, warnings };
}

function renderBasicActionCard(
  record: ActionRecord,
  assets: ActionAssetStore,
  createCanvas: (w: number, h: number) => any,
  options: { drawGuides?: boolean } = {},
): { canvas: any; warnings: string[] } {
  const warnings: string[] = [];
  const canvas = createCanvas(ACTION_SIZE.width, ACTION_SIZE.height);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, ACTION_SIZE.width, ACTION_SIZE.height);

  // 底色（不含文本框）；没有拆层素材时退回合并牌框。
  const back = assets.get(ACTION_FRAME_BACK_ASSET[record.colorSet]);
  const panel = assets.get(ACTION_FRAME_PANEL_ASSET[record.colorSet]) as
    | { width: number; height: number }
    | undefined;
  const frame = assets.get(ACTION_FRAME_ASSET[record.colorSet]);
  const base = back ?? frame;
  if (base) {
    ctx.drawImage(base as never, 0, 0, ACTION_SIZE.width, ACTION_SIZE.height);
    if (hasBakedLegacyBadge(ctx)) clearBakedLegacyBadge(ctx, base, createCanvas);
  } else {
    warnings.push(`缺少牌框资产：${ACTION_FRAME_ASSET[record.colorSet]}`);
    ctx.fillStyle = '#3f5d2f';
    ctx.fillRect(0, 0, ACTION_SIZE.width, ACTION_SIZE.height);
  }

  // 插画：铺满全卡、以标题牌中心为中线向下羽化，然后由文本框压在它上面。
  if (record.art?.assetId) {
    const artDrawn = drawFadedActionArt(ctx, record, assets, createCanvas, warnings);
    if (artDrawn && !panel && frame) {
      // 兜底：没有拆出文本框时，退回「下半部牌框整块重新盖回」，保证文字框不被大图盖住。
      warnings.push(`缺少文本框资产：${ACTION_FRAME_PANEL_ASSET[record.colorSet]}`);
      ctx.drawImage(
        frame as never,
        0,
        ACTION_TEXT_BOX_TOP,
        ACTION_SIZE.width,
        ACTION_SIZE.height - ACTION_TEXT_BOX_TOP,
        0,
        ACTION_TEXT_BOX_TOP,
        ACTION_SIZE.width,
        ACTION_SIZE.height - ACTION_TEXT_BOX_TOP,
      );
    }
  }

  // 下部 UI 文本框始终压在最上面（海报/文本/角标之前）。
  if (panel) {
    const offset = ACTION_PANEL_OFFSET[record.colorSet];
    ctx.drawImage(panel as never, offset.x, offset.y, panel.width, panel.height);
  }

  // 左上角时机
  drawTimingStack(ctx, record.timings, ACTION_TIMING, assets, warnings);

  // 右上角标：无 / 角色 / 等级；只有角色/等级才绘制 PNG。
  const badge = record.badge ?? DEFAULT_ACTION_BADGE;
  if (badge.kind !== 'none') {
    const badgeAsset = actionBadgeAsset(badge);
    const badgeImage = badgeAsset ? assets.get(badgeAsset) : undefined;
    if (badgeImage) {
      if (badge.kind === 'character') {
        // 英雄盾徽源 512，统一落到 96×96 槽位；旧 AAA–DDD 同样是 96×96。
        ctx.drawImage(
          badgeImage as never,
          ACTION_BADGE_BOX.x,
          ACTION_BADGE_BOX.y,
          ACTION_BADGE_BOX.width,
          ACTION_BADGE_BOX.height,
        );
      } else {
        // 官方等级图标是 I–V 宽高不一的罗马数字，按原生比例绘制，不能拉成 96×96。
        const image = badgeImage as { width: number; height: number };
        const height = Math.min(ACTION_BADGE_BOX.height, image.height);
        const scale = height / image.height;
        const width = image.width * scale;
        ctx.drawImage(
          badgeImage as never,
          ACTION_BADGE_BOX.x + (ACTION_BADGE_BOX.width - width) / 2,
          ACTION_BADGE_BOX.y + (ACTION_BADGE_BOX.height - height) / 2,
          width,
          height,
        );
      }
    } else if (badgeAsset) {
      warnings.push(`缺少行动角标：${badgeAsset}`);
    }
  }

  // 标题（按标题栏宽度自动缩字，长标题不会顶出牌框）
  ctx.save();
  ctx.fillStyle = ACTION_TEXT.title.color;
  ctx.strokeStyle = ACTION_TEXT.title.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const titleFamily = titleFont();
  let titleSize = Math.round(ACTION_TEXT.title.size * titleScale());
  const titleMaxWidth = ACTION_TEXT.titleMaxWidth;
  for (; titleSize > ACTION_TEXT.titleMinSize; titleSize -= 1) {
    ctx.font = `${titleSize}px ${titleFamily}`;
    if (ctx.measureText(record.title).width <= titleMaxWidth) break;
  }
  ctx.font = `${titleSize}px ${titleFamily}`;
  ctx.fillText(record.title, ACTION_TITLE.x, ACTION_TITLE.y);
  // STSong 没有粗体字重：用同色描边加粗（不换字体）
  const titleBold = titleBoldStroke(titleSize);
  if (titleBold > 0) {
    ctx.lineWidth = titleBold;
    ctx.lineJoin = 'round';
    ctx.strokeText(record.title, ACTION_TITLE.x, ACTION_TITLE.y);
  }
  ctx.restore();

  // 基础效果 / 强力效果：英文默认字号放大到与中文视觉一致，超框才逐级缩小
  for (const [text, center] of [
    [record.basicText, ACTION_BASIC],
    [record.powerText, ACTION_POWER],
  ] as const) {
    if (!text.trim()) continue;
    ctx.save();
    const family = bodyFont();
    const lineFactor = ACTION_TEXT.body.lineHeight / ACTION_TEXT.body.size;
    let size = Math.round(ACTION_TEXT.body.size * bodyScale());
    let lineHeight = Math.round(size * lineFactor);
    let lines: string[] = [];
    for (; size >= 16; size -= 1) {
      ctx.font = `${size}px ${family}`;
      lines = wrapLines(ctx, text, ACTION_TEXT.maxWidth);
      lineHeight = Math.round(size * lineFactor);
      if (lines.length * lineHeight <= ACTION_TEXT.bodyMaxHeight) break;
    }
    ctx.font = `${size}px ${family}`;
    ctx.fillStyle = ACTION_TEXT.body.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawCenteredLines(ctx, lines, center.x, center.y, lineHeight);
    ctx.restore();
  }

  // 卡面小图标
  for (const icon of record.icons ?? []) {
    const img = assets.get(icon.assetId);
    if (!img) {
      warnings.push(`缺少行动图标：${icon.assetId}`);
      continue;
    }
    ctx.drawImage(img as never, icon.x, icon.y, icon.width, icon.height);
  }

  if (options.drawGuides) {
    ctx.save();
    ctx.strokeStyle = 'rgba(220, 40, 40, 0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(ACTION_SAFE.x, ACTION_SAFE.y, ACTION_SAFE.width, ACTION_SAFE.height);
    ctx.restore();
  }

  return { canvas, warnings };
}

/** 导出：trim=成品 750×1050；bleed=整张 822×1122 */
export function renderActionExport(
  record: ActionRecord,
  assets: ActionAssetStore,
  mode: 'trim' | 'bleed',
  createCanvas: (w: number, h: number) => any,
): { canvas: any; dataUrl: string; size: number; warnings: string[] } {
  const { canvas: design, warnings } = renderActionCard(record, assets, createCanvas);
  if (mode === 'bleed') {
    return {
      canvas: design,
      dataUrl: withPngDpiDataUrl(design.toDataURL('image/png')),
      size: ACTION_SIZE.width,
      warnings,
    };
  }
  const canvas = createCanvas(750, 1050);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(design, -36, -36);
  return { canvas, dataUrl: withPngDpiDataUrl(canvas.toDataURL('image/png')), size: 750, warnings };
}
