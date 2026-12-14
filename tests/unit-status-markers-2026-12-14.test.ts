/**
 * 2026-12-14 部队特殊标记可多选：
 * - 第 1 枚沿用各自固定坐标（作者 PSD 位置）；
 * - 之后每多勾一个就往右排（上一枚右边缘 + 间距），**纵坐标仍是各自固定的 y**。
 */
import { describe, expect, it } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import { unitCardOps } from '../src/core/cards/renderer';
import { UNIT_SAMPLES } from '../src/core/cards/samples';
import {
  UNIT_STATUS_GAP,
  UNIT_STATUS_LABEL,
  UNIT_STATUS_MARKERS,
  UNIT_STATUS_LAYOUT,
  unitPsdLayerAssets,
  unitStatusLayer,
  unitStatusMarkerLayers,
} from '../src/core/cards/template';
import { validateUnitRecord } from '../src/core/cards/schema';
import { loadCardStore } from './enemy-card-fixtures';

describe('部队特殊标记多选（2026-12-14）', () => {
  it('第 1 枚用固定坐标；之后往右排，纵坐标不变', () => {
    const one = unitStatusMarkerLayers(['x2'], 'basic');
    expect(one).toHaveLength(1);
    expect(one[0].x).toBe(UNIT_STATUS_LAYOUT.x2.x);
    expect(one[0].y).toBe(UNIT_STATUS_LAYOUT.x2.y);

    const two = unitStatusMarkerLayers(['x2', 'plus-minus'], 'basic');
    expect(two[1].x).toBe(one[0].x + one[0].width + UNIT_STATUS_GAP);
    expect(two[1].y).toBe(UNIT_STATUS_LAYOUT['plus-minus'].y);

    const three = unitStatusMarkerLayers(['x2', 'plus-minus', 'cannot-recruit'], 'basic');
    expect(three[2].x).toBe(two[1].x + two[1].width + UNIT_STATUS_GAP);
    expect(three[2].y).toBe(unitStatusLayer('cannot-recruit', 'basic').y);
  });

  it('渲染：多枚各出一层，键名依次为 status-marker / status-marker.N', async () => {
    const store = await loadCardStore(unitPsdLayerAssets());
    const create = (w: number, h: number) => createCanvas(w, h);

    const single = unitCardOps({ ...UNIT_SAMPLES[0], statusMarker: undefined, statusMarkers: ['x2'] }, create, store);
    expect(single.ops.map((op) => op.key).filter((key) => key.startsWith('status-marker'))).toEqual([
      'status-marker',
    ]);

    const triple = unitCardOps(
      { ...UNIT_SAMPLES[0], statusMarker: undefined, statusMarkers: ['x2', 'plus-minus', 'cannot-recruit'] },
      create,
      store,
    );
    expect(triple.ops.map((op) => op.key).filter((key) => key.startsWith('status-marker'))).toEqual([
      'status-marker',
      'status-marker.1',
      'status-marker.2',
    ]);
    expect(triple.warnings).toEqual([]);
  });

  it('旧字段 statusMarker 仍然生效（归一成单元素数组）', async () => {
    const store = await loadCardStore(unitPsdLayerAssets());
    const create = (w: number, h: number) => createCanvas(w, h);
    const legacy = unitCardOps({ ...UNIT_SAMPLES[0], statusMarker: 'plus-minus', statusMarkers: undefined }, create, store);
    expect(legacy.ops.map((op) => op.key)).toContain('status-marker');
  });

  it('schema：最多 3 个、不重复、只认合法枚举', () => {
    const base = { ...UNIT_SAMPLES[0], statusMarker: undefined };
    expect(validateUnitRecord({ ...base, statusMarkers: ['x2', 'plus-minus'] }).ok).toBe(true);
    expect(validateUnitRecord({ ...base, statusMarkers: ['mana-recruit-blue', 'mana-recruit-all'] }).ok).toBe(true);
    expect(validateUnitRecord({ ...base, statusMarkers: ['mana-recruit-gold', 'mana-recruit-black'] }).ok).toBe(true);
    expect(validateUnitRecord({ ...base, statusMarkers: ['x2', 'x2'] }).ok).toBe(false);
    expect(validateUnitRecord({ ...base, statusMarkers: ['x2', 'plus-minus', 'cannot-recruit', 'x2'] }).ok).toBe(false);
    expect(validateUnitRecord({ ...base, statusMarkers: ['nope'] }).ok).toBe(false);
  });

  it('固化：每个标记都在 UNIT_STATUS_MARKERS 里、都有布局和素材（新增图标只加数据）', async () => {
    const { existsSync } = await import('node:fs');
    for (const marker of UNIT_STATUS_MARKERS) {
      for (const tier of ['basic', 'advanced'] as const) {
        const layer = unitStatusLayer(marker, tier);
        expect(layer.width).toBeGreaterThan(0);
        expect(layer.height).toBeGreaterThan(0);
        expect(existsSync(`public/assets/${layer.asset}`), `缺素材 ${layer.asset}`).toBe(true);
      }
      // 中文/英文标签齐全
      expect(UNIT_STATUS_LABEL[marker].zh.length).toBeGreaterThan(0);
      expect(UNIT_STATUS_LABEL[marker].en.length).toBeGreaterThan(0);
    }
  });

  it('固化：任意标记组合向右单调排列，间距恒为 UNIT_STATUS_GAP', () => {
    const tiers = ['basic', 'advanced'] as const;
    for (const tier of tiers) {
      for (const [first, second] of [
        ['x2', 'plus-minus'],
        ['x2', 'cannot-recruit'],
        ['plus-minus', 'cannot-recruit'],
      ] as const) {
        const layers = unitStatusMarkerLayers([first, second], tier);
        expect(layers[1].x).toBe(layers[0].x + layers[0].width + UNIT_STATUS_GAP);
      }
    }
  });
});
