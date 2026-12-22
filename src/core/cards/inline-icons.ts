/**
 * 卡面正文里的行内小图标（作者卡上用来强调特殊效果的图片，例如「剧毒」「吸血」「笨重」）。
 *
 * 做法：文字里用 `{iconId}` 标记（如 `血剧毒攻击5{poison}{vampire}。`），
 * 渲染时把标记换成图标并**参与断行**——图标宽度按字号等比缩放，文字绕开它排。
 * 高亮（瘴气符文）和图标共用同一份行布局，所以两者可以同时出现。
 *
 * 图标素材直接复用敌人图标的现成渲染图（public/assets/enemy/icons/），不另做一套。
 */

import { HIGHLIGHT_STYLE } from './highlight';

interface InlineIcon {
  id: string;
  zh: string;
  en: string;
  asset: string;
  /** 素材原始宽/高（按此等比缩放；改素材后运行 tests/unit-inline-icons 校验） */
  ratio: number;
}

/**
 * 2026-12-15 作者选定方案 D：行内图标整体为基准大小的 200%（×2.00）。
 * 正文字号不随图标放大而改变；行高由图标高度自动撑开。
 */
export const INLINE_ICON_SCALE = 2;

/**
 * 图标至少保留到这一比例（相对当前图标大小 = 字号 × INLINE_ICON_SCALE），
 * 避免多效果/长文本缩字时图标一起缩到看不清。当前最低 = 基准字号的 160%。
 */
export const INLINE_ICON_MIN_SCALE = 0.8;

export const INLINE_ICONS: InlineIcon[] = [
  { id: 'poison', zh: '剧毒', en: 'Poison', asset: 'enemy/icons/ability_poison_raw.png', ratio: 0.638 },
  { id: 'vampire', zh: '吸血', en: 'Vampire', asset: 'enemy/icons/ability_vampire.png', ratio: 0.608 },
  { id: 'heavy', zh: '笨重', en: 'Heavy', asset: 'enemy/icons/ability_heavy.png', ratio: 0.9931 },
  { id: 'fast', zh: '迅捷', en: 'Fast', asset: 'enemy/icons/ability_fast.png', ratio: 0.9724 },
  { id: 'assassinate', zh: '暗杀', en: 'Assassinate', asset: 'enemy/icons/ability_assassinate.png', ratio: 0.9432 },
  { id: 'brutal', zh: '凶蛮', en: 'Brutal', asset: 'enemy/icons/ability_brutal.png', ratio: 1 },
  { id: 'paralyse', zh: '麻痹', en: 'Paralyse', asset: 'enemy/icons/ability_paralyse.png', ratio: 0.8203 },
  { id: 'timid', zh: '胆小', en: 'Timid', asset: 'enemy/icons/ability_timid.png', ratio: 1.1579 },
  { id: 'steal', zh: '偷窃', en: 'Steal', asset: 'enemy/icons/ability_steal.png', ratio: 0.7874 },
  { id: 'incite', zh: '煽动', en: 'Incite', asset: 'enemy/icons/ability_incite.png', ratio: 1.1455 },
  { id: 'evolve', zh: '进化', en: 'Evolve', asset: 'enemy/icons/ability_evolve.png', ratio: 0.9423 },
  { id: 'nightchild', zh: '黑夜之子', en: 'Night child', asset: 'enemy/icons/ability_nightchild.png', ratio: 1 },
  { id: 'fire', zh: '火焰', en: 'Fire', asset: 'enemy/icons/resist_fire.png', ratio: 1.0409 },
  { id: 'ice', zh: '寒冰', en: 'Ice', asset: 'enemy/icons/resist_ice.png', ratio: 1.0894 },
];

/** 某个基准字号下，行内图标允许的最小高度（像素）；当前 = 基准字号 × 2.00 × 0.8。 */
export function inlineIconMinHeight(baseFontSize: number): number {
  return Math.max(1, Math.round(baseFontSize * INLINE_ICON_SCALE * INLINE_ICON_MIN_SCALE));
}

function inlineIcon(id: string): InlineIcon | undefined {
  return INLINE_ICONS.find((icon) => icon.id === id);
}

interface RichTextSegment {
  kind: 'text' | 'icon';
  /** 原文里的字符区间 [start, end)（图标 token 也算字符） */
  start: number;
  end: number;
  text: string;
  icon?: InlineIcon;
}

const TOKEN = /\{([a-z0-9_-]+)\}/g;

/** 与 drawRichCenteredText 共用的富文本分支判定：只要有 token 就走富文本布局。 */
export function hasInlineIconToken(text: string): boolean {
  return /\{[a-z0-9_-]+\}/.test(text);
}

