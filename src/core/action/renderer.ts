/** 基础行动卡渲染：牌框 + 插画 + 标题/效果文字 + 等级。 */

import { canvasToJpegDataUrl } from '../export-jpeg';
import { drawHighlightRect, highlightRectsCentered } from '../cards/highlight';
import { computeRichCenteredLayout, drawRichCenteredText } from '../cards/draw';
import { INLINE_ICONS, hasInlineIconToken } from '../cards/inline-icons';
import type { RichTextLayout, RichTextLineBox } from '../cards/inline-icons';
import { bodyFont, bodyScale, getFontLang, titleBoldStroke, titleFont, titleScale } from '../fonts';
import { psBodyFont, psTitleFont } from '../psd/text';
import type { DrawOp, PsdTextSpec } from '../psd/layers';
import type { ActionRecord } from './types';
import {
  ACTION_ART_FADE,
  ACTION_BADGE_BOX,
  ACTION_BASIC,
  ACTION_FRAME_ASSET,
  ACTION_FRAME_BACK_ASSET,
  ACTION_FRAME_PANEL_ASSET,
  ACTION_PANEL_OFFSET,
  ACTION_RANK_LAYOUT,
  ADVANCED_ACTION_PANEL_ASSET,
  ADVANCED_ACTION_PANEL_OFFSET,
  ACTION_POWER,
  ACTION_SAFE,
  ACTION_SIZE,
  ACTION_TEXT,
  ACTION_TEXT_BOX_TOP,
  ACTION_TIMING,
  ACTION_TITLE,
  DEFAULT_ACTION_BADGE,
  actionBadgeAsset,
  actionRankAsset,
} from './template';
import { drawTimingStack } from '../timing';
import { TIMING_ASSET } from '../cards/template';

