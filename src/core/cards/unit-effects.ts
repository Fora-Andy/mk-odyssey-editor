/**
 * 部队效果块布局（2026-12-09 修正）。
 *
 * 正文区按效果条数**等分**：
 *  - 1 条：整块文本区，文字/魔力/行动图标在正中间；
 *  - 2 条：各 1/2，分割线在正中间；
 *  - 3 条：各 1/3，分割线在 1/3、2/3；
 *  - 4 条：各 1/4，分割线在 1/4、1/2、3/4。
 * 每条效果在自己的等分区域内垂直居中；字号按区域高度自适应缩小。
 */
import {
  adjustHighlightsForTextEdit,
  removeHighlightParagraph,
  shiftHighlightParagraphs,
  type TextHighlight,
} from './highlight';
import { inlineIconMinHeight, layoutRichText, richTextHeight, type RichTextLayout } from './inline-icons';
import { localizePlaceholder } from '../psd/layer-labels';
import type { UnitActionIcon, UnitMagicColor } from './types';

interface UnitEffectEntry {
  text: string;
  magic?: UnitMagicColor;
  /** 2026-12-14 晚：效果文字左侧的行动图标（可选）。 */
  action?: UnitActionIcon;
}

interface UnitEffectBlock {
  text: string;
  layout: RichTextLayout;
  /** 文本块顶部 */
  top: number;
  /** 等分区域顶部/高度（魔力/行动图标按区域中心放） */
  regionTop: number;
  regionHeight: number;
  left: number;
  width: number;
  height: number;
}

interface UnitEffectDivider {
  /** 分割线顶部 y（x 由模板固定） */
  y: number;
  /** 等分线中心 y（= y + 高度/2） */
  centerY: number;
}

interface UnitEffectsLayout {
  fontSize: number;
  /** 普通文本行的默认行高；含图标的行可能更高，用 `richTextLineBoxes()` 取逐行行框。 */
  lineHeight: number;
  effects: UnitEffectBlock[];
  dividers: UnitEffectDivider[];
  totalHeight: number;
}

export function splitUnitEffects(bodyText: string | undefined): string[] {
  return (bodyText ?? '')
    .split(/\n\s*\n/)
    .map((text) => text.trim())
    .filter(Boolean);
}

/** 渲染用：优先 effects 数组，旧数据回退 bodyText；空效果忽略。 */
export function unitEffectEntries(record: {
  effects?: string[];
  bodyText?: string;
  effectMagic?: Array<UnitMagicColor | null>;
  effectActions?: Array<UnitActionIcon | null>;
}): UnitEffectEntry[] {
  const source = record.effects?.length
    ? record.effects
    : splitUnitEffects(record.bodyText);
  const entries = source
    .map((text, index) => ({
      text: text.trim(),
      magic: record.effectMagic?.[index] ?? undefined,
      action: record.effectActions?.[index] ?? undefined,
    }))
    .filter((entry) => entry.text.length > 0);
  return entries.length > 0 ? entries : [{ text: localizePlaceholder('部队能力文字（占位）') }];
}

export function unitEffectTexts(record: {
  effects?: string[];
  bodyText?: string;
  effectMagic?: Array<UnitMagicColor | null>;
  effectActions?: Array<UnitActionIcon | null>;
}): string[] {
  return unitEffectEntries(record).map((entry) => entry.text);
}

/** UI 用：保留空行产生的空效果，便于添加新效果后继续输入。 */
export function splitUnitEffectsForUi(bodyText: string | undefined): string[] {
  if (!bodyText) return [''];
  return bodyText.split(/\n\s*\n/);
}

/**
 * 部队效果文字编辑后，让 bodyText 的瘴气符文区间继续贴住原来的文字：
 * - 效果仍有文字：按 trim 后的文字差值平移/扩展；
 * - 效果被清空：删掉该段所有高亮，后面的段落号前移；
 * - 空效果被写入文字：该段插入到渲染列表，后面的段落号后移。
 */
