/** 卡牌原型共用的 Canvas 绘制工具（无外部素材，全部程序绘制）。 */

import { getFontLang, titleFont } from '../fonts';
import { drawHighlightRect, highlightRectsCentered, HIGHLIGHT_STYLE } from './highlight';
import {
  hasInlineIconToken,
  inlineIconMinHeight,
  layoutRichText,
  richTextLineBoxes,
  richTextRectsCentered,
} from './inline-icons';
import type { RichTextLayout, RichTextLineBox } from './inline-icons';

/** 居中文本水平裁剪多留的像素，容纳字形抗锯齿/末字收笔略超出 advance 的情况。 */
const CENTERED_CLIP_HORIZONTAL_PAD = 2;

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
): void {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function strokeRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  stroke: string,
  lineWidth = 2,
): void {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

/** 羊皮纸面板：暖色渐变 + 细横纹 + 边框。 */
export function drawParchment(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 10,
  fill: [string, string] = ['#f4e8ca', '#e3d0a8'],
  border = '#b3925d',
): void {
  const gradient = ctx.createLinearGradient(x, y, x, y + h);
  gradient.addColorStop(0, fill[0]);
  gradient.addColorStop(1, fill[1]);
  fillRoundRect(ctx, x, y, w, h, radius, gradient);
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.clip();
  ctx.strokeStyle = 'rgba(120, 92, 48, 0.08)';
  ctx.lineWidth = 1;
  for (let ly = y + 14; ly < y + h; ly += 22) {
    ctx.beginPath();
    ctx.moveTo(x + 6, ly);
    ctx.lineTo(x + w - 6, ly);
    ctx.stroke();
  }
  ctx.restore();
  strokeRoundRect(ctx, x, y, w, h, radius, border, 2);
}

/** 插画占位：斜纹 + 山形/太阳 + “插画占位”。 */
export function drawPlaceholderArt(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  tint = '#5b4b6e',
  label = getFontLang() === 'en' ? 'Artwork placeholder' : '插画占位',
): void {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.clip();
  const gradient = ctx.createLinearGradient(x, y, x, y + h);
  gradient.addColorStop(0, shade(tint, 0.28));
  gradient.addColorStop(1, shade(tint, -0.35));
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 2;
  for (let i = -h; i < w; i += 28) {
    ctx.beginPath();
    ctx.moveTo(x + i, y + h);
    ctx.lineTo(x + i + h, y);
    ctx.stroke();
  }
  // 远山剪影
  ctx.fillStyle = 'rgba(20, 16, 24, 0.24)';
  ctx.beginPath();
  ctx.moveTo(x, y + h * 0.78);
  ctx.lineTo(x + w * 0.22, y + h * 0.5);
  ctx.lineTo(x + w * 0.4, y + h * 0.72);
  ctx.lineTo(x + w * 0.6, y + h * 0.42);
  ctx.lineTo(x + w * 0.8, y + h * 0.68);
  ctx.lineTo(x + w, y + h * 0.5);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
  ctx.fill();
  // 太阳/月
  ctx.fillStyle = 'rgba(255, 238, 190, 0.22)';
  ctx.beginPath();
  ctx.arc(x + w * 0.76, y + h * 0.24, Math.min(w, h) * 0.09, 0, Math.PI * 2);
  ctx.fill();
  // 文案
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.round(Math.min(w, h) * 0.085)}px "Microsoft YaHei", "SimHei", sans-serif`;
  ctx.fillText(label, x + w / 2, y + h / 2);
  ctx.font = `${Math.round(Math.min(w, h) * 0.038)}px "Segoe UI", sans-serif`;
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.fillText('ARTWORK PLACEHOLDER', x + w / 2, y + h / 2 + Math.min(w, h) * 0.085);
  ctx.restore();
  strokeRoundRect(ctx, x, y, w, h, radius, 'rgba(255,255,255,0.16)', 2);
}

/** 一行文字及其在原文中的字符区间（供文本框高亮/命中测试使用）。 */
interface WrappedLine {
  text: string;
  /** 在原文里的起始下标（含） */
  start: number;
  /** 在原文里的结束下标（不含） */
  end: number;
}

/**
 * 与 `wrapLines` **完全同一套规则**的断行，但带回字符下标。
 * 高亮框和鼠标命中必须用这个，否则会和实际绘制错位。
 */
function wrapLinesWithIndices(
  text: string,
  maxWidth: number,
  measure: (value: string) => number,
): WrappedLine[] {
  const lines: WrappedLine[] = [];
  /** 中文标点不单独起行；宁可轻微超出也不让“。”独占一行。 */
  const trailingPunctuation = '。，、；：！？）》】”’…';
  let base = 0;
  for (const paragraph of text.split('\n')) {
    let line = '';
    let lineStart = base;
    let cursor = base;
    for (const ch of paragraph) {
      const test = line + ch;
      if (line && measure(test) > maxWidth && !trailingPunctuation.includes(ch)) {
        lines.push({ text: line, start: lineStart, end: lineStart + line.length });
        lineStart = cursor;
        line = ch;
      } else {
        line = test;
      }
      cursor += ch.length;
    }
    lines.push({ text: line, start: lineStart, end: lineStart + line.length });
    base += paragraph.length + 1;
  }
  return lines;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  return wrapLinesWithIndices(text, maxWidth, (value) => ctx.measureText(value).width).map((line) => line.text);
}

/** 量出 `drawCenteredText` 最终会用的字号/断行/行高（不绘制）。 */
export function measureCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxHeight: number,
  fontFamily: string,
  startSize = 32,
  minSize = 20,
  weight = '400',
  lineHeightFactor = 1.38,
): { size: number; lines: string[]; lineHeight: number; total: number; top: number } {
  let size = startSize;
  let lines: string[] = [];
  let lineHeight = 0;
  for (; size >= minSize; size -= 1) {
    ctx.font = `${weight} ${size}px ${fontFamily}`;
    lines = wrapLines(ctx, text, maxWidth);
    lineHeight = Math.round(size * lineHeightFactor);
    if (lines.length * lineHeight <= maxHeight) break;
  }
  const total = lines.length * lineHeight;
  return { size, lines, lineHeight, total, top: Math.max(0, (maxHeight - total) / 2) };
}

/** 左对齐文本的断行（单位与 `drawLeftText` 相同）。 */
export function measureLeftText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  fontFamily: string,
  size: number,
  weight = '400',
): string[] {
  ctx.font = `${weight} ${size}px ${fontFamily}`;
  return wrapLines(ctx, text, maxWidth);
}

/** 居中多行文本；返回使用的字号。 */
interface CenteredTextOptions {
  /** 白色外发光：先画一层浅色发光，再压深色字。 */
  glow?: { color: string; blur: number };
  /** 限制在文字框内，避免溢出。 */
  clip?: boolean;
  /** 行高倍数；默认 1.38。法术正文作者模板为 41.67/29.17≈1.43。 */
  lineHeight?: number;
  /**
   * 2026-12-13 瘴气符文：这段文字要高亮的字符区间（段内 [start,end)）。
   * 与 `wrapLinesWithIndices` 共用同一份断行，换行后自动拆成每行一个框。
   */
  highlights?: ReadonlyArray<{ start: number; end: number }>;
  /**
   * 2026-12-13 行内图标取图。给了这个函数、且正文里含 `{iconId}` 时，
   * `drawCenteredText` 自动切换到富文本排版（图标参与断行）。
   */
  icon?: (id: string) => { width: number; height: number } | undefined;
  /**
   * 伪粗体：按「字号 × 该系数」用同色描边加粗文字。
   * 用于 STSong 这类没有粗体字重的中文字体（不换字体也要够粗）。
   */
  boldStrokeFactor?: number;
}

/**
 * 居中文本的排版结果（字号已按框高缩到合适值）。
 * `drawCenteredText` 与界面上的「拖选命中测试」都用它，保证两边算法完全一致。
 */
interface CenteredLayout {
  size: number;
  lineHeight: number;
  lines: WrappedLine[];
  /** 文本块顶部（第一行行框的顶） */
  blockTop: number;
}

/** 算出 `drawCenteredText` 会用的字号 / 断行 / 行高 / 文本块顶部（不绘制）。 */
export function computeCenteredLayout(
  measureCtx: CanvasRenderingContext2D,
  text: string,
  top: number,
  maxWidth: number,
  maxHeight: number,
  fontFamily: string,
  startSize: number,
  minSize: number,
  weight: string,
  lineHeightFactor = 1.38,
): CenteredLayout {
  let size = startSize;
  let lines: WrappedLine[] = [];
  let lineHeight = 0;
  for (; size >= minSize; size -= 1) {
    measureCtx.font = `${weight} ${size}px ${fontFamily}`;
    lines = wrapLinesWithIndices(text, maxWidth, (value) => measureCtx.measureText(value).width);
    lineHeight = Math.round(size * lineHeightFactor);
    if (lines.length * lineHeight <= maxHeight) break;
  }
  const total = lines.length * lineHeight;
  return { size, lineHeight, lines, blockTop: top + Math.max(0, (maxHeight - total) / 2) };
}

export interface RichCenteredLayout {
  size: number;
  lineHeight: number;
  layout: RichTextLayout;
  lineBoxes: RichTextLineBox[];
  total: number;
  blockTop: number;
}

/**
 * 算出 `drawRichCenteredText` 会用的字号 / 断行 / 逐行行框 / 文本块顶部。
 * 预览的拖选命中、高亮框与正式渲染共用这一份结果，行内图标导致某行变高时也一致。
 */
export function computeRichCenteredLayout(
  measureCtx: CanvasRenderingContext2D,
  text: string,
  top: number,
  maxWidth: number,
  maxHeight: number,
  fontFamily: string,
  startSize: number,
  minSize: number,
  weight: string,
  lineHeightFactor = 1.38,
): RichCenteredLayout {
  const minIconHeight = inlineIconMinHeight(startSize);
  let size = startSize;
  let layout = layoutRichText(text, {
    maxWidth,
    fontSize: size,
    measure: (value) => measureCtx.measureText(value).width,
    minIconHeight,
  });
  let lineBoxes = richTextLineBoxes(layout, Math.round(size * lineHeightFactor));
  for (let candidate = startSize; candidate >= minSize; candidate -= 1) {
    size = candidate;
    measureCtx.font = `${weight} ${size}px ${fontFamily}`;
    layout = layoutRichText(text, {
      maxWidth,
      fontSize: size,
      measure: (value) => measureCtx.measureText(value).width,
      minIconHeight,
    });
    lineBoxes = richTextLineBoxes(layout, Math.round(size * lineHeightFactor));
    const totalHeight = lineBoxes.length
      ? lineBoxes[lineBoxes.length - 1].top + lineBoxes[lineBoxes.length - 1].height
      : 0;
    if (totalHeight <= maxHeight) break;
  }
  const total = lineBoxes.length
    ? lineBoxes[lineBoxes.length - 1].top + lineBoxes[lineBoxes.length - 1].height
    : 0;
  return {
    size,
    lineHeight: Math.round(size * lineHeightFactor),
    layout,
    lineBoxes,
    total,
    blockTop: top + Math.max(0, (maxHeight - total) / 2),
  };
}

export function drawCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  top: number,
  maxWidth: number,
  maxHeight: number,
  fontFamily: string,
  color: string,
  startSize = 32,
  minSize = 20,
  weight = '400',
  options: CenteredTextOptions = {},
): number {
  // 正文里带 {iconId} 时改用富文本排版（图标参与断行）；否则完全走原路径
  if (options.icon && hasInlineIconToken(text)) {
    return drawRichCenteredText(ctx, text, cx, top, maxWidth, maxHeight, fontFamily, color, startSize, minSize, weight, options);
  }
  let size = startSize;
  let lineInfos: WrappedLine[] = [];
  let lines: string[] = [];
  let lineHeight = 0;
  const layout = computeCenteredLayout(ctx, text, top, maxWidth, maxHeight, fontFamily, startSize, minSize, weight, options.lineHeight ?? 1.38);
  size = layout.size;
  lineInfos = layout.lines;
  lines = lineInfos.map((line) => line.text);
  lineHeight = layout.lineHeight;
  ctx.save();
  ctx.font = `${weight} ${size}px ${fontFamily}`;
  if (options.clip) {
    // 标点收尾行允许轻微超出 wrap 宽度；裁剪框至少覆盖实际最宽行，避免行首/行尾字被切。
    const widestLine = lines.reduce((widest, line) => Math.max(widest, ctx.measureText(line).width), 0);
    const clipWidth = Math.max(maxWidth, widestLine) + CENTERED_CLIP_HORIZONTAL_PAD;
    ctx.beginPath();
    ctx.rect(cx - clipWidth / 2, top, clipWidth, maxHeight);
    ctx.clip();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const total = lines.length * lineHeight;
  const blockTop = top + Math.max(0, (maxHeight - total) / 2);
  let y = top + Math.max(0, (maxHeight - total) / 2) + lineHeight / 2;

  // 高亮（瘴气符文）先画在文字下面
  for (const highlight of options.highlights ?? []) {
    const rects = highlightRectsCentered(lineInfos, highlight.start, highlight.end, {
      centerX: cx,
      blockTop,
      lineHeight,
      fontSize: size,
      measure: (value) => ctx.measureText(value).width,
    });
    for (const rect of rects) drawHighlightRect(ctx, rect);
  }

  if (options.glow) {
    ctx.save();
    ctx.fillStyle = options.glow.color;
    ctx.shadowColor = options.glow.color;
    ctx.shadowBlur = options.glow.blur;
    for (const line of lines) {
      ctx.fillText(line, cx, y);
      y += lineHeight;
    }
    ctx.restore();
    y = top + Math.max(0, (maxHeight - total) / 2) + lineHeight / 2;
  }

  ctx.fillStyle = color;
  for (const line of lines) {
    ctx.fillText(line, cx, y);
    y += lineHeight;
  }
  if (options.boldStrokeFactor) {
    // 伪粗体：同色描边，字重不够的中文字体靠这个加粗（字体本身不换）
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(0.6, size * options.boldStrokeFactor);
    ctx.lineJoin = 'round';
    y = top + Math.max(0, (maxHeight - total) / 2) + lineHeight / 2;
    for (const line of lines) {
      ctx.strokeText(line, cx, y);
      y += lineHeight;
    }
  }
  ctx.restore();
  return size;
}

interface RichCenteredOptions extends CenteredTextOptions {
  /** 行内图标取图：返回已加载的图片；缺图时该图标位置留空 */
  icon?: (id: string) => { width: number; height: number } | undefined;
}

/**
 * 2026-12-13 带行内图标的居中文本（行动 / 法术 / 神器）。
 *
 * 只有在正文里出现 `{iconId}` 标记时才走这里；没有标记时各卡继续走原来的
 * `drawCenteredText` / `drawCenteredLines`，保证既有像素基线不变。
 *
 * 图标与文字共用一份行布局，所以图标会参与断行（文字绕开它排），
 * 高亮框也从同一份布局算，不会错位。
 */
export function drawRichCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  top: number,
  maxWidth: number,
  maxHeight: number,
  fontFamily: string,
  color: string,
  startSize = 26,
  minSize = 16,
  weight = '400',
  options: RichCenteredOptions = {},
): number {
  const lineHeightFactor = options.lineHeight ?? 1.38;
  const computed = computeRichCenteredLayout(
    ctx,
    text,
    top,
    maxWidth,
    maxHeight,
    fontFamily,
    startSize,
    minSize,
    weight,
    lineHeightFactor,
  );
  const { size, layout, lineBoxes, blockTop } = computed;
  const widestLine = layout.lines.reduce((widest, line) => Math.max(widest, line.width), 0);
  const clipWidth = Math.max(maxWidth, widestLine) + CENTERED_CLIP_HORIZONTAL_PAD;
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  if (options.clip) {
    ctx.beginPath();
    ctx.rect(cx - clipWidth / 2, top, clipWidth, maxHeight);
    ctx.clip();
  }
  ctx.font = `${weight} ${size}px ${fontFamily}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  // 高亮先画（文字压在上面）：每行按实际行框居中；一段文字和图标合成一个框。
  for (const highlight of options.highlights ?? []) {
    const rects = richTextRectsCentered(layout, highlight.start, highlight.end, {
      centerX: cx,
      top: blockTop,
      lineHeight: computed.lineHeight,
      lineBoxes,
      fontSize: size,
      padX: HIGHLIGHT_STYLE.padX,
    });
    for (const rect of rects) drawHighlightRect(ctx, rect);
  }

  layout.lines.forEach((line, lineIndex) => {
    const lineLeft = cx - line.width / 2;
    const box = lineBoxes[lineIndex];
    const y = blockTop + box.top + box.height / 2;
    for (const item of line.items) {
      if (item.kind === 'text') {
        ctx.fillStyle = color;
        ctx.fillText(item.text, lineLeft + item.x, y);
        continue;
      }
      const image = options.icon?.(item.icon?.id ?? '');
      if (!image) continue;
      const h = layout.iconHeight;
      ctx.drawImage(image as never, lineLeft + item.x, y - h / 2, item.width, h);
    }
  });
  ctx.restore();
  return size;
}

