/** 2026-12-14 部队抗性：五种选项、最多 3 项、自适应可见尺寸、护甲数字保护。 */
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { renderUnitCard, unitCardOps } from '../src/core/cards/renderer';
import { buildUnitPsd } from '../src/core/cards/export-psd';
import { UNIT_SAMPLES } from '../src/core/cards/samples';
import { validateUnitRecord } from '../src/core/cards/schema';
import {
  UNIT_ARMOUR_NUMBER_BOTTOM,
  UNIT_RESISTANCE_LAYOUT,
  UNIT_RESISTANCES,
  unitPsdLayerAssets,
  unitResistanceAssets,
  unitResistanceRects,
} from '../src/core/cards/template';
import type { UnitResistance } from '../src/core/cards/types';
import { loadCardStore } from './enemy-card-fixtures';

const create = (w: number, h: number) => createCanvas(w, h);

function combinations(ids: readonly UnitResistance[], count: number): UnitResistance[][] {
  if (count === 0) return [[]];
  return ids.flatMap((id, index) =>
    combinations(ids.slice(index + 1), count - 1).map((rest) => [id, ...rest]),
  );
}

function changedPixels(
  a: ReturnType<typeof createCanvas>,
  b: ReturnType<typeof createCanvas>,
  rect: { x: number; y: number; width: number; height: number },
): number {
  const left = a.getContext('2d').getImageData(rect.x, rect.y, rect.width, rect.height).data;
  const right = b.getContext('2d').getImageData(rect.x, rect.y, rect.width, rect.height).data;
  let changed = 0;
  for (let i = 0; i < left.length; i += 4) {
    if (left[i] !== right[i] || left[i + 1] !== right[i + 1] || left[i + 2] !== right[i + 2] || left[i + 3] !== right[i + 3]) {
      changed += 1;
    }
  }
  return changed;
}