export function updateUnitEffectHighlights(
  highlights: readonly TextHighlight[] | undefined,
  oldEffects: readonly string[],
  effectIndex: number,
  newText: string,
): TextHighlight[] | undefined {
  const before = (oldEffects[effectIndex] ?? '').trim();
  const after = newText.trim();
  if (before === after) return highlights as TextHighlight[] | undefined;
  const paragraph = oldEffects.slice(0, effectIndex).filter((effect) => effect.trim()).length;
  if (before && after) {
    return adjustHighlightsForTextEdit(highlights, 'bodyText', paragraph, before, after);
  }
  if (before && !after) {
    return removeHighlightParagraph(highlights, 'bodyText', paragraph);
  }
  return shiftHighlightParagraphs(highlights, 'bodyText', paragraph, 1);
}

interface LayoutUnitEffectsOptions {
  /** 每条效果的可用宽度；带魔力图标的效果会用较窄的列 */
  width: number | ((index: number) => number);
  /** 每条效果文字左边界；默认 0（由调用方叠加） */
  left?: number | ((index: number) => number);
  top: number;
  maxHeight: number;
  startSize: number;
  startLineHeight: number;
  /** 分割线高度（素材 19px） */
  dividerHeight: number;
  minSize?: number;
  /** 按字号测量文字宽度；调用方负责设置 canvas 字体 */
  measure: (text: string, fontSize: number) => number;
}

export function layoutUnitEffects(
  sourceEffects: readonly string[],
  options: LayoutUnitEffectsOptions,
): UnitEffectsLayout {
  const effects = sourceEffects.length > 0 ? sourceEffects : [localizePlaceholder('部队能力文字（占位）')];
  const ratio = options.startLineHeight / options.startSize;
  const minSize = options.minSize ?? 16;
  const count = effects.length;
  const regionHeight = options.maxHeight / count;
  // 多效果时，区域上下要给分割线让出半个线高（再留 2px 呼吸）
  const availableHeight =
    count > 1 ? Math.max(1, regionHeight - options.dividerHeight - 4) : options.maxHeight;
  const widthAt = (index: number) =>
    typeof options.width === 'function' ? options.width(index) : options.width;
  const leftAt = (index: number) =>
    options.left === undefined
      ? 0
      : typeof options.left === 'function'
        ? options.left(index)
        : options.left;
  let fontSize = options.startSize;
  let lineHeight = options.startLineHeight;
  let layouts: RichTextLayout[] = [];
  let heights: number[] = [];
  const minIconHeight = inlineIconMinHeight(options.startSize);

  for (; fontSize >= minSize; fontSize -= 1) {
    lineHeight = Math.max(1, Math.round(fontSize * ratio));
    layouts = effects.map((text, index) =>
      layoutRichText(text, {
        maxWidth: widthAt(index),
        fontSize,
        measure: (value) => options.measure(value, fontSize),
        minIconHeight,
      }),
    );
    // 只有含图标的行加高；其他行保持当前字号下的默认行高。
    heights = layouts.map((layout) => richTextHeight(layout, lineHeight));
    if (heights.every((height) => height <= availableHeight)) break;
  }
  if (fontSize < minSize) fontSize = minSize;

  const blocks: UnitEffectBlock[] = effects.map((text, index) => {
    const height = heights[index];
    const regionTop = options.top + index * regionHeight;
    return {
      text,
      layout: layouts[index],
      top: regionTop + (regionHeight - height) / 2,
      regionTop,
      regionHeight,
      left: leftAt(index),
      width: widthAt(index),
      height,
    };
  });
  const dividers: UnitEffectDivider[] = Array.from({ length: Math.max(0, count - 1) }, (_, index) => {
    const centerY = options.top + (index + 1) * regionHeight;
    return { y: centerY - options.dividerHeight / 2, centerY };
  });

  return {
    fontSize,
    lineHeight,
    effects: blocks,
    dividers,
    totalHeight: options.maxHeight,
  };
}

/** 一条渐隐区（卡面像素坐标，线性 0↔1）。 */
interface UnitMagicBandFade {
  start: number;
  end: number;
}

