/** 2026-12-16：部队“奥德赛部队”选项、背面占位与表格往返。 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { UNIT_SAMPLES } from '../src/core/cards/samples';
import { renderOdysseyUnitBack } from '../src/core/cards/renderer';
import { validateUnitRecord } from '../src/core/cards/schema';
import {
  ODYSSEY_UNIT_BACK_ASSETS,
  PORTRAIT_SIZE,
  odysseyUnitBackAsset,
} from '../src/core/cards/template';
import type { UnitRecord } from '../src/core/cards/types';
import { cardBackAssetFor, UNIT_BACK_ASSETS } from '../src/core/export-pair';
import {
  applyCardTable,
  cardTableHeaders,
  exportCardTableCsv,
  parseCardTableText,
} from '../src/core/import/card-table';
import { previewAssetPaths } from '../src/ui/card-workspace/config';

const root = path.resolve('public/assets');
const create = (w: number, h: number) => createCanvas(w, h);

async function unitBackAssets() {
  const map = new Map<string, unknown>();
  for (const asset of Object.values(ODYSSEY_UNIT_BACK_ASSETS)) {
    map.set(asset, await loadImage(path.join(root, asset)));
  }
  return { get: (p: string) => map.get(p) };
}

describe('奥德赛部队（2026-12-16）', () => {
  it('选项写入 schema；背面占位先用普通/精英通用部队卡背景', () => {
    const record: UnitRecord = { ...UNIT_SAMPLES[0], odysseyUnit: true };
    expect(validateUnitRecord(record).ok).toBe(true);
    expect(validateUnitRecord({ ...record, odysseyUnit: 'yes' }).ok).toBe(false);

    expect(ODYSSEY_UNIT_BACK_ASSETS).toEqual({
      basic: 'unit/psd/base-bg.png',
      advanced: 'unit/psd/advanced-bg.png',
    });
    expect(odysseyUnitBackAsset('basic')).toBe('unit/psd/base-bg.png');
    expect(odysseyUnitBackAsset('advanced')).toBe('unit/psd/advanced-bg.png');
    expect(cardBackAssetFor('unit', 'basic', true)).toBe('unit/psd/base-bg.png');
    expect(cardBackAssetFor('unit', 'advanced', true)).toBe('unit/psd/advanced-bg.png');
    expect(cardBackAssetFor('unit', 'basic')).toBe(UNIT_BACK_ASSETS.basic);
    expect(cardBackAssetFor('unit', 'advanced')).toBe(UNIT_BACK_ASSETS.advanced);
    expect(cardBackAssetFor('spell')).toBe('back/card-back.png');
  });

  it('两张占位背景是 822×1122 的现有素材；普通/精英分别对应', async () => {
    const hashes = new Set<string>();
    for (const asset of Object.values(ODYSSEY_UNIT_BACK_ASSETS)) {
      const file = path.join(root, asset);
      const buffer = fs.readFileSync(file);
      expect(buffer.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect(buffer.readUInt32BE(16)).toBe(PORTRAIT_SIZE.width);
      expect(buffer.readUInt32BE(20)).toBe(PORTRAIT_SIZE.height);
      hashes.add(crypto.createHash('sha256').update(buffer).digest('hex'));
    }
    expect(hashes.size).toBe(2);
  });

  it('背面渲染 822×1122，使用对应 tier 的背景；部队页预载占位背面', async () => {
    const assets = await unitBackAssets();
    for (const tier of ['basic', 'advanced'] as const) {
      const record: UnitRecord = { ...UNIT_SAMPLES[0], tier, odysseyUnit: true };
      const result = renderOdysseyUnitBack(record, create, assets);
      expect(result.warnings).toEqual([]);
      expect(result.canvas.width).toBe(PORTRAIT_SIZE.width);
      expect(result.canvas.height).toBe(PORTRAIT_SIZE.height);
    }
    const unitAssets = previewAssetPaths('unit');
    for (const asset of Object.values(ODYSSEY_UNIT_BACK_ASSETS)) {
      expect(unitAssets).toContain(asset);
    }
  });

  it('CSV 表格含“奥德赛部队”列，可导出并导回', () => {
    expect(cardTableHeaders('unit', 'zh')).toContain('奥德赛部队');
    expect(cardTableHeaders('unit', 'en')).toContain('Odyssey unit');
    const record: UnitRecord = { ...UNIT_SAMPLES[0], odysseyUnit: true };
    const csv = exportCardTableCsv('unit', [record], 'en');
    expect(csv).toContain('Odyssey unit');
    expect(csv).toContain('Yes');
    const parsed = parseCardTableText('unit', csv);
    const applied = applyCardTable('unit', parsed.rows, []);
    expect(applied.records[0].odysseyUnit).toBe(true);

    const zhCsv = exportCardTableCsv('unit', [record], 'zh');
    expect(zhCsv).toContain('奥德赛部队');
    expect(applyCardTable('unit', parseCardTableText('unit', zhCsv).rows, []).records[0].odysseyUnit).toBe(true);

    const off = applyCardTable(
      'unit',
      parseCardTableText('unit', 'Number,Title,Odyssey unit\r\nU-OFF,Off,No\r\n').rows,
      [],
    );
    expect(off.records[0].odysseyUnit).toBeUndefined();
  });
});
