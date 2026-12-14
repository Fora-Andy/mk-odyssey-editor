/**
 * 2026-12-09 部队「魔力」图标（2026-12-14 起为红/白/绿/蓝/金/黑）：
 * - 与 effects 平行记录 effectMagic；
 * - 每条效果最多一个魔力图标，x=142 固定（2026-12-14 起改用作者 `魔力招募 拷贝` 参考层）；
 * - y 取该效果文字块中心，正文在图标右侧另起一列；
 * - 后续功能暂缺图，仅保留禁用选项。
 */
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { buildUnitPsd, CARD_TEMPLATE_PAGE_ASSET } from '../src/core/cards/export-psd';
import { unitCardOps } from '../src/core/cards/renderer';
import { unitRecordSchema } from '../src/core/cards/schema';
import { UNIT_SAMPLES } from '../src/core/cards/samples';
import {
  UNIT_MAGIC_COLORS,
  UNIT_MAGIC_LABEL,
  UNIT_MAGIC_LAYOUT,
  UNIT_MAGIC_TEXT_LEFT,
  UNIT_MAGIC_TEXT_WIDTH,
  UNIT_PSD_ASSET,
  UNIT_PSD_LAYOUT,
  UNIT_EFFECT_DIVIDER,
  unitMagicAsset,
  unitMagicAssets,
  unitMagicBgAssets,
  unitPriceAssets,
} from '../src/core/cards/template';
import { layoutUnitEffects, unitEffectEntries } from '../src/core/cards/unit-effects';
import type { UnitMagicColor, UnitRecord } from '../src/core/cards/types';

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
    // 2026-12-13 起，选了魔力的效果还要铺对应颜色的底色（见 tests/unit-magic-bg-2026-12-13.test.ts）
    ...unitMagicBgAssets(),
    CARD_TEMPLATE_PAGE_ASSET,
  ]) {
    map.set(file, await loadImage(path.join('public/assets', file)));
  }
  return { get: (key: string) => map.get(key) };
}

const measureCtx = createCanvas(8, 8).getContext('2d');
const measure = (text: string, size: number) => {
  measureCtx.font = `400 ${size}px "SimHei"`;
  return measureCtx.measureText(text).width;
};

describe('部队魔力图标（2026-12-09）', () => {
  it('六种颜色素材/标签齐全，布局按 `魔力招募 拷贝`：x=142、93×92', async () => {
    expect(UNIT_MAGIC_COLORS).toEqual(['red', 'white', 'green', 'blue', 'gold', 'black']);
    expect(UNIT_MAGIC_LAYOUT.x).toBe(142);
    expect(UNIT_MAGIC_LAYOUT.y).toBe(906);
    expect(UNIT_MAGIC_LAYOUT.width).toBe(93);
    expect(UNIT_MAGIC_LAYOUT.height).toBe(92);
    for (const color of UNIT_MAGIC_COLORS) {
      expect(UNIT_MAGIC_LABEL[color].zh).toBeTruthy();
      expect(unitMagicAsset(color)).toBe(`unit/psd/magic/${color}.png`);
      const image = await loadImage(path.join('public/assets', unitMagicAsset(color)));
      expect([image.width, image.height]).toEqual([93, 92]);
    }
    expect(UNIT_MAGIC_LABEL.gold).toEqual({ zh: '金', en: 'Gold' });
    expect(UNIT_MAGIC_LABEL.black).toEqual({ zh: '黑', en: 'Black' });
    expect(UNIT_MAGIC_TEXT_LEFT).toBe(243);
    expect(UNIT_MAGIC_TEXT_WIDTH).toBe(510);
  });

  it('effectMagic 与 effects 平行，空效果过滤后仍对应正确颜色', () => {
    const entries = unitEffectEntries({
      effects: ['甲', '', '乙', '丙'],
      effectMagic: ['red', 'white', 'green', 'blue'],
    });
    expect(entries).toEqual([
      { text: '甲', magic: 'red' },
      { text: '乙', magic: 'green' },
      { text: '丙', magic: 'blue' },
    ]);
  });

  it('带魔力的效果文字列从 243 开始，宽 510；无魔力仍 205/548', () => {
    const layout = layoutUnitEffects(['甲', '乙'], {
      width: (index) => (index === 0 ? UNIT_MAGIC_TEXT_WIDTH : UNIT_PSD_LAYOUT.text.width),
      left: (index) => (index === 0 ? UNIT_MAGIC_TEXT_LEFT : UNIT_PSD_LAYOUT.text.x),
      top: 660,
      maxHeight: 380,
      startSize: 26,
      startLineHeight: 35,
      dividerHeight: UNIT_EFFECT_DIVIDER.height,
      measure,
    });
    expect(layout.effects[0].left).toBe(243);
    expect(layout.effects[0].width).toBe(510);
    expect(layout.effects[1].left).toBe(205);
    expect(layout.effects[1].width).toBe(548);
  });

  it('渲染器为每条带魔力的效果生成独立图层，x 固定、y 递增', async () => {
    const store = await loadStore();
    const record: UnitRecord = {
      ...(UNIT_SAMPLES[0] as UnitRecord),
      effects: ['效果一', '效果二', '效果三', '效果四'],
      effectMagic: ['red', 'white', 'green', 'blue'],
      bodyText: '',
    };
    const { ops, warnings } = unitCardOps(record, (w, h) => createCanvas(w, h), store);
    expect(warnings).toEqual([]);
    const magic = ops.filter((op) => op.key.startsWith('magic.'));
    expect(magic).toHaveLength(4);
    expect(magic.map((op) => op.box!.x)).toEqual([138, 138, 138, 138]);
    const ys = magic.map((op) => op.box!.y);
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
    expect(magic.map((op) => op.name)).toEqual([
      '魔力 红（效果 1）',
      '魔力 白（效果 2）',
      '魔力 绿（效果 3）',
      '魔力 蓝（效果 4）',
    ]);
  });

  it('分层 PSD 为每枚魔力生成独立图层', async () => {
    const store = await loadStore();
    const record: UnitRecord = {
      ...(UNIT_SAMPLES[0] as UnitRecord),
      effects: ['效果一', '效果二'],
      effectMagic: ['red', 'blue'],
      bodyText: '',
    };
    const build = buildUnitPsd(record, store, createCanvas);
    expect(build.warnings).toEqual([]);
    const names = build.entries.map((entry) => entry.name);
    expect(names).toContain('魔力 红（效果 1）');
    expect(names).toContain('魔力 蓝（效果 2）');
  });

  it('schema 接受四种颜色/null，拒绝未知颜色和超过 4 条', () => {
    const base = UNIT_SAMPLES[0] as UnitRecord;
    for (const color of UNIT_MAGIC_COLORS) {
      expect(unitRecordSchema.safeParse({ ...base, effectMagic: [color] }).success).toBe(true);
    }
    expect(unitRecordSchema.safeParse({ ...base, effectMagic: [null] }).success).toBe(true);
    expect(unitRecordSchema.safeParse({ ...base, effectMagic: ['purple'] }).success).toBe(false);
    const five = ['red', 'white', 'green', 'blue', 'red'] as UnitMagicColor[];
    expect(unitRecordSchema.safeParse({ ...base, effectMagic: five }).success).toBe(false);
  });
});
