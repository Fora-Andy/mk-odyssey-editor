/**
 * 卡面正文里的行内小图标（作者卡上用来强调特殊效果的图片，例如「剧毒」「吸血」「笨重」）。
 *
 * 做法：文字里用 `{iconId}` 标记（如 `血剧毒攻击5{poison}{vampire}。`），
 * 渲染时把标记换成图标并**参与断行**——图标宽度按字号等比缩放，文字绕开它排。
 * 高亮（瘴气符文）和图标共用同一份行布局，所以两者可以同时出现。
 *
 * 图标素材直接复用敌人图标的现成渲染图（public/assets/enemy/icons/），不另做一套。
 */

export interface InlineIcon {
  id: string;
  zh: string;
  en: string;
  asset: string;
  /** 宽/高（用于按字号算宽度） */
  ratio: number;
}

export const INLINE_ICONS: InlineIcon[] = [
  { id: 'poison', zh: '剧毒', en: 'Poison', asset: 'enemy/icons/ability_poison_raw.png', ratio: 0.638 },
  { id: 'vampire', zh: '吸血', en: 'Vampire', asset: 'enemy/icons/ability_vampire.png', ratio: 0.608 },
  { id: 'heavy', zh: '笨重', en: 'Heavy', asset: 'enemy/icons/ability_heavy.png', ratio: 0.62 },
  { id: 'fast', zh: '迅捷', en: 'Fast', asset: 'enemy/icons/ability_fast.png', ratio: 0.62 },
  { id: 'assassinate', zh: '暗杀', en: 'Assassinate', asset: 'enemy/icons/ability_assassinate.png', ratio: 0.62 },
  { id: 'brutal', zh: '凶蛮', en: 'Brutal', asset: 'enemy/icons/ability_brutal.png', ratio: 0.62 },
  { id: 'paralyse', zh: '麻痹', en: 'Paralyse', asset: 'enemy/icons/ability_paralyse.png', ratio: 0.62 },
  { id: 'timid', zh: '胆小', en: 'Timid', asset: 'enemy/icons/ability_timid.png', ratio: 0.62 },
  { id: 'steal', zh: '偷窃', en: 'Steal', asset: 'enemy/icons/ability_steal.png', ratio: 0.62 },
  { id: 'incite', zh: '煽动', en: 'Incite', asset: 'enemy/icons/ability_incite.png', ratio: 0.62 },
  { id: 'evolve', zh: '进化', en: 'Evolve', asset: 'enemy/icons/ability_evolve.png', ratio: 0.62 },
  { id: 'nightchild', zh: '黑夜之子', en: 'Night child', asset: 'enemy/icons/ability_nightchild.png', ratio: 0.62 },
  { id: 'fire', zh: '火焰', en: 'Fire', asset: 'enemy/icons/resist_fire.png', ratio: 0.62 },
  { id: 'ice', zh: '寒冰', en: 'Ice', asset: 'enemy/icons/resist_ice.png', ratio: 0.62 },
];

export function inlineIcon(id: string): InlineIcon | undefined {
  return INLINE_ICONS.find((icon) => icon.id === id);
}

export interface RichTextSegment {
  kind: 'text' | 'icon';
  /** 原文里的字符区间 [start, end)（图标 token 也算字符） */
  start: number;
  end: number;
  text: string;
  icon?: InlineIcon;
}

const TOKEN = /\{([a-z0-9_-]+)\}/g;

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

export interface RichTextItem {
  kind: 'text' | 'icon';
  start: number;
  end: number;
  text: string;
  x: number;
  width: number;
  /** 图标用 */
  icon?: InlineIcon;
}

export interface RichTextLine {
  items: RichTextItem[];
  start: number;
  end: number;
  width: number;
}

export interface RichTextLayout {
  lines: RichTextLine[];
  /** 图标高度（= 字号 × iconScale） */
  iconHeight: number;
}

/**
 * 行内图标 + 文字的统一断行。
 * - 文字按字符量宽；
 * - 图标宽 = 字号 × ratio（高度 = 字号），换行时整体不拆。
 */
export function layoutRichText(
  text: string,
  options: {
    maxWidth: number;
    fontSize: number;
    measure: (text: string) => number;
    iconScale?: number;
  },
): RichTextLayout {
  const { maxWidth, fontSize, measure } = options;
  const iconHeight = Math.round(fontSize * (options.iconScale ?? 1));
  const lines: RichTextLine[] = [];
  let line: RichTextItem[] = [];
  let lineWidth = 0;

  const flush = () => {
    if (line.length) {
      lines.push({ items: line, start: line[0].start, end: line[line.length - 1].end, width: lineWidth });
    }
    line = [];
    lineWidth = 0;
  };

  for (const segment of parseRichText(text)) {
    if (segment.kind === 'icon' && segment.icon) {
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
  return { lines, iconHeight };
}

export interface RichRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 由行布局算出某段文字的矩形（每行连续文字一个框、图标单独一个框）。 */
export function richTextRects(
  layout: RichTextLayout,
  start: number,
  end: number,
  options: { left: number; top: number; lineHeight: number; fontSize: number; padX?: number },
): RichRect[] {
  const { left, top, lineHeight, fontSize } = options;
  const padX = options.padX ?? 0;
  const rects: RichRect[] = [];
  const boxHeight = Math.round(fontSize * 1.15);
  const yOf = (lineIndex: number) => top + lineIndex * lineHeight + (lineHeight - boxHeight) / 2;
  layout.lines.forEach((line, lineIndex) => {
    let runStartX: number | null = null;
    let runEndX = 0;
    const flushRun = () => {
      if (runStartX !== null && runEndX > runStartX) {
        rects.push({ x: left + runStartX - padX, y: yOf(lineIndex), width: runEndX - runStartX + padX * 2, height: boxHeight });
      }
      runStartX = null;
      runEndX = 0;
    };
    for (const item of line.items) {
      if (item.kind === 'text' && item.start >= start && item.end <= end) {
        if (runStartX === null) runStartX = item.x;
        runEndX = item.x + item.width;
        continue;
      }
      flushRun();
      if (item.kind === 'icon' && item.end > start && item.start < end) {
        rects.push({ x: left + item.x - padX, y: yOf(lineIndex), width: item.width + padX * 2, height: boxHeight });
      }
    }
    flushRun();
  });
  return rects;
}