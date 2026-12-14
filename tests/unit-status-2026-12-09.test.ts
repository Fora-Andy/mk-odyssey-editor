/**
 * 2026-12-09 部队特殊标记：
 * - 无法特殊招募（低级灰 / 高级金，按 tier 自动换图）
 * - x2 / +-（低/高级通用）
 * 位置来自作者 PSD，固定 x/y。
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { buildUnitPsd, CARD_TEMPLATE_PAGE_ASSET } from '../src/core/cards/export-psd';
import { unitCardOps } from '../src/core/cards/renderer';
import { unitRecordSchema } from '../src/core/cards/schema';
import { UNIT_SAMPLES } from '../src/core/cards/samples';
import {
  UNIT_EFFECT_DIVIDER,
  UNIT_PSD_ASSET,
  UNIT_STATUS_LABEL,
  UNIT_STATUS_LAYOUT,
  UNIT_STATUS_MARKERS,
  unitMagicAssets,
  unitPriceAssets,
  unitStatusAsset,
  unitStatusAssets,
  unitStatusLayer,
} from '../src/core/cards/template';
import type { UnitRecord, UnitStatusMarker } from '../src/core/cards/types';

async function loadStore() {
  const map = new Map<string, unknown>();
  for (const file of [
    ...Object.values(UNIT_PSD_ASSET.background),
    ...Object.values(UNIT_PSD_ASSET.frame),
    ...Object.values(UNIT_PSD_ASSET.cost),
    UNIT_PSD_ASSET.armour,
    ...Object.values(UNIT_PSD_ASSET.level),
    ...unitPriceAssets(),
    UNIT_EFFECT_DIVIDER.asset,
    ...unitMagicAssets(),
    ...unitStatusAssets(),
    CARD_TEMPLATE_PAGE_ASSET,
  ]) {
    map.set(file, await loadImage(path.join('public/assets', file)));
  }
  return { get: (key: string) => map.get(key) };
}

describe('部队特殊标记（2026-12-09）', () => {
  it('素材与位置：低级/高级感叹号 28×110，x2/+- 99×102，魔力招募七枚 112×111', () => {
    expect(UNIT_STATUS_MARKERS).toEqual([
      'cannot-recruit',
      'x2',
      'plus-minus',
      'mana-recruit-red',
      'mana-recruit-white',
      'mana-recruit-green',
      'mana-recruit-blue',
      'mana-recruit-gold',
      'mana-recruit-black',
      'mana-recruit-all',
    ]);
    expect(UNIT_STATUS_LAYOUT['cannot-recruit'].x).toBe(200);
    expect(UNIT_STATUS_LAYOUT['cannot-recruit'].y).toBe(64);
    expect(UNIT_STATUS_LAYOUT['cannot-recruit'].width).toBe(37);
    expect(UNIT_STATUS_LAYOUT['cannot-recruit'].height).toBe(120);
    expect(UNIT_STATUS_LAYOUT.x2.x).toBe(157);
    expect(UNIT_STATUS_LAYOUT.x2.y).toBe(92);
    expect(UNIT_STATUS_LAYOUT.x2.width).toBe(99);
    expect(UNIT_STATUS_LAYOUT['plus-minus'].y).toBe(118);
    expect(UNIT_STATUS_LABEL['cannot-recruit'].zh).toBe('无法特殊招募');
    expect(unitStatusAsset('cannot-recruit', 'basic')).toContain('low-exclaim');
    expect(unitStatusAsset('cannot-recruit', 'advanced')).toContain('high-exclaim');
    expect(unitStatusAsset('x2', 'basic')).toBe(unitStatusAsset('x2', 'advanced'));
    expect(unitStatusAsset('plus-minus', 'basic')).toBe(unitStatusAsset('plus-minus', 'advanced'));
    for (const marker of ['mana-recruit-red', 'mana-recruit-white', 'mana-recruit-green', 'mana-recruit-blue', 'mana-recruit-gold', 'mana-recruit-black', 'mana-recruit-all'] as const) {
      expect(UNIT_STATUS_LAYOUT[marker]).toEqual({
        asset: `unit/psd/status/${marker}.png`,
        x: 135,
        y: 59,
        width: 112,
        height: 111,
      });
      expect(unitStatusAsset(marker, 'basic')).toBe(unitStatusAsset(marker, 'advanced'));
    }
    expect(UNIT_STATUS_LABEL['mana-recruit-all']).toEqual({ zh: '魔力招募（全魔力）', en: 'Mana Recruit (All Mana)' });
  });

  it('渲染器按标记生成固定位置的图像层', async () => {
    const store = await loadStore();
    const base = UNIT_SAMPLES[0] as UnitRecord;
    const render = (marker: UnitStatusMarker) => {
      const { ops, warnings } = unitCardOps({ ...base, statusMarker: marker }, (w, h) => createCanvas(w, h), store);
      expect(warnings).toEqual([]);
      const op = ops.find((item) => item.key === 'status-marker')!;
      const layer = unitStatusLayer(marker, base.tier);
      expect(op.box).toEqual({
        x: layer.x - 4,
        y: layer.y - 4,
        width: layer.width + 8,
        height: layer.height + 8,
      });
      return { op, canvas: (() => {
        const canvas = createCanvas(822, 1122);
        for (const item of ops) item.draw(canvas.getContext('2d') as never);
        return canvas;
      })() };
    };
    expect(render('cannot-recruit').op.name).toBe('无法特殊招募');
    expect(render('x2').op.name).toBe('x2');
    expect(render('plus-minus').op.name).toBe('+-');
    const low = render('cannot-recruit');
    const highBase = { ...base, tier: 'advanced' as const };
    const highOps = unitCardOps(
      { ...highBase, statusMarker: 'cannot-recruit' },
      (w, h) => createCanvas(w, h),
      store,
    ).ops;
    const highCanvas = createCanvas(822, 1122);
    for (const item of highOps) item.draw(highCanvas.getContext('2d') as never);
    const sample = (canvas: any) => canvas.getContext('2d').getImageData(200, 64, 37, 120).data;
    const a = sample(low.canvas);
    const b = sample(highCanvas);
    let diff = 0;
    for (let i = 0; i < a.length; i += 4) diff += Math.abs(a[i] - b[i]);
    expect(diff).toBeGreaterThan(1000);
  });

  it('分层 PSD 中特殊标记是独立图层', async () => {
    const store = await loadStore();
    const record: UnitRecord = { ...(UNIT_SAMPLES[0] as UnitRecord), statusMarker: 'x2' };
    const build = buildUnitPsd(record, store, createCanvas);
    expect(build.warnings).toEqual([]);
    expect(build.entries.map((entry) => entry.name)).toContain('x2');
  });

  it('x2 / +- 只在部队素材目录，不进入敌人图标', () => {
    for (const file of ['x2.png', 'plus-minus.png']) {
      expect(fs.existsSync(path.join('public/assets/unit/psd/status', file))).toBe(true);
    }
    expect(fs.existsSync('public/assets/enemy/icons/x2.png')).toBe(false);
    expect(fs.existsSync('public/assets/enemy/icons/plus-minus.png')).toBe(false);
    expect(unitStatusAssets().every((asset) => asset.startsWith('unit/psd/status/'))).toBe(true);
  });

  it('schema 接受全部合法标记，拒绝未知值', () => {
    const base = UNIT_SAMPLES[0] as UnitRecord;
    for (const marker of UNIT_STATUS_MARKERS) {
      expect(unitRecordSchema.safeParse({ ...base, statusMarker: marker }).success).toBe(true);
    }
    expect(unitRecordSchema.safeParse({ ...base, statusMarker: 'other' }).success).toBe(false);
  });
});