/** 左对齐段落；返回最后一行基线。 */export function drawLeftText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  top: number,
  maxWidth: number,
  fontFamily: string,
  color: string,
  size = 26,
  lineHeight = 36,
  weight = '400',
): number {
  ctx.save();
  ctx.font = `${weight} ${size}px ${fontFamily}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let y = top + lineHeight / 2;
  for (const line of wrapLines(ctx, text, maxWidth)) {
    ctx.fillText(line, x, y);
    y += lineHeight;
  }
  ctx.restore();
  return y;
}

export function drawDivider(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  color = 'rgba(80, 58, 30, 0.55)',
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y - 7);
  ctx.lineTo(x + w / 2 + 8, y);
  ctx.lineTo(x + w / 2, y + 7);
  ctx.lineTo(x + w / 2 - 8, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** 圆形颜色徽章；dual 时由调用方画两枚。 */
export function drawMedallion(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  label: string,
  ring = '#e6d29a',
): void {
  ctx.save();
  const gradient = ctx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.3, radius * 0.15, cx, cy, radius);
  gradient.addColorStop(0, shade(color, 0.25));
  gradient.addColorStop(1, shade(color, -0.2));
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ring;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(30, 22, 12, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = readableOn(color);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(radius * 0.72)}px ${titleFont()}`;
  ctx.fillText(label, cx, cy + 2);
  ctx.restore();
}

