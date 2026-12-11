import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { ICONS } from '../src/core/icons';
import { bakedValues, getBakedAsset } from '../src/core/baked';
import { buildDefenceLayout, defenceSelectionCounts } from '../src/types/enemy/defence-layout';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { validateEnemyRecord } from '../src/core/schema';
import { GHOST } from '../src/data/enemies';

const root = path.resolve('public/assets');
const assetPath = (id: string) => path.join(root, ICONS[id].asset);
const legacyBakedDir = path.join(root, 'enemy/baked/def.guard');

describe('2026-11-29 新守卫图标（错误烘焙版已删除）+ 无城防', () => {
  it('守卫改用无数字盾牌 + 代码数字；错误烘焙版不再存在', () => {
    expect(ICONS['def.guard'].width).toBe(52);
    expect(ICONS['def.guard'].height).toBe(62);
    expect(ICONS['def.noCity'].asset).toBe('enemy/icons/def_no_city.png');
    expect(fs.existsSync(assetPath('def.guard'))).toBe(true);
    expect(fs.existsSync(assetPath('def.noCity'))).toBe(true);

    // 2026-12-10：黄边旧守卫烘焙图（黄边盾 + 灰渐变数字）是错误版本，已连同目录删除。
    expect(bakedValues('def.guard')).toEqual([]);
    expect(getBakedAsset('def.guard', '2')).toBeUndefined();
    expect(fs.existsSync(legacyBakedDir)).toBe(false);
  });

  it('负数守卫用点燃红代码数字，正数保持白色代码数字', () => {
    const base = {
      ...GHOST,
      defence: { resistances: [], abilities: [] },
      attackAbilities: [],
    };
    const positive = buildEnemyViewModel({
      ...base,
      defence: { ...base.defence, guard: 2 },
    }).vm.placements.find((placement) => placement.iconId === 'def.guard');
    expect(positive?.value).toBe('2');
    // 正数不覆盖样式，渲染器使用 ICONS['def.guard'].number（白色）。
    expect(positive?.numberStyle).toBeUndefined();

    const negative = buildEnemyViewModel({
      ...base,
      defence: { ...base.defence, guard: -2 },
    }).vm.placements.find((placement) => placement.iconId === 'def.guard');
    expect(negative?.value).toBe('-2');
    expect(negative?.numberStyle?.color).toBe('#FB493B');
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

  it('守卫 0 的 VM 不含 def.guard；负数 VM 保留值 -2', () => {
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
