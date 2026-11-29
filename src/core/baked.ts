/** 由 Photoshop 从原智能对象烘焙的图标贴图（含数字），运行时直接使用。 */

import baked from '../data/baked.json';

const BAKED = baked as Record<string, Record<string, string>>;

export function getBakedAsset(iconId: string, value: string | undefined): string | undefined {
  if (value == null || value === '') return undefined;
  return BAKED[iconId]?.[value];
}

export function allBakedAssets(): string[] {
  return Object.values(BAKED).flatMap((byValue) => Object.values(byValue));
}

export function bakedValues(iconId: string): string[] {
  return Object.keys(BAKED[iconId] ?? {});
}
