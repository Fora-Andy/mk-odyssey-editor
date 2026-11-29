/** 名望数字：原字体已绝版，只能用图片（只有一套金色浮雕版）。 */

import data from '../data/renown.json';
import type { Box } from './geometry';

interface RenownData {
  values: Record<string, string>;
  height: number;
  widths?: Record<string, number>;
}

const RENOWN = data as RenownData;

export function getRenownAsset(value: string | undefined): string | undefined {
  if (value == null || value === '') return undefined;
  return RENOWN.values[value];
}

export function renownHeight(): number {
  return RENOWN.height;
}

/** 数字图原图宽度（高度统一为 63），用于计算实际可见数字区。 */
export function renownWidth(value: string | undefined): number | undefined {
  if (value == null || value === '') return undefined;
  return RENOWN.widths?.[value];
}

/**
 * 名望数字在卡面上的实际可见框。
 * 渲染器把数字图以“高的 63px”居中覆盖在名望 placement 上（见 renderer.ts），
 * 宽度按数字图原比例换算；字体缺图时按代码字号的近似宽度兜底。
 */
export function renownDigitRect(
  value: string | undefined,
  banner: Box,
): Box | undefined {
  if (value == null || value === '') return undefined;
  const height = renownHeight();
  const rawWidth = renownWidth(value);
  const width = rawWidth ?? height * 0.62 * Math.max(1, value.length);
  return {
    x: banner.x + banner.width / 2 - width / 2,
    y: banner.y + banner.height / 2 - height / 2,
    width,
    height,
  };
}

export function allRenownAssets(): string[] {
  return Object.values(RENOWN.values);
}

export function renownValues(): string[] {
  return Object.keys(RENOWN.values);
}
