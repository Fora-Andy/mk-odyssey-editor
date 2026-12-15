/** 2026-12-15：普通 / 精英部队专属卡背选择与素材检查。 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CARD_BACK_ASSET,
  UNIT_BACK_ASSETS,
  cardBackAssetFor,
  unitBackAsset,
} from '../src/core/export-pair';
import { previewAssetPaths } from '../src/ui/card-workspace/config';

describe('部队专属卡背（2026-12-15）', () => {
  it('普通按 basic、精英按 advanced 选卡背，其他功能牌仍用通用卡背', () => {
    expect(unitBackAsset('basic')).toBe('back/unit-regular.png');
    expect(unitBackAsset('advanced')).toBe('back/unit-elite.png');
    expect(cardBackAssetFor('unit', 'basic')).toBe('back/unit-regular.png');
    expect(cardBackAssetFor('unit', 'advanced')).toBe('back/unit-elite.png');
    expect(cardBackAssetFor('spell')).toBe(CARD_BACK_ASSET);
    expect(cardBackAssetFor('artifact')).toBe(CARD_BACK_ASSET);
    expect(cardBackAssetFor('unit')).toBe(CARD_BACK_ASSET);
  });

  it('两张卡背素材存在、均为 822×1122 RGBA，且不是同一张图', () => {
    const hashes = new Set<string>();
    for (const asset of Object.values(UNIT_BACK_ASSETS)) {
      const file = path.resolve('public/assets', asset);
      const buffer = fs.readFileSync(file);
      expect(buffer.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect(buffer.readUInt32BE(16)).toBe(822);
      expect(buffer.readUInt32BE(20)).toBe(1122);
      expect(buffer[24]).toBe(8);
      expect(buffer[25]).toBe(6);
      hashes.add(crypto.createHash('sha256').update(buffer).digest('hex'));
    }
    expect(hashes.size).toBe(2);
  });

  it('部队页面预载两张专属卡背，其他页面不额外加载它们', () => {
    const unit = previewAssetPaths('unit');
    expect(unit).toContain(UNIT_BACK_ASSETS.basic);
    expect(unit).toContain(UNIT_BACK_ASSETS.advanced);
    expect(unit).toContain(CARD_BACK_ASSET);
    const spell = previewAssetPaths('spell');
    expect(spell).toContain(CARD_BACK_ASSET);
    expect(spell).not.toContain(UNIT_BACK_ASSETS.basic);
    expect(spell).not.toContain(UNIT_BACK_ASSETS.advanced);
  });
});
