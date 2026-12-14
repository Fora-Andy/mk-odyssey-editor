/**
 * 攻击数字保护区：只有数字及必要边距参与排布碰撞。
 *
 * 火焰、冰晶、烟雾和主体外轮廓允许交叠；完整外轮廓仍由统一布局求解器
 * 逐枚检查安全圆。真实 alpha 素材与逐值字形覆盖率避免把透明空隙误算成
 * 数字遮挡。没有字形表的多位数仍使用保守矩形，不会静默放过遮挡。
 */
import {
  containRect,
  getIconShape,
  intersectArea,
  numberBoundsOf,
  rectCoveredRatio,
  unionBounds,
  type Box,
  type VisibleBounds,
} from '../../core/geometry';
import { getIcon } from '../../core/icons';
import { decodeAlphaRle } from '../../core/alpha-rle';
import alphaJson from '../../data/icon-alpha.json';
import digitJson from '../../data/attack-digits.json';

export const ATTACK_NUMBER_PADDING = 1;
type StoredMask = { size: number; rle: string };
type MaskCell = { index: number; alpha: number };
type Mask = { size: number; data: Uint8Array; cells: MaskCell[]; ink: number };

const MASKS = alphaJson as Record<string, StoredMask>;
const DIGITS = digitJson as Record<string, Record<string, StoredMask>>;
const decodedMasks = new Map<string, Mask | undefined>();

/** 通用布局同时保护 0–9，切换数值不需要重新排版。 */
export function attackNumberBoundsOf(
  iconId: string,
  box: Box,
  value?: string | number,
  protectAllDigits = false,
): Box | undefined {
  const digits = protectAllDigits ? Array.from({ length: 10 }, (_, digit) => digit) : [];
  const actual = numberBoundsOf(iconId, box, value);
  const measured = unionBounds([
    ...digits.map((digit) => numberBoundsOf(iconId, box, digit)),
    actual,
  ].filter((bounds): bounds is Box => !!bounds));
  if (!measured) return undefined;
  return {
    x: measured.x - ATTACK_NUMBER_PADDING,
    y: measured.y - ATTACK_NUMBER_PADDING,
    width: measured.width + ATTACK_NUMBER_PADDING * 2,
    height: measured.height + ATTACK_NUMBER_PADDING * 2,
  };
}

function decodeMask(key: string, stored?: StoredMask): Mask | undefined {
  if (decodedMasks.has(key)) return decodedMasks.get(key);
  if (!stored) {
    decodedMasks.set(key, undefined);
    return undefined;
  }
  const data = decodeAlphaRle(stored.rle, stored.size * stored.size);
  const cells: MaskCell[] = [];
  let ink = 0;
  for (let index = 0; index < data.length; index++) {
    const alpha = data[index] / 255;
    if (!alpha) continue;
    cells.push({ index, alpha });
    ink += alpha;
  }
  const result = { size: stored.size, data, cells, ink };
  decodedMasks.set(key, result);
  return result;
}

function alphaMaskOf(iconId: string): Mask | undefined {
  const asset = getIcon(iconId)?.asset;
  return decodeMask(`silhouette:${iconId}`, asset ? MASKS[asset] : undefined);
}

function glyphMaskOf(iconId: string, value: string | number): Mask | undefined {
  return decodeMask(`glyph:${iconId}:${value}`, DIGITS[iconId]?.[String(value)]);
}

/** 目标数字矩形被素材实际不透明像素覆盖的面积比例。 */
export function attackPixelCoverageOf(
  iconId: string,
  box: Box,
  target: Box,
): number | undefined {
  const shape = getIconShape(iconId);
  const mask = alphaMaskOf(iconId);
  if (!shape || !mask || target.width <= 0 || target.height <= 0) return undefined;
  const draw = containRect(shape, box);
  const cw = draw.width / mask.size;
  const ch = draw.height / mask.size;
  if (cw <= 0 || ch <= 0) return 0;
  const left = Math.max(0, Math.floor((target.x - draw.x) / cw));
  const right = Math.min(mask.size - 1, Math.ceil((target.x + target.width - draw.x) / cw) - 1);
  const top = Math.max(0, Math.floor((target.y - draw.y) / ch));
  const bottom = Math.min(mask.size - 1, Math.ceil((target.y + target.height - draw.y) / ch) - 1);
  let covered = 0;
  for (let row = top; row <= bottom; row++) {
    for (let column = left; column <= right; column++) {
      const alpha = mask.data[row * mask.size + column] / 255;
      if (alpha === 0) continue;
      const cell = { x: draw.x + column * cw, y: draw.y + row * ch, width: cw, height: ch };
      covered += intersectArea(cell, target) * alpha;
    }
  }
  return Math.min(1, covered / (target.width * target.height));
}

