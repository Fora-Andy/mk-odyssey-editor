/** 2026-12-14 魔力招募：作者智能对象的 7 个组合（红/白/绿/蓝/金/黑/全魔力）作为特殊标记。 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { buildUnitPsd } from '../src/core/cards/export-psd';
import { unitCardOps } from '../src/core/cards/renderer';
import { UNIT_SAMPLES } from '../src/core/cards/samples';
import { validateUnitRecord } from '../src/core/cards/schema';
import {
  UNIT_STATUS_LABEL,
  UNIT_STATUS_MARKERS,
  unitPsdLayerAssets,
  unitStatusLayer,
  unitStatusMarkerLayers,
} from '../src/core/cards/template';
import type { UnitRecord, UnitStatusMarker } from '../src/core/cards/types';
import { loadCardStore } from './enemy-card-fixtures';

const MANA_MARKERS = [
  'mana-recruit-red',
  'mana-recruit-white',
  'mana-recruit-green',
  'mana-recruit-blue',
  'mana-recruit-gold',
  'mana-recruit-black',
  'mana-recruit-all',
] as const satisfies readonly UnitStatusMarker[];

describe('魔力招募特殊标记（2026-12-14）', () => {
  it('7 个组合图：112×111、位置 (135,59)、七张互不相同并进入预加载清单', async () => {
    const hashes = new Set<string>();
    for (const marker of MANA_MARKERS) {
      expect(UNIT_STATUS_MARKERS).toContain(marker);
      const layer = unitStatusLayer(marker, 'basic');
      expect(layer).toEqual({
        asset: `unit/psd/status/${marker}.png`,
        x: 135,
        y: 59,
        width: 112,
        height: 111,
      });
      expect(unitStatusLayer(marker, 'advanced')).toEqual(layer);
      expect(unitPsdLayerAssets()).toContain(layer.asset);
      const file = path.join('public/assets', layer.asset);
      expect(fs.existsSync(file)).toBe(true);
      const image = await loadImage(file);
      expect([image.width, image.height]).toEqual([112, 111]);
      hashes.add(createHash('sha256').update(fs.readFileSync(file)).digest('hex'));
    }
    expect(hashes.size).toBe(7);
    expect(UNIT_STATUS_LABEL['mana-recruit-red']).toEqual({ zh: '魔力招募（红）', en: 'Mana Recruit (Red)' });
    expect(UNIT_STATUS_LABEL['mana-recruit-gold']).toEqual({ zh: '魔力招募（金）', en: 'Mana Recruit (Gold)' });
    expect(UNIT_STATUS_LABEL['mana-recruit-black']).toEqual({ zh: '魔力招募（黑）', en: 'Mana Recruit (Black)' });
    expect(UNIT_STATUS_LABEL['mana-recruit-all']).toEqual({ zh: '魔力招募（全魔力）', en: 'Mana Recruit (All Mana)' });
  });

  it('渲染与 PSD：独立图层，第一枚固定在 (135,59)，第二枚沿右排 (255,59)', async () => {
    const markers: UnitStatusMarker[] = ['mana-recruit-red', 'mana-recruit-blue'];
    const record: UnitRecord = {
      ...(UNIT_SAMPLES[0] as UnitRecord),
      statusMarker: undefined,
      statusMarkers: markers,
    };
    expect(validateUnitRecord(record).ok).toBe(true);
    const layers = unitStatusMarkerLayers(markers, 'basic');
    expect(layers[0]).toMatchObject({ x: 135, y: 59, width: 112, height: 111 });
    expect(layers[1]).toMatchObject({ x: 255, y: 59, width: 112, height: 111 });

    const store = await loadCardStore(unitPsdLayerAssets());
    const create = (w: number, h: number) => createCanvas(w, h);
    const { ops, warnings } = unitCardOps(record, create, store);
    expect(warnings).toEqual([]);
    const status = ops.filter((op) => op.key.startsWith('status-marker'));
    expect(status.map((op) => op.name)).toEqual(['魔力招募（红）', '魔力招募（蓝）']);
    expect(status[0].box).toEqual({ x: 131, y: 55, width: 120, height: 119 });
    expect(status[1].box).toEqual({ x: 251, y: 55, width: 120, height: 119 });

    const build = buildUnitPsd(record, store, create);
    expect(build.warnings).toEqual([]);
    expect(build.entries.map((entry) => entry.name)).toEqual(
      expect.arrayContaining(['魔力招募（红）', '魔力招募（蓝）']),
    );
  });
});