describe('部队抗性（2026-12-14）', () => {
  it('原版三种 + 耐药性 + 城防，五个素材均有效并进入预加载清单', async () => {
    expect(UNIT_RESISTANCES).toEqual(['physical', 'ice', 'fire', 'resistant', 'city']);
    expect(new Set(unitResistanceAssets()).size).toBe(5);
    const preload = unitPsdLayerAssets();
    for (const asset of unitResistanceAssets()) {
      const image = await loadImage(path.join('public/assets', asset));
      expect(image.width).toBeGreaterThan(0);
      expect(image.height).toBeGreaterThan(0);
      expect(preload).toContain(asset);
    }
  });

  it('1 枚居中、2/3 枚自适应缩小横排，可见中心对称且互不重叠', () => {
    const armorCenter = 705.5;
    const one = unitResistanceRects(['physical']);
    expect(one[0].visible.centerX).toBe(armorCenter);
    expect(one[0].visible.width).toBeLessThanOrEqual(UNIT_RESISTANCE_LAYOUT.sizes[1].width);
    expect(one[0].visible.height).toBeLessThanOrEqual(UNIT_RESISTANCE_LAYOUT.sizes[1].height);

    const two = unitResistanceRects(['ice', 'fire']);
    expect(two.map((rect) => rect.visible.centerX)).toEqual([670.5, 740.5]);
    for (const rect of two) {
      expect(rect.visible.width).toBeLessThanOrEqual(UNIT_RESISTANCE_LAYOUT.sizes[2].width);
      expect(rect.visible.height).toBeLessThanOrEqual(UNIT_RESISTANCE_LAYOUT.sizes[2].height);
    }
    expect(two[1].visible.x - (two[0].visible.x + two[0].visible.width)).toBeGreaterThanOrEqual(8);

    const three = unitResistanceRects(['physical', 'ice', 'fire']);
    expect(three.map((rect) => rect.visible.centerX)).toEqual([645.5, 705.5, 765.5]);
    for (const rect of three) {
      expect(rect.visible.width).toBeLessThanOrEqual(UNIT_RESISTANCE_LAYOUT.sizes[3].width + 1e-8);
      expect(rect.visible.height).toBeLessThanOrEqual(UNIT_RESISTANCE_LAYOUT.sizes[3].height + 1e-8);
    }
    for (let index = 1; index < three.length; index += 1) {
      expect(three[index].visible.x - (three[index - 1].visible.x + three[index - 1].visible.width)).toBeGreaterThanOrEqual(6 - 1e-8);
    }
  });

  it('全部 25 种合法组合：都在数字下方、覆盖护甲下缘，不压数字', () => {
    let checked = 0;
    for (const count of [1, 2, 3]) {
      for (const ids of combinations(UNIT_RESISTANCES, count)) {
        for (const rect of unitResistanceRects(ids)) {
          expect(rect.visible.y).toBeGreaterThanOrEqual(UNIT_RESISTANCE_LAYOUT.minVisibleTop);
          expect(rect.visible.y).toBeGreaterThan(UNIT_ARMOUR_NUMBER_BOTTOM);
          expect(rect.visible.y).toBeLessThan(UNIT_RESISTANCE_LAYOUT.armourBottom);
          expect(rect.visible.y + rect.visible.height).toBeGreaterThan(UNIT_RESISTANCE_LAYOUT.armourBottom);
        }
        checked += 1;
      }
    }
    expect(checked).toBe(25);
  });

  it('schema：最多 3 项、不重复，接受耐药性和城防', () => {
    const base = UNIT_SAMPLES[0];
    expect(validateUnitRecord({ ...base, resistances: ['physical', 'ice', 'fire'] }).ok).toBe(true);
    expect(validateUnitRecord({ ...base, resistances: ['resistant', 'city'] }).ok).toBe(true);
    expect(validateUnitRecord({ ...base, resistances: ['physical', 'physical'] }).ok).toBe(false);
    expect(validateUnitRecord({ ...base, resistances: ['physical', 'ice', 'fire', 'city'] }).ok).toBe(false);
    expect(validateUnitRecord({ ...base, resistances: ['arcane'] }).ok).toBe(false);
  });

  it('作者卡渲染：每枚抗性独立成层，位于护甲之后、标题之前', async () => {
    const store = await loadCardStore(unitPsdLayerAssets());
    const base = UNIT_SAMPLES[0];
    const without = unitCardOps({ ...base, resistances: undefined }, create, store);
    expect(without.ops.some((op) => op.key.startsWith('resistance.'))).toBe(false);

    const rendered = unitCardOps({ ...base, resistances: ['physical', 'resistant', 'city'] }, create, store);
    const keys = rendered.ops.map((op) => op.key);
    expect(keys).toEqual(expect.arrayContaining(['resistance.physical', 'resistance.resistant', 'resistance.city']));
    for (const key of ['resistance.physical', 'resistance.resistant', 'resistance.city']) {
      expect(keys.indexOf(key)).toBeGreaterThan(keys.indexOf('armour'));
      expect(keys.indexOf(key)).toBeLessThan(keys.indexOf('title'));
    }
    expect(rendered.warnings).toEqual([]);
  });

  it('程序兜底复用相同图标与布局，不会被标题底覆盖', async () => {
    const store = await loadCardStore(unitResistanceAssets());
    const rendered = unitCardOps({ ...UNIT_SAMPLES[0], resistances: ['city'] }, create, store);
    const keys = rendered.ops.map((op) => op.key);
    expect(keys).toContain('resistance.city');
    expect(keys.indexOf('resistance.city')).toBeGreaterThan(keys.indexOf('defence'));
    expect(keys.indexOf('resistance.city')).toBeGreaterThan(keys.indexOf('title-parchment'));
    expect(keys.indexOf('resistance.city')).toBeLessThan(keys.indexOf('title'));
  });

  it('真实像素：护甲 29 的数字区完全不变，盾牌下缘确有抗性覆盖', async () => {
    const store = await loadCardStore(unitPsdLayerAssets());
    const base = { ...UNIT_SAMPLES[0], armour: 29, resistances: undefined };
    const withIcons = { ...base, resistances: ['physical', 'ice', 'fire'] as UnitResistance[] };
    const before = renderUnitCard(base, create, store).canvas;
    const after = renderUnitCard(withIcons, create, store).canvas;
    // 所有 1–29 数字的联合下缘为 549；比较到 550（开区间）即可覆盖全部数字。
    expect(changedPixels(before, after, { x: 650, y: 460, width: 110, height: 90 })).toBe(0);
    expect(changedPixels(before, after, { x: 615, y: 560, width: 180, height: 20 })).toBeGreaterThan(100);
  });

  it('最终 PSD 导出：三枚图标实际进入“抗性”组且各有独立图层', async () => {
    const store = await loadCardStore(unitPsdLayerAssets());
    const build = buildUnitPsd(
      { ...UNIT_SAMPLES[0], resistances: ['physical', 'resistant', 'city'] },
      store,
      create,
    );
    expect(build.warnings).toEqual([]);
    expect(build.groups).toContain('抗性');
    const entries = build.entries.filter((entry) => entry.group === '抗性');
    expect(entries).toHaveLength(3);
    expect(entries.map((entry) => entry.name)).toEqual(
      expect.arrayContaining(['抗性·物理抗性', '抗性·耐药性', '抗性·城防']),
    );
    expect(entries.every((entry) => entry.top > UNIT_ARMOUR_NUMBER_BOTTOM)).toBe(true);
    const group = build.psd.children?.find((layer) => layer.name === '抗性');
    expect(group?.children?.map((layer) => layer.name)).toEqual([
      '抗性·物理抗性',
      '抗性·耐药性',
      '抗性·城防',
    ]);
  });
});
