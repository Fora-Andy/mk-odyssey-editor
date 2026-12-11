/**
 * 部队效果块布局（2026-12-09 修正）。
 *
 * 正文区按效果条数**等分**：
 *  - 1 条：整块文本区，文字/魔力图标在正中间；
 *  - 2 条：各 1/2，分割线在正中间；
 *  - 3 条：各 1/3，分割线在 1/3、2/3；
 *  - 4 条：各 1/4，分割线在 1/4、1/2、3/4。
 * 每条效果在自己的等分区域内垂直居中；字号按区域高度自适应缩小。
 */
import { layoutRichText, type RichTextLayout } from './inline-icons';
import type { UnitMagicColor } from './types';

export interface UnitEffectEntry {
  text: string;
  magic?: UnitMagicColor;
}

export interface UnitEffectBlock {
  text: string;
  layout: RichTextLayout;
  /** 文本块顶部 */
  top: number;
  /** 等分区域顶部/高度（魔力图标按区域中心放） */
  regionTop: number;
  regionHeight: number;
  left: number;
  width: number;
  height: number;
}

export interface UnitEffectDivider {
  /** 分割线顶部 y（x 由模板固定） */
  y: number;
  /** 等分线中心 y（= y + 高度/2） */
  centerY: number;
}

export interface UnitEffectsLayout {
  fontSize: number;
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
}): UnitEffectEntry[] {
  const source = record.effects?.length
    ? record.effects
    : splitUnitEffects(record.bodyText);
  const entries = source
    .map((text, index) => ({
      text: text.trim(),
      magic: record.effectMagic?.[index] ?? undefined,
    }))
    .filter((entry) => entry.text.length > 0);
  return entries.length > 0 ? entries : [{ text: '部队能力文字（占位）' }];
}

export function unitEffectTexts(record: {
  effects?: string[];
  bodyText?: string;
  effectMagic?: Array<UnitMagicColor | null>;
}): string[] {
  return unitEffectEntries(record).map((entry) => entry.text);
}

/** UI 用：保留空行产生的空效果，便于添加新效果后继续输入。 */
export function splitUnitEffectsForUi(bodyText: string | undefined): string[] {
  if (!bodyText) return [''];
  return bodyText.split(/\n\s*\n/);
}

export function joinUnitEffects(effects: readonly string[]): string {
  return effects.map((text) => text.trim()).join('\n\n');
}

export interface LayoutUnitEffectsOptions {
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
  const effects = sourceEffects.length > 0 ? sourceEffects : ['部队能力文字（占位）'];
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

  for (; fontSize >= minSize; fontSize -= 1) {
    lineHeight = Math.max(1, Math.round(fontSize * ratio));
    layouts = effects.map((text, index) =>
      layoutRichText(text, {
        maxWidth: widthAt(index),
        fontSize,
        measure: (value) => options.measure(value, fontSize),
      }),
    );
    heights = layouts.map((layout) => layout.lines.length * lineHeight);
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