/** 神圣/无色徽章：金色圆 + 光芒。 */
export function drawHolyMedallion(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number): void {
  ctx.save();
  const gradient = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius);
  gradient.addColorStop(0, '#fff7d6');
  gradient.addColorStop(1, '#c79f45');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f0d98f';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 250, 220, 0.9)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 12; i += 1) {
    const angle = (Math.PI * 2 * i) / 12;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * (radius - 4), cy + Math.sin(angle) * (radius - 4));
    ctx.lineTo(cx + Math.cos(angle) * (radius + 12), cy + Math.sin(angle) * (radius + 12));
    ctx.stroke();
  }
  ctx.fillStyle = '#5a4119';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(radius * 0.7)}px ${titleFont()}`;
  ctx.fillText(getFontLang() === 'en' ? 'Holy' : '圣', cx, cy + 2);
  ctx.restore();
}

/** 角花：简化版金色卷草。 */
export function drawCornerFlourish(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  flipX = false,
  flipY = false,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.045);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.7);
  ctx.bezierCurveTo(0, size * 0.18, size * 0.18, 0, size * 0.7, 0);
  ctx.bezierCurveTo(size * 0.42, size * 0.16, size * 0.44, size * 0.42, size * 0.24, size * 0.5);
  ctx.bezierCurveTo(size * 0.42, size * 0.52, size * 0.5, size * 0.7, size * 0.44, size * 0.88);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(size * 0.68, size * 0.32, size * 0.07, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/** 盾牌形（部队右下防御）。 */
export function shieldPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
): void {
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy - h * 0.42);
  ctx.quadraticCurveTo(cx, cy - h * 0.54, cx + w / 2, cy - h * 0.42);
  ctx.lineTo(cx + w / 2, cy + h * 0.08);
  ctx.quadraticCurveTo(cx + w * 0.36, cy + h * 0.38, cx, cy + h / 2);
  ctx.quadraticCurveTo(cx - w * 0.36, cy + h * 0.38, cx - w / 2, cy + h * 0.08);
  ctx.closePath();
}

export function shade(hex: string, amount: number): string {
  const value = hex.replace('#', '');
  const num = parseInt(value.length === 3 ? value.split('').map((c) => c + c).join('') : value, 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 0xff) + Math.round(255 * amount)));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 0xff) + Math.round(255 * amount)));
  const b = Math.max(0, Math.min(255, (num & 0xff) + Math.round(255 * amount)));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

export function readableOn(hex: string): string {
  const value = hex.replace('#', '');
  const num = parseInt(value.length === 3 ? value.split('').map((c) => c + c).join('') : value, 16);
  const lum = 0.299 * ((num >> 16) & 0xff) + 0.587 * ((num >> 8) & 0xff) + 0.114 * (num & 0xff);
  return lum > 150 ? '#2a2118' : '#fff7e8';
}
