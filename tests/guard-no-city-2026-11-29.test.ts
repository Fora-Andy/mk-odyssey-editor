import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { ICONS } from '../src/core/icons';
import { bakedValues, getBakedAsset } from '../src/core/baked';
import { buildDefenceLayout, defenceSelectionCounts } from '../src/types/enemy/defence-layout';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { validateEnemyRecord } from '../src/core/schema';
import { GHOST } from '../src/data/enemies';

const root = path.resolve('public/assets');
const assetPath = (id: string) => path.join(root, ICONS[id].asset);
const bakedPath = (value: string) => path.join(root, 'enemy/baked/def.guard', `${value}.png`);

function countRed(canvas: any): number {
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 180 && data[i] > 200 && data[i + 1] < 130 && data[i + 2] < 130) count += 1;
  }
  return count;
}

describe('2026-11-29 新守卫烘焙 + 无城防', () => {
  it('守卫新图标、无城防新图标和 18 个烘焙值', () => {
    expect(ICONS['def.guard'].width).toBe(52);
    expect(ICONS['def.guard'].height).toBe(62);
    expect(ICONS['def.noCity'].asset).toBe('enemy/icons/def_no_city.png');
    expect(fs.existsSync(assetPath('def.guard'))).toBe(true);
    expect(fs.existsSync(assetPath('def.noCity'))).toBe(true);
    const values = bakedValues('def.guard');
    expect(values).toHaveLength(18);
    expect(values).not.toContain('0');
    for (const value of ['-9', '-1', '1', '9']) {
      expect(getBakedAsset('def.guard', value)).toBe(`enemy/baked/def.guard/${value}.png`);
      expect(fs.existsSync(bakedPath(value))).toBe(true);
    }
    expect(getBakedAsset('def.guard', '0')).toBeUndefined();
  });

  it('负数守卫红色，正数不是红色', async () => {
    const positive = await loadImage(bakedPath('2'));
    const negative = await loadImage(bakedPath('-2'));
    expect(positive.width).toBe(208);
    expect(positive.height).toBe(248);
    const pc = createCanvas(positive.width, positive.height);
    const nc = createCanvas(negative.width, negative.height);
    pc.getContext('2d').drawImage(positive, 0, 0);
    nc.getContext('2d').drawImage(negative, 0, 0);
    expect(countRed(pc)).toBe(0);
    expect(countRed(nc)).toBeGreaterThan(200);
  });

  it('守卫 0 不占位、不计数；负数正常占位', () => {
    expect(defenceSelectionCounts({ resistances: [], guard: 0, abilities: [] }).right).toBe(0);
    expect(buildDefenceLayout({ resistances: [], guard: 0, abilities: [] }).placements)
      .toHaveLength(0);

    const negative = buildDefenceLayout({ resistances: [], guard: -2, abilities: [] });
    const guard = negative.placements.find((p) => p.iconId === 'def.guard');
    expect(guard?.value).toBe('-2');
    expect(defenceSelectionCounts({ resistances: [], guard: -2, abilities: [] }).right).toBe(1);
  });

  it('守卫 0 的 VM 不含 def.guard；负数 VM 带烘焙值', () => {
    const zero = { ...GHOST, defence: { ...GHOST.defence, guard: 0 } };
    expect(buildEnemyViewModel(zero).vm.placements.some((p) => p.iconId === 'def.guard')).toBe(false);
    const negative = { ...GHOST, defence: { ...GHOST.defence, guard: -2 } };
    const placed = buildEnemyViewModel(negative).vm.placements.find((p) => p.iconId === 'def.guard');
    expect(placed?.value).toBe('-2');
  });

  it('无城防使用新版单图，不再放城墙+叉', () => {
    const layout = buildDefenceLayout({ resistances: [], fakeCityDefence: true, abilities: [] });
    expect(layout.placements.map((p) => p.key)).toEqual(['fakeCity.noCity']);
    expect(layout.placements[0].iconId).toBe('def.noCity');
    expect(defenceSelectionCounts({ resistances: [], fakeCityDefence: true, abilities: [] }).left).toBe(1);

    const record = { ...GHOST, defence: { resistances: [], fakeCityDefence: true, abilities: [] } };
    const { vm, warnings } = buildEnemyViewModel(record);
    expect(warnings.filter((w) => !w.includes('未标定'))).toEqual([]);
    expect(vm.placements.some((p) => p.key === 'fakeCity.noCity' && p.iconId === 'def.noCity')).toBe(true);
    expect(vm.placements.some((p) => p.iconId === 'def.cross')).toBe(false);
  });

  it('schema 接受 -9…9，越界拒绝', () => {
    for (const guard of [-9, -1, 0, 1, 9]) {
      expect(validateEnemyRecord({ ...GHOST, defence: { ...GHOST.defence, guard } }).ok, String(guard)).toBe(true);
    }
    expect(validateEnemyRecord({ ...GHOST, defence: { ...GHOST.defence, guard: -10 } }).ok).toBe(false);
    expect(validateEnemyRecord({ ...GHOST, defence: { ...GHOST.defence, guard: 10 } }).ok).toBe(false);
  });
});
