/** 2026-12-14 部队抗性：五种选项、最多 3 项、作者 PSD 的 3 个绝对槽位（中→左→右）、护甲重定位。 */
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { renderUnitCard, unitCardOps } from '../src/core/cards/renderer';
import { buildUnitPsd } from '../src/core/cards/export-psd';
import { UNIT_SAMPLES } from '../src/core/cards/samples';
import { validateUnitRecord } from '../src/core/cards/schema';
import {
  UNIT_ARMOUR_BOX,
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
const slotCenters = UNIT_RESISTANCE_LAYOUT.slots.map((slot) => [
  slot.x + slot.width / 2,
  slot.y + slot.height / 2,
]);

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

/** 返回 alpha>8 的可见框（与 icon-shapes.json / PSD 参考层的口径一致）。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function visibleBox(canvas: any, threshold = 8) {
  const context = canvas.getContext('2d');
  const { width, height } = canvas;
  const data = context.getImageData(0, 0, width, height).data;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[(y * width + x) * 4 + 3] > threshold) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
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

  it('护甲按新位置 (611,406) 157×147；数字联合下缘随之变为 522', () => {
    expect(UNIT_ARMOUR_BOX).toEqual({ x: 611, y: 406, width: 157, height: 147 });
    expect(UNIT_ARMOUR_NUMBER_BOTTOM).toBe(522);
  });

  it('armour.png 已按作者移动后的「护甲/Armour」图层重新导出，可见框等于 UNIT_ARMOUR_BOX', async () => {
    const image = await loadImage(path.join('public/assets', 'unit/psd/armour.png'));
    expect([image.width, image.height]).toEqual([822, 1122]);
    const canvas = createCanvas(image.width, image.height);
    canvas.getContext('2d').drawImage(image, 0, 0);
    expect(visibleBox(canvas)).toEqual(UNIT_ARMOUR_BOX);
  });

  it('三个槽位来自 PSD「护甲」组的 Resistence - Blue 参考层，固定为中→左→右', () => {
    // 可见框（alpha>8）：中 (669,537) / 左 (628,512) / 右 (697,503)，均 77×70。
    expect(UNIT_RESISTANCE_LAYOUT.slots).toEqual([
      { x: 669, y: 537, width: 77, height: 70 },
      { x: 628, y: 512, width: 77, height: 70 },
      { x: 697, y: 503, width: 77, height: 70 },
    ]);
    const one = unitResistanceRects(['physical']);
    expect(one).toHaveLength(1);
    expect([one[0].visible.centerX, one[0].visible.centerY]).toEqual(slotCenters[0]);

    const two = unitResistanceRects(['ice', 'fire']);
    expect(two).toHaveLength(2);
    expect(two.map((rect) => [rect.visible.centerX, rect.visible.centerY])).toEqual(slotCenters.slice(0, 2));

    const three = unitResistanceRects(['physical', 'ice', 'fire']);
    expect(three).toHaveLength(3);
    expect(three.map((rect) => [rect.visible.centerX, rect.visible.centerY])).toEqual(slotCenters);

    // 绝对定位：每枚抗性只按“第几个”取槽位；槽位与数量无关。
    for (const rects of [one, two, three]) {
      rects.forEach((rect, index) => {
        const slot = UNIT_RESISTANCE_LAYOUT.slots[index];
        expect(rect.visible.centerX).toBeCloseTo(slotCenters[index][0], 6);
        expect(rect.visible.centerY).toBeCloseTo(slotCenters[index][1], 6);
        expect(rect.visible.width).toBeLessThanOrEqual(slot.width + 1e-8);
        expect(rect.visible.height).toBeLessThanOrEqual(slot.height + 1e-8);
      });
    }
    // 耐药性按作者选定 E（75%）单独缩小；槽位与中心不变。
    expect(UNIT_RESISTANCE_LAYOUT.iconScale).toEqual({ resistant: 0.75 });
    const potion = unitResistanceRects(['resistant'])[0];
    expect([potion.visible.centerX, potion.visible.centerY]).toEqual(slotCenters[0]);
    expect(potion.visible.width).toBeCloseTo(77 * 0.75, 6);
    expect(potion.visible.height).toBeCloseTo((273 * 77 / 304) * 0.75, 6);
  });

  it('蓝抗（PSD 参考素材 resist.ice）的绘制框与参考图层 1:1 对齐', () => {
    const middle = unitResistanceRects(['ice'])[0];
    // PSD 图层框：中 (666,533) 82×75；左 (625,508) / 右 (694,499) 同尺寸。
    expect(Math.abs(middle.x - 666)).toBeLessThanOrEqual(1);
    expect(Math.abs(middle.y - 533)).toBeLessThanOrEqual(1);
    expect(Math.abs(middle.width - 82)).toBeLessThanOrEqual(1);
    expect(Math.abs(middle.height - 75)).toBeLessThanOrEqual(1);
    const all = unitResistanceRects(['ice', 'ice', 'ice']);
    const layers = [[666, 533], [625, 508], [694, 499]] as const;
    for (const [index, rect] of all.entries()) {
      expect(Math.abs(rect.x - layers[index][0])).toBeLessThanOrEqual(1);
      expect(Math.abs(rect.y - layers[index][1])).toBeLessThanOrEqual(1);
    }
  });

  it('全部 25 种合法组合：只使用前 N 个固定槽位，与其他抗性无关', () => {
    let checked = 0;
    for (const count of [1, 2, 3]) {
      for (const ids of combinations(UNIT_RESISTANCES, count)) {
        const rects = unitResistanceRects(ids);
        expect(rects).toHaveLength(count);
        for (const [index, rect] of rects.entries()) {
          expect(rect.visible.centerX).toBeCloseTo(slotCenters[index][0], 6);
          expect(rect.visible.centerY).toBeCloseTo(slotCenters[index][1], 6);
          expect(rect.visible.y).toBeGreaterThanOrEqual(UNIT_RESISTANCE_LAYOUT.slots[index].y - 1e-8);
        }
        // 同一枚抗性在 1/2/3 枚组合里取同一槽位时，绘制框完全一致。
        if (ids[0] === 'physical') {
          const single = unitResistanceRects(['physical'])[0];
          expect(rects[0].x).toBe(single.x);
          expect(rects[0].y).toBe(single.y);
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
    // 越早出现的抗性越在上层：draw-ops 从底到顶，所以顺序应为 城防 → 耐药性 → 物理抗性。
    expect(keys.indexOf('resistance.physical')).toBeGreaterThan(keys.indexOf('resistance.resistant'));
    expect(keys.indexOf('resistance.resistant')).toBeGreaterThan(keys.indexOf('resistance.city'));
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

  it('真实像素：护甲 29 在新位置渲染，三枚抗性只改动三个固定槽位的像素', async () => {
    const store = await loadCardStore(unitPsdLayerAssets());
    const base = { ...UNIT_SAMPLES[0], defence: undefined, armour: 29, resistances: undefined };
    const resistances: UnitResistance[] = ['physical', 'ice', 'fire'];
    const withIcons = { ...base, resistances };
    const before = renderUnitCard(base, create, store).canvas;
    const after = renderUnitCard(withIcons, create, store).canvas;
    // 数字上半部（新旧 armour 都在此，且明显高于任何抗性槽位）不得变化。
    expect(changedPixels(before, after, { x: 630, y: 430, width: 120, height: 65 })).toBe(0);
    const rects = unitResistanceRects(resistances);
    const union = {
      x: Math.floor(Math.min(...rects.map((rect) => rect.x))),
      y: Math.floor(Math.min(...rects.map((rect) => rect.y))),
      right: Math.ceil(Math.max(...rects.map((rect) => rect.x + rect.width))),
      bottom: Math.ceil(Math.max(...rects.map((rect) => rect.y + rect.height))),
    };
    const total = changedPixels(before, after, { x: 0, y: 0, width: 822, height: 1122 });
    const inside = changedPixels(before, after, {
      x: union.x,
      y: union.y,
      width: union.right - union.x,
      height: union.bottom - union.y,
    });
    expect(total).toBeGreaterThan(1000);
    expect(inside).toBe(total);
    for (const rect of rects) {
      expect(changedPixels(before, after, {
        x: Math.floor(rect.x),
        y: Math.floor(rect.y),
        width: Math.ceil(rect.width),
        height: Math.ceil(rect.height),
      })).toBeGreaterThan(100);
    }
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
    // entries 是 Photoshop 面板从上到下的顺序 = 抗性出现顺序（越早越靠上）。
    expect(entries.map((entry) => entry.name)).toEqual([
      '抗性·物理抗性',
      '抗性·耐药性',
      '抗性·城防',
    ]);
    // PSD children 是图层记录顺序（从底到顶），与作者 PSD 的「护甲」组一致：右/左/中。
    const group = build.psd.children?.find((layer) => layer.name === '抗性');
    expect(group?.children?.map((layer) => layer.name)).toEqual([
      '抗性·城防',
      '抗性·耐药性',
      '抗性·物理抗性',
    ]);
  });
});