export interface ActionAssetStore {
  get(path: string): unknown;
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
  const offsetX = record.art?.offsetX ?? 0;
  const offsetY = record.art?.offsetY ?? 0;
  if (
    typeof record.art?.x === 'number' &&
    typeof record.art?.y === 'number' &&
    typeof record.art?.width === 'number' &&
    typeof record.art?.height === 'number'
  ) {
    // 2026-12-05：作者 PSD 的完整插画层，按图层边界 1:1 摆放（scale/offset 只作为相对微调）。
    lctx.drawImage(
      art as never,
      record.art.x + offsetX,
      record.art.y + offsetY,
      record.art.width * scale,
      record.art.height * scale,
    );
  } else {
    // 旧数据：把裁切条铺满全卡（保留兼容）。
    const cover = Math.max(ACTION_SIZE.width / art.width, ACTION_SIZE.height / art.height) * scale;
    const width = art.width * cover;
    const height = art.height * cover;
    lctx.drawImage(
      art as never,
      (ACTION_SIZE.width - width) / 2 + offsetX,
      (ACTION_SIZE.height - height) / 2 + offsetY,
      width,
      height,
    );
  }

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

/** 断行（带回字符下标；高亮必须和绘制用同一套断行）。 */
function wrapLinesWithIndices(
  text: string,
  maxWidth: number,
  measure: (value: string) => number,
): Array<{ text: string; start: number; end: number }> {
  const lines: Array<{ text: string; start: number; end: number }> = [];
  let base = 0;
  for (const para of text.split('\n')) {
    let line = '';
    let lineStart = base;
    let cursor = base;
    for (const ch of para) {
      const test = line + ch;
      if (line && measure(test) > maxWidth) {
        lines.push({ text: line, start: lineStart, end: lineStart + line.length });
        lineStart = cursor;
        line = ch;
      } else {
        line = test;
      }
      cursor += ch.length;
    }
    lines.push({ text: line, start: lineStart, end: lineStart + line.length });
    base += para.length + 1;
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

const PAGE_FULL_BOX = { x: 0, y: 0, width: ACTION_SIZE.width, height: ACTION_SIZE.height };

/**
 * 行动卡的共享 draw-ops：牌框 / 插画 / 文本框 / 时机 / 角标 / 标题 / 两段效果 / 卡面图标。
 * 数组顺序 = Canvas 从底到顶；普通渲染与分层 PSD 导出共用。
 */
/** 行动卡正文的排版参数 + 实际断行（供界面「卡面拖选」命中测试复用，必须与绘制同源）。 */
export type ActionBodyTextInfo =
  | {
      hasInlineIcons: false;
      cx: number;
      blockTop: number;
      lineHeight: number;
      size: number;
      lines: Array<{ text: string; start: number; end: number }>;
    }
  | {
      hasInlineIcons: true;
      cx: number;
      blockTop: number;
      lineHeight: number;
      size: number;
      rich: { layout: RichTextLayout; lineBoxes: RichTextLineBox[] };
    };

export function measureActionBodyText(
  field: 'basicText' | 'powerText',
  text: string,
  measureCtx: CanvasRenderingContext2D,
): ActionBodyTextInfo | null {
  if (!text.trim()) return null;
  const center = field === 'basicText' ? ACTION_BASIC : ACTION_POWER;
  const family = bodyFont();
  const lineFactor = ACTION_TEXT.body.lineHeight / ACTION_TEXT.body.size;
  const startSize = Math.round(ACTION_TEXT.body.size * bodyScale());
  if (hasInlineIconToken(text)) {
    const layout = computeRichCenteredLayout(
      measureCtx,
      text,
      center.y - ACTION_TEXT.bodyMaxHeight / 2,
      ACTION_TEXT.maxWidth,
      ACTION_TEXT.bodyMaxHeight,
      family,
      startSize,
      16,
      '400',
      lineFactor,
    );
    return {
      hasInlineIcons: true,
      cx: center.x,
      blockTop: layout.blockTop,
      lineHeight: layout.lineHeight,
      size: layout.size,
      rich: { layout: layout.layout, lineBoxes: layout.lineBoxes },
    };
  }
  let size = startSize;
  let lineHeight = Math.round(size * lineFactor);
  let lines: Array<{ text: string; start: number; end: number }> = [];
  for (; size >= 16; size -= 1) {
    measureCtx.font = `${size}px ${family}`;
    lines = wrapLinesWithIndices(text, ACTION_TEXT.maxWidth, (value) => measureCtx.measureText(value).width);
    lineHeight = Math.round(size * lineFactor);
    if (lines.length * lineHeight <= ACTION_TEXT.bodyMaxHeight) break;
  }
  const total = lines.length * lineHeight;
  return { hasInlineIcons: false, cx: center.x, blockTop: center.y - total / 2, lineHeight, size, lines };
}

export function actionCardOps(
  record: ActionRecord,
  assets: ActionAssetStore,
  createCanvas: (w: number, h: number) => any,
): { ops: DrawOp[]; warnings: string[] } {
  const warnings: string[] = [];
  const ops: DrawOp[] = [];

  const back = assets.get(ACTION_FRAME_BACK_ASSET[record.colorSet]);
  // 2026-12-13：高级行动改用作者「高级行动」组导出的面板；底色仍复用基础行动的同源 back。
  const advanced = (record.tier ?? 'basic') === 'advanced';
  const panel = (advanced
    ? assets.get(ADVANCED_ACTION_PANEL_ASSET[record.colorSet])
    : assets.get(ACTION_FRAME_PANEL_ASSET[record.colorSet])) as
    | { width: number; height: number }
    | undefined;
  const panelOffset = advanced ? ADVANCED_ACTION_PANEL_OFFSET : ACTION_PANEL_OFFSET[record.colorSet];
  const panelAssetPath = advanced
    ? ADVANCED_ACTION_PANEL_ASSET[record.colorSet]
    : ACTION_FRAME_PANEL_ASSET[record.colorSet];
  const frame = assets.get(ACTION_FRAME_ASSET[record.colorSet]);
  const base = back ?? frame;
  if (base) {
    ops.push({
      key: 'frame',
      name: '牌框',
      group: '牌框与插画',
      required: true,
      box: PAGE_FULL_BOX,
      draw: (ctx) => {
        ctx.drawImage(base as never, 0, 0, ACTION_SIZE.width, ACTION_SIZE.height);
        if (hasBakedLegacyBadge(ctx)) clearBakedLegacyBadge(ctx, base, createCanvas);
      },
    });
  } else {
    warnings.push(`缺少牌框资产：${ACTION_FRAME_ASSET[record.colorSet]}`);
    ops.push({
      key: 'frame',
      name: '牌框',
      group: '牌框与插画',
      required: true,
      box: PAGE_FULL_BOX,
      draw: (ctx) => {
        ctx.fillStyle = '#3f5d2f';
        ctx.fillRect(0, 0, ACTION_SIZE.width, ACTION_SIZE.height);
      },
    });
  }

  // 插画：铺满全卡、以标题牌中心为中线向下羽化，然后由文本框压在它上面。
  if (record.art?.assetId && assets.get(record.art.assetId)) {
    ops.push({
      key: 'art',
      name: '插画',
      group: '牌框与插画',
      box: PAGE_FULL_BOX,
      draw: (ctx) => {
        const artWarnings: string[] = [];
        const artDrawn = drawFadedActionArt(ctx, record, assets, createCanvas, artWarnings);
        if (artDrawn && !panel && frame) {
          // 兜底：没有拆出文本框时，退回「下半部牌框整块重新盖回」，保证文字框不被大图盖住。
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
      },
    });
    if (!panel && frame) warnings.push(`缺少文本框资产：${panelAssetPath}`);
  } else if (record.art?.assetId) {
    warnings.push(`缺少插画资产：${record.art.assetId}`);
  }

  // 下部 UI 文本框始终压在最上面（海报/文本/角标之前）。
  if (panel) {
    const offset = panelOffset;
    ops.push({
      key: 'panel',
      name: '文本框',
      group: '牌框与插画',
      box: { x: offset.x, y: offset.y, width: panel.width, height: panel.height },
      draw: (ctx) => {
        ctx.drawImage(panel as never, offset.x, offset.y, panel.width, panel.height);
      },
    });
  }

  // 左上角时机
  const missingTimings = (record.timings ?? []).filter((timing) => !assets.get(TIMING_ASSET[timing]));
  for (const timing of missingTimings) warnings.push(`缺少时机素材：${TIMING_ASSET[timing]}`);
  if ((record.timings ?? []).length > 0) {
    ops.push({
      key: 'timings',
      name: '时机',
      group: '时机与角标',
      box: { x: 0, y: 0, width: 240, height: 640 },
      draw: (ctx) => drawTimingStack(ctx, record.timings, ACTION_TIMING, assets, []),
    });
  }

  // 右上角标：基础行动用 badge（无 / 角色 / 等级）；高级行动只由 rank 控制，
  // 避免旧记录里残留的 badge 和新的等级徽标叠在一起。
  const badge = record.badge ?? DEFAULT_ACTION_BADGE;
  if (!advanced && badge.kind !== 'none') {
    const badgeAsset = actionBadgeAsset(badge);
    const badgeImage = badgeAsset ? assets.get(badgeAsset) : undefined;
    if (badgeImage) {
      ops.push({
        key: 'badge',
        name: '角标',
        group: '时机与角标',
        box: { x: ACTION_BADGE_BOX.x - 20, y: ACTION_BADGE_BOX.y - 20, width: ACTION_BADGE_BOX.width + 40, height: ACTION_BADGE_BOX.height + 40 },
        draw: (ctx) => {
          if (badge.kind === 'character') {
            ctx.drawImage(
              badgeImage as never,
              ACTION_BADGE_BOX.x,
              ACTION_BADGE_BOX.y,
              ACTION_BADGE_BOX.width,
              ACTION_BADGE_BOX.height,
            );
          } else {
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
        },
      });
    } else if (badgeAsset) {
      warnings.push(`缺少行动角标：${badgeAsset}`);
    }
  }

  // 高级行动等级：无 / I / II。I/II 沿用部队 1/2 级同一张官方等级徽标；
  // 位置统一使用基础行动右上角标坐标（ACTION_BADGE_BOX 的中心，高度 93）。
  if (advanced) {
    const rank = record.rank ?? 'none';
    const rankAsset = actionRankAsset(rank);
    if (rankAsset) {
      const rankImage = assets.get(rankAsset) as { width: number; height: number } | undefined;
      if (rankImage && rankImage.width > 0 && rankImage.height > 0) {
        ops.push({
          key: 'rank',
          name: '等级',
          group: '时机与角标',
          box: {
            x: ACTION_RANK_LAYOUT.x - ACTION_RANK_LAYOUT.maxWidth / 2 - 10,
            y: ACTION_RANK_LAYOUT.y - ACTION_RANK_LAYOUT.height / 2 - 10,
            width: ACTION_RANK_LAYOUT.maxWidth + 20,
            height: ACTION_RANK_LAYOUT.height + 20,
          },
          draw: (ctx) => {
            const height = ACTION_RANK_LAYOUT.height;
            const scale = height / rankImage.height;
            const width = rankImage.width * scale;
            ctx.drawImage(
              rankImage as never,
              ACTION_RANK_LAYOUT.x - width / 2,
              ACTION_RANK_LAYOUT.y - height / 2,
              width,
              height,
            );
          },
        });
      } else {
        warnings.push(`缺少行动等级角标：${rankAsset}`);
      }
    }
  }

  // 标题（按标题栏宽度自动缩字，长标题不会顶出牌框）
  const measureCtx = createCanvas(8, 8).getContext('2d') as CanvasRenderingContext2D;
  const titleFamily = titleFont();
  let titleSize = Math.round(ACTION_TEXT.title.size * titleScale());
  for (; titleSize > ACTION_TEXT.titleMinSize; titleSize -= 1) {
    measureCtx.font = `${titleSize}px ${titleFamily}`;
    if (measureCtx.measureText(record.title).width <= ACTION_TEXT.titleMaxWidth) break;
  }
  const titleText: PsdTextSpec = {
    content: record.title,
    fontName: psTitleFont(),
    fontSize: titleSize,
    lineHeight: Math.round(titleSize * 1.2),
    color: ACTION_TEXT.title.color,
    align: 'center',
    anchorX: ACTION_TITLE.x,
    anchorY: ACTION_TITLE.y + titleSize * 0.36,
    fauxBold: getFontLang() === 'zh',
  };
  ops.push({
    key: 'title',
    name: '标题',
    group: '文字',
    box: { x: ACTION_TITLE.x - 300, y: ACTION_TITLE.y - 60, width: 600, height: 120 },
    text: titleText,
    draw: (ctx) => {
      ctx.save();
      ctx.fillStyle = ACTION_TEXT.title.color;
      ctx.strokeStyle = ACTION_TEXT.title.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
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
    },
  });

  // 基础效果 / 强力效果：英文默认字号放大到与中文视觉一致，超框才逐级缩小
  for (const [key, name, text, center] of [
    ['basic', '基础效果', record.basicText, ACTION_BASIC],
    ['power', '强力效果', record.powerText, ACTION_POWER],
  ] as const) {
    if (!text.trim()) continue;
    const family = bodyFont();
    const lineFactor = ACTION_TEXT.body.lineHeight / ACTION_TEXT.body.size;
    let size = Math.round(ACTION_TEXT.body.size * bodyScale());
    let lineHeight = Math.round(size * lineFactor);
    let lineInfos: Array<{ text: string; start: number; end: number }> = [];
    let lines: string[] = [];
    for (; size >= 16; size -= 1) {
      measureCtx.font = `${size}px ${family}`;
      lineInfos = wrapLinesWithIndices(text, ACTION_TEXT.maxWidth, (value) => measureCtx.measureText(value).width);
      lines = lineInfos.map((line) => line.text);
      lineHeight = Math.round(size * lineFactor);
      if (lines.length * lineHeight <= ACTION_TEXT.bodyMaxHeight) break;
    }
    const total = lines.length * lineHeight;
    const hasInlineIcons = hasInlineIconToken(text);
    const textSpec: PsdTextSpec = {
      content: lines.join('\n'),
      fontName: psBodyFont(),
      fontSize: size,
      lineHeight,
      color: ACTION_TEXT.body.color,
      align: 'center',
      anchorX: center.x,
      anchorY: center.y - total / 2 + lineHeight / 2 + size * 0.36,
    };
    ops.push({
      key,
      name,
      group: '文字',
      box: { x: center.x - 300, y: center.y - 120, width: 600, height: 240 },
      text: textSpec,
      draw: (ctx) => {
        ctx.save();
        ctx.font = `${size}px ${family}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        // 瘴气符文高亮：先画框、再压字；与上面同一份断行，换行后自动拆成每行一个框
        const field = key === 'basic' ? 'basicText' : 'powerText';
        const highlights = (record.highlights ?? []).filter(
          (highlight) => highlight.field === field && highlight.paragraph === 0,
        );
        // 富文本分支由 drawRichCenteredText 按自己的行布局画高亮，这里不能再用旧断行重画一遍。
        if (highlights.length > 0 && !hasInlineIcons) {
          const blockTop = center.y - total / 2;
          for (const highlight of highlights) {
            const rects = highlightRectsCentered(lineInfos, highlight.start, highlight.end, {
              centerX: center.x,
              blockTop,
              lineHeight,
              fontSize: size,
              measure: (value) => ctx.measureText(value).width,
            });
            for (const rect of rects) drawHighlightRect(ctx, rect);
          }
        }
        ctx.fillStyle = ACTION_TEXT.body.color;
        // 正文里带 {iconId} 时走富文本排版（图标参与断行），否则保持原路径
        if (hasInlineIcons) {
          drawRichCenteredText(
            ctx,
            text,
            center.x,
            center.y - ACTION_TEXT.bodyMaxHeight / 2,
            ACTION_TEXT.maxWidth,
            ACTION_TEXT.bodyMaxHeight,
            family,
            ACTION_TEXT.body.color,
            Math.round(ACTION_TEXT.body.size * bodyScale()),
            16,
            '400',
            {
              // 富文本正文沿用行动卡的默认行距（与 PSD / 拖选测量同一比例）。
              lineHeight: ACTION_TEXT.body.lineHeight / ACTION_TEXT.body.size,
              highlights: highlights.map((h) => ({ start: h.start, end: h.end })),
              icon: (id) => {
                const icon = INLINE_ICONS.find((item) => item.id === id);
                if (!icon) return undefined;
                return assets?.get(icon.asset) as { width: number; height: number } | undefined;
              },
            },
          );
          ctx.restore();
          return;
        }
        drawCenteredLines(ctx, lines, center.x, center.y, lineHeight);
        ctx.restore();
      },
    });
  }

  // 卡面小图标
  for (const [index, icon] of (record.icons ?? []).entries()) {
    const img = assets.get(icon.assetId);
    if (!img) {
      warnings.push(`缺少行动图标：${icon.assetId}`);
      continue;
    }
    ops.push({
      key: `icon.${index}`,
      name: getFontLang() === 'en' ? `Card icon ${index + 1}` : `卡面图标 ${index + 1}`,
      group: '卡面图标',
      box: { x: icon.x - 8, y: icon.y - 8, width: icon.width + 16, height: icon.height + 16 },
      draw: (ctx) => {
        ctx.drawImage(img as never, icon.x, icon.y, icon.width, icon.height);
      },
    });
  }

  return { ops, warnings };
}

export function renderActionCard(
  record: ActionRecord,
  assets: ActionAssetStore,
  createCanvas: (w: number, h: number) => any,
  options: { drawGuides?: boolean } = {},
): { canvas: any; warnings: string[] } {
  const warnings: string[] = [];
  const canvas = createCanvas(ACTION_SIZE.width, ACTION_SIZE.height);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, ACTION_SIZE.width, ACTION_SIZE.height);
  const { ops, warnings: opWarnings } = actionCardOps(record, assets, createCanvas);
  warnings.push(...opWarnings);
  for (const op of ops) op.draw(ctx);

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
      dataUrl: canvasToJpegDataUrl(design),
      size: ACTION_SIZE.width,
      warnings,
    };
  }
  const canvas = createCanvas(750, 1050);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(design, -36, -36);
  return { canvas, dataUrl: canvasToJpegDataUrl(canvas), size: 750, warnings };
}