/** 魔力底色的纵向色带（卡面像素坐标）。 */
export interface UnitMagicBand {
  /** 该色带覆盖的效果下标 */
  effectIndex: number;
  /** 该效果自己的区域（分割线为界） */
  top: number;
  bottom: number;
  /**
   * 实际绘制范围。上方相邻色带也要渐隐时，这里会**向上多铺半条渐隐区**
   * （`top - half`），用来给上一条的渐隐当不透明底，避免露出羊皮纸。
   */
  drawTop: number;
  /** 同理，下方相邻色带也要渐隐时向下多铺半条渐隐区 */
  drawBottom: number;
  /** 向下渐显（只有「上方没有魔力」时才需要，从透明到实心） */
  fadeIn?: UnitMagicBandFade;
  /** 渐隐（有下一条效果时才有，**以分割线为中点**，上下各 half） */
  fadeOut?: UnitMagicBandFade;
}

/**
 * 按效果分割线把「对话框」切成色带（2026-12-13，渐隐以分割线为中线）。
 *
 * 渐隐的**叠加数学**：如果相邻两条带都从 1 各自降到 0，交界处合成 alpha 是
 * `1-(1-a)(1-a)`，中点只有 0.75 → 会漏出 25% 的羊皮纸。
 * 所以要满足「渐变区里至少一方恒为 1」：
 *  - 渐隐区以分割线 `d` 为中点：`[d-half, d+half]`（作者要求分界线是渐变中线，上下才平衡）；
 *  - 上一条在整段渐隐区里从 1 线性淡到 0，所以它的绘制下界要延伸到 `d+half`；
 *  - 下一条若也有魔力，就把纹理**向上铺到 `d-half`** 并保持全不透明，画在下层；
 *    上一条渐隐盖在它上面 → 渐变区合成 alpha 恒为 1，只是两色交叉溶解；
 *  - 下一条若没有魔力，上一条照样渐隐到 `d+half`，自然淡回羊皮纸（这是想要的效果）。
 *
 * 因此**绘制顺序必须是「先下后上」**（见渲染器）。
 *
 * @param layout    `layoutUnitEffects` 的结果
 * @param box       `UNIT_MAGIC_BG.box`（对话框正文区上下界）
 * @param hasMagic  每条效果是否选了魔力颜色
 * @param fade      渐隐区**总长度**（以分割线为中心，上下各占一半）
 * @param maxRatio  半条渐隐区最多占相邻色带高度的比例（默认 0.45，保证留出实心区）
 */
export function unitMagicBgBands(
  layout: UnitEffectsLayout,
  box: { top: number; bottom: number },
  hasMagic: readonly boolean[] = [],
  fade = 0,
  maxRatio = 0.45,
): UnitMagicBand[] {
  const count = layout.effects.length;
  const tops = layout.effects.map((_, index) =>
    index === 0 ? box.top : layout.dividers[index - 1].centerY,
  );
  const bottoms = layout.effects.map((_, index) =>
    index === count - 1 ? box.bottom : layout.dividers[index].centerY,
  );
  const heights = layout.effects.map((_, index) => bottoms[index] - tops[index]);
  // 每条分割线上的渐隐半宽：以分割线为中点，上下各 half
  const halfAt = (divider: number) =>
    Math.max(
      0,
      Math.min(
        Math.floor(fade / 2),
        Math.floor(heights[divider] * maxRatio),
        Math.floor(heights[divider + 1] * maxRatio),
      ),
    );

  return layout.effects.map((_, index) => {
    const top = tops[index];
    const bottom = bottoms[index];
    let drawTop = top;
    let drawBottom = bottom;
    let fadeIn: UnitMagicBandFade | undefined;
    let fadeOut: UnitMagicBandFade | undefined;
    if (index > 0) {
      const half = halfAt(index - 1);
      if (half > 0) {
        // 上界 = 分割线 - half；上一条要渐隐时这里还要当它的不透明底
        drawTop = top - half;
        if (!hasMagic[index - 1]) {
          fadeIn = { start: top - half, end: top + half };
        }
      }
    }
    if (index < count - 1) {
      const half = halfAt(index);
      if (half > 0) {
        // 下界 = 分割线 + half（渐隐越过分界线，中线才落在分割线上）
        drawBottom = bottom + half;
        fadeOut = { start: bottom - half, end: bottom + half };
      }
    }
    return { effectIndex: index, top, bottom, drawTop, drawBottom, fadeIn, fadeOut };
  });
}