/** 障碍数字没有逐值字形表时，使用其完整数字框保守判定。 */
export function attackNumberCoverageOf(
  cover: { iconId: string; box: Box; bounds: VisibleBounds },
  target: Box,
): number {
  return attackPixelCoverageOf(cover.iconId, cover.box, target)
    ?? rectCoveredRatio(cover.bounds, target);
}

export interface AttackNumberTarget {
  iconId: string;
  box: Box;
  bounds: VisibleBounds;
  value?: string | number;
  protectAllDigits?: boolean;
}

function valuesOf(target: AttackNumberTarget): (string | number)[] {
  const values: (string | number)[] = target.protectAllDigits
    ? Array.from({ length: 10 }, (_, digit) => digit)
    : [];
  if (target.value != null && !values.map(String).includes(String(target.value))) values.push(target.value);
  return values;
}

/** 把目标字形采样点换算到设计画布，再逆变换到覆盖素材的采样坐标。 */
function coveredInk(target: AttackNumberTarget, targetMask: Mask, cover: AttackNumberTarget, coverMask: Mask): number {
  const targetShape = getIconShape(target.iconId);
  const coverShape = getIconShape(cover.iconId);
  if (!targetShape || !coverShape || targetMask.size !== coverMask.size) return targetMask.ink;
  const targetDraw = containRect(targetShape, target.box);
  const coverDraw = containRect(coverShape, cover.box);
  const size = targetMask.size;
  let covered = 0;
  for (const cell of targetMask.cells) {
    const x = targetDraw.x + ((cell.index % size) + 0.5) / size * targetDraw.width;
    const y = targetDraw.y + (Math.floor(cell.index / size) + 0.5) / size * targetDraw.height;
    const column = Math.floor((x - coverDraw.x) / coverDraw.width * size);
    const row = Math.floor((y - coverDraw.y) / coverDraw.height * size);
    if (column < 0 || column >= size || row < 0 || row >= size) continue;
    covered += Math.min(cell.alpha, coverMask.data[row * size + column] / 255);
  }
  return covered;
}

/** 图标真实像素对目标字形的覆盖率；逐值检查，未烘焙值回退矩形。 */
export function attackGlyphCoverageOf(
  cover: AttackNumberTarget,
  target: AttackNumberTarget,
): number {
  const silhouette = alphaMaskOf(cover.iconId);
  let maximum = 0;
  for (const value of valuesOf(target)) {
    const glyph = glyphMaskOf(target.iconId, value);
    const number = attackNumberBoundsOf(target.iconId, target.box, value);
    if (glyph && silhouette && number && glyph.ink > 0) {
      if (intersectArea(cover.bounds.rect, number) > 0) {
        maximum = Math.max(maximum, coveredInk(target, glyph, cover, silhouette) / glyph.ink);
      }
    } else if (number) {
      maximum = Math.max(maximum, attackNumberCoverageOf(cover, number));
    }
  }
  return maximum;
}

/** 两枚数字的真实字形重叠率；多位数等未烘焙值回退数字框检查。 */
export function attackGlyphOverlapRatio(a: AttackNumberTarget, b: AttackNumberTarget): number {
  let maximum = 0;
  for (const av of valuesOf(a)) for (const bv of valuesOf(b)) {
    const am = glyphMaskOf(a.iconId, av);
    const bm = glyphMaskOf(b.iconId, bv);
    const an = attackNumberBoundsOf(a.iconId, a.box, av);
    const bn = attackNumberBoundsOf(b.iconId, b.box, bv);
    if (am && bm && an && bn && am.ink > 0 && bm.ink > 0) {
      if (intersectArea(an, bn) > 0) {
        maximum = Math.max(maximum,
          coveredInk(a, am, b, bm) / am.ink,
          coveredInk(b, bm, a, am) / bm.ink,
        );
      }
    } else if (an && bn) {
      maximum = Math.max(maximum, numberBoxesOverlapRatio(an, bn));
    }
  }
  return maximum;
}

/** 两个数字显示框不得相互压盖（未烘焙值回退）。 */
export function numberBoxesOverlapRatio(a: Box, b: Box): number {
  return intersectArea(a, b) / Math.min(a.width * a.height, b.width * b.height);
}