/** 把正文拆成「文字 / 图标」段；未知 token 原样当文字。 */
export function parseRichText(text: string): RichTextSegment[] {
  const segments: RichTextSegment[] = [];
  let cursor = 0;
  TOKEN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TOKEN.exec(text))) {
    const icon = inlineIcon(match[1]);
    if (!icon) continue;
    if (match.index > cursor) {
      segments.push({ kind: 'text', start: cursor, end: match.index, text: text.slice(cursor, match.index) });
    }
    segments.push({ kind: 'icon', start: match.index, end: match.index + match[0].length, text: match[0], icon });
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) {
    segments.push({ kind: 'text', start: cursor, end: text.length, text: text.slice(cursor) });
  }
  return segments;
}

interface RichTextItem {
  kind: 'text' | 'icon';
  start: number;
  end: number;
  text: string;
  x: number;
  width: number;
  /** 图标用 */
  icon?: InlineIcon;
}

interface RichTextLine {
  items: RichTextItem[];
  start: number;
  end: number;
  width: number;
}

export interface RichTextLayout {
  lines: RichTextLine[];
  /** 图标高度（= 字号 × iconScale，但不低于调用方给出的最小高度） */
  iconHeight: number;
  /** 正文里是否真的出现了已知图标 token */
  hasIcons: boolean;
}

/**
 * 行内图标 + 文字的统一断行。
 * - 文字按字符量宽；
 * - 图标宽 = 图标高度 × 素材原始宽高比（等比缩放），换行时整体不拆；
 * - `minIconHeight` 用于多效果/长文本缩字时保住图标的最小可见高度。
 */
export function layoutRichText(
  text: string,
  options: {
    maxWidth: number;
    fontSize: number;
    measure: (text: string) => number;
    iconScale?: number;
    /** 图标高度下限（像素）；未传则只按字号缩放 */
    minIconHeight?: number;
  },
): RichTextLayout {
  const { maxWidth, fontSize, measure } = options;
  const iconHeight = Math.max(
    1,
    Math.round(fontSize * (options.iconScale ?? INLINE_ICON_SCALE)),
    Math.round(options.minIconHeight ?? 0),
  );
  const lines: RichTextLine[] = [];
  let line: RichTextItem[] = [];
  let lineWidth = 0;
  let hasIcons = false;

  const flush = () => {
    if (line.length) {
      lines.push({ items: line, start: line[0].start, end: line[line.length - 1].end, width: lineWidth });
    }
    line = [];
    lineWidth = 0;
  };

  for (const segment of parseRichText(text)) {
    if (segment.kind === 'icon' && segment.icon) {
      hasIcons = true;
      const width = iconHeight * segment.icon.ratio;
      if (line.length && lineWidth + width > maxWidth) flush();
      line.push({ kind: 'icon', start: segment.start, end: segment.end, text: segment.text, x: lineWidth, width, icon: segment.icon });
      lineWidth += width;
      continue;
    }
    for (let index = 0; index < segment.text.length; index += 1) {
      const char = segment.text[index];
      const charStart = segment.start + index;
      if (char === '\n') {
        flush();
        continue;
      }
      const width = measure(char);
      if (line.length && lineWidth + width > maxWidth) flush();
      line.push({ kind: 'text', start: charStart, end: charStart + 1, text: char, x: lineWidth, width });
      lineWidth += width;
    }
  }
  flush();
  return { lines, iconHeight, hasIcons };
}

/**
 * 2026-12-15 作者反馈：有图标的文本块不应让所有行都跟着图标撑高。
 * 只有包含图标的那一行需要至少 `iconHeight` 的行高，其余行保持正文默认行高；
 * 这样图标行与上下行的间距会稍大，而不会浪费其他行的空间。
 */
export interface RichTextLineBox {
  /** 相对段落顶部 */
  top: number;
  height: number;
}

export function richTextLineBoxes(layout: RichTextLayout, baseLineHeight: number): RichTextLineBox[] {
  let top = 0;
  return layout.lines.map((line) => {
    const hasIcon = line.items.some((item) => item.kind === 'icon');
    const height = hasIcon ? Math.max(baseLineHeight, layout.iconHeight) : baseLineHeight;
    const box = { top, height };
    top += height;
    return box;
  });
}

/** 多行文本按「仅图标行加高」后的总高度。 */
export function richTextHeight(layout: RichTextLayout, baseLineHeight: number): number {
  return richTextLineBoxes(layout, baseLineHeight).reduce((sum, box) => sum + box.height, 0);
}

interface RichRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface RichRectBaseOptions {
  top: number;
  lineHeight: number;
  /** 可选：与 layout.lines 一一对应的逐行行框；不传则按统一行高计算。 */
  lineBoxes?: readonly RichTextLineBox[];
  fontSize: number;
  padX?: number;
}

/**
 * 把某段字符区间换算成每行一个矩形；文字与图标连续成框。
 * 若选中的连续段里有图标，该框高度取「文字框高 / 行框高」中的较大者，
 * 让图标也被框住，并随逐行行高上下居中。
 */
function richTextRectsWithLineLeft(
  layout: RichTextLayout,
  start: number,
  end: number,
  options: RichRectBaseOptions & {
    lineLeft: (lineIndex: number, line: RichTextLine) => number;
  },
): RichRect[] {
  const { top, lineHeight, fontSize, lineLeft } = options;
  const padX = options.padX ?? 0;
  const boxes = options.lineBoxes ?? richTextLineBoxes(layout, lineHeight);
  const baseBoxHeight = Math.round(fontSize * HIGHLIGHT_STYLE.heightRatio);
  const rects: RichRect[] = [];
  layout.lines.forEach((line, lineIndex) => {
    const box = boxes[lineIndex];
    if (!box) return;
    let runStart: number | null = null;
    let runEnd = 0;
    let runHasIcon = false;
    const flushRun = () => {
      if (runStart === null || runEnd <= runStart) {
        runStart = null;
        runEnd = 0;
        runHasIcon = false;
        return;
      }
      const runHeight = runHasIcon ? Math.max(baseBoxHeight, box.height) : baseBoxHeight;
      rects.push({
        x: lineLeft(lineIndex, line) + runStart - padX,
        y: top + box.top + (box.height - runHeight) / 2,
        width: runEnd - runStart + padX * 2,
        height: runHeight,
      });
      runStart = null;
      runEnd = 0;
      runHasIcon = false;
    };
    for (const item of line.items) {
      const selected =
        item.kind === 'icon'
          ? item.end > start && item.start < end
          : item.start >= start && item.end <= end;
      if (selected) {
        if (runStart === null) runStart = item.x;
        runEnd = item.x + item.width;
        if (item.kind === 'icon') runHasIcon = true;
      } else {
        flushRun();
      }
    }
    flushRun();
  });
  return rects;
}

/** 由行布局算出某段文字的矩形（左对齐；每行连续文字和图标合成一个框）。 */
export function richTextRects(
  layout: RichTextLayout,
  start: number,
  end: number,
  options: RichRectBaseOptions & { left: number },
): RichRect[] {
  return richTextRectsWithLineLeft(layout, start, end, {
    top: options.top,
    lineHeight: options.lineHeight,
    lineBoxes: options.lineBoxes,
    fontSize: options.fontSize,
    padX: options.padX,
    lineLeft: () => options.left,
  });
}

/** 居中文本的同行矩形：每行的左右边界随该行实际宽度变化。 */
export function richTextRectsCentered(
  layout: RichTextLayout,
  start: number,
  end: number,
  options: RichRectBaseOptions & { centerX: number },
): RichRect[] {
  return richTextRectsWithLineLeft(layout, start, end, {
    top: options.top,
    lineHeight: options.lineHeight,
    lineBoxes: options.lineBoxes,
    fontSize: options.fontSize,
    padX: options.padX,
    lineLeft: (_lineIndex, line) => options.centerX - line.width / 2,
  });
}

/**
 * 居中富文本的指针命中测试（含行内图标）：
 * 返回原文里的字符下标；落在图标中心左侧返回 token 起点，右侧返回 token 终点。
 */
export function hitTestRichTextCentered(
  layout: RichTextLayout,
  lineBoxes: readonly RichTextLineBox[],
  x: number,
  y: number,
  options: { centerX: number; top: number },
): number | null {
  const total = lineBoxes.length
    ? lineBoxes[lineBoxes.length - 1].top + lineBoxes[lineBoxes.length - 1].height
    : 0;
  const relY = y - options.top;
  if (relY < 0 || relY >= total) return null;
  const lineIndex = lineBoxes.findIndex((box) => relY >= box.top && relY < box.top + box.height);
  if (lineIndex < 0) return null;
  const line = layout.lines[lineIndex];
  if (!line) return null;
  const lineLeft = options.centerX - line.width / 2;
  for (const item of line.items) {
    if (x < lineLeft + item.x + item.width / 2) return item.start;
  }
  return line.end;
}
