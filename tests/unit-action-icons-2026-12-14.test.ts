/**
 * 2026-12-14 晚 部队效果「行动图标」：
 * - 来自作者 PSD「行动图标」组，x 固定（PSD 图层左边界），y 随效果区域中心自适应；
 * - 与 effects 平行记录 effectActions；效果文字列按最右图标动态起排。
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { applyCardTable, exportCardTableCsv, parseCardTableText } from '../src/core/import/card-table';
import { buildUnitPsd } from '../src/core/cards/export-psd';
import { unitCardOps } from '../src/core/cards/renderer';
import { unitRecordSchema } from '../src/core/cards/schema';
import { UNIT_SAMPLES } from '../src/core/cards/samples';
import {
  UNIT_ACTION_ICONS,
  UNIT_ACTION_LABEL,
  UNIT_ACTION_LAYOUT,
  UNIT_PSD_LAYOUT,
  unitActionAsset,
  unitActionAssets,
  unitEffectTextColumn,
  unitPsdLayerAssets,
} from '../src/core/cards/template';
import { unitEffectEntries } from '../src/core/cards/unit-effects';
import type { UnitRecord } from '../src/core/cards/types';
import { loadCardStore } from './enemy-card-fixtures';

async function visibleChannelSums(asset: string) {
  const image = await loadImage(path.join('public/assets', asset));
  const canvas = createCanvas(image.width, image.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, image.width, image.height).data;
  let r = 0;
  let g = 0;
  let b = 0;
  let samples = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] <= 8) continue;
    r += pixels[i];
    g += pixels[i + 1];
    b += pixels[i + 2];
    samples += 1;
  }
  return { r, g, b, samples };
}

describe('部队行动图标（2026-12-14 晚）', () => {
  it('28 个图标：素材/布局/中英文标签齐全，尺寸与布局一致', async () => {
    expect(UNIT_ACTION_ICONS).toHaveLength(28);
    expect(new Set(UNIT_ACTION_ICONS).size).toBe(28);
    expect(UNIT_ACTION_ICONS[0]).toBe('attack');
    for (const id of UNIT_ACTION_ICONS) {
      const layer = UNIT_ACTION_LAYOUT[id];
      expect(layer.asset).toBe(unitActionAsset(id));
      expect(unitActionAssets()).toContain(layer.asset);
      expect(unitPsdLayerAssets()).toContain(layer.asset);
      expect(fs.existsSync(path.join('public/assets', layer.asset))).toBe(true);
      const image = await loadImage(path.join('public/assets', layer.asset));
      expect([image.width, image.height]).toEqual([layer.width, layer.height]);
      expect(UNIT_ACTION_LABEL[id].zh.length).toBeGreaterThan(0);
      expect(UNIT_ACTION_LABEL[id].en.length).toBeGreaterThan(0);
    }
    expect(UNIT_ACTION_LAYOUT.attack).toEqual({
      asset: 'unit/psd/action/attack.png',
      x: 238,
      y: 663,
      width: 68,
      height: 59,
    });
    // 绿/红/蓝三张确实来自各自原图（按 PSD 缩放），不是 PSD 里共用的白色图。
    const green = await visibleChannelSums(UNIT_ACTION_LAYOUT['mana-gain-green'].asset);
    expect(green.samples).toBeGreaterThan(0);
    expect(green.g).toBeGreaterThan(green.b * 1.5);
    const red = await visibleChannelSums(UNIT_ACTION_LAYOUT['mana-gain-red'].asset);
    expect(red.r).toBeGreaterThan(red.g * 1.5);
    const blue = await visibleChannelSums(UNIT_ACTION_LAYOUT['mana-gain-blue'].asset);
    expect(blue.b).toBeGreaterThan(blue.r * 1.2);
    // 作者 PSD 里原样的特殊位置：冰火格挡在左边（与其它多数图标不同）
    expect(UNIT_ACTION_LAYOUT['ice-fire-block'].x).toBe(167);
    expect(UNIT_ACTION_LAYOUT.influence).toMatchObject({ x: 222, y: 643, width: 104, height: 91 });
  });

  it('效果文字列：无图标 205/548；仅魔力 243/510；行动图标按最右图标 +8 动态起排', () => {
    expect(unitEffectTextColumn({})).toEqual({
      left: UNIT_PSD_LAYOUT.text.x,
      width: UNIT_PSD_LAYOUT.text.width,
    });
    expect(unitEffectTextColumn({ magic: 'red' })).toEqual({ left: 243, width: 510 });
    const attack = UNIT_ACTION_LAYOUT.attack;
    expect(unitEffectTextColumn({ action: 'attack' })).toEqual({
      left: attack.x + attack.width + 8,
      width: 753 - (attack.x + attack.width + 8),
    });
    expect(unitEffectTextColumn({ magic: 'red', action: 'attack' })).toEqual({ left: 314, width: 439 });
    // 冰火格挡的固定 x 较靠左：与魔力同时出现时文字仍从魔力图标右侧 243 开始
    expect(unitEffectTextColumn({ magic: 'red', action: 'ice-fire-block' })).toEqual({ left: 243, width: 510 });
  });

  it('effectActions 与 effects 平行，空效果过滤后仍对应正确图标', () => {
    const entries = unitEffectEntries({
      effects: ['甲', '', '乙', '丙'],
      effectMagic: ['red', 'white', 'green', 'blue'],
      effectActions: ['attack', null, 'move', 'heal'],
    });
    expect(entries).toEqual([
      { text: '甲', magic: 'red', action: 'attack' },
      { text: '乙', magic: 'green', action: 'move' },
      { text: '丙', magic: 'blue', action: 'heal' },
    ]);
  });

  it('渲染器：每条效果的行动图标是独立图层，x 固定，y 随效果数量居中；PSD 独立成层', async () => {
    const store = await loadCardStore(unitPsdLayerAssets());
    const create = (w: number, h: number) => createCanvas(w, h);
    const record: UnitRecord = {
      ...(UNIT_SAMPLES[0] as UnitRecord),
      effects: ['攻击效果', '移动效果'],
      effectMagic: ['red', null],
      effectActions: ['attack', 'move'],
      bodyText: '',
    };
    const { ops, warnings } = unitCardOps(record, create, store);
    expect(warnings).toEqual([]);
    const actions = ops.filter((op) => op.key.startsWith('action.'));
    expect(actions.map((op) => op.key)).toEqual(['action.0', 'action.1']);
    expect(actions.map((op) => op.name)).toEqual(['行动 攻击（效果 1）', '行动 移动力（效果 2）']);
    const attack = UNIT_ACTION_LAYOUT.attack;
    const move = UNIT_ACTION_LAYOUT.move;
    expect(actions[0].box).toMatchObject({
      x: attack.x - 4,
      width: attack.width + 8,
      height: attack.height + 8,
    });
    expect(actions[1].box).toMatchObject({
      x: move.x - 4,
      width: move.width + 8,
      height: move.height + 8,
    });
    // 同一图标在 1 条与 2 条效果时 y 不同（按效果区域中心自适应，而不是用 PSD 里的样本 y）
    const single = unitCardOps(
      {
        ...record,
        effects: ['攻击效果'],
        effectMagic: ['red'],
        effectActions: ['attack'],
        bodyText: '',
      },
      create,
      store,
    ).ops.find((op) => op.key === 'action.0');
    expect(single?.box?.y).not.toBe(actions[0].box?.y);
    // 魔力图标仍在、且 x 固定
    expect(ops.find((op) => op.key === 'magic.0')?.box?.x).toBe(138);

    const build = buildUnitPsd(record, store, create);
    const names = build.entries.map((entry) => entry.name);
    expect(names).toContain('行动 攻击（效果 1）');
    expect(names).toContain('行动 移动力（效果 2）');
  });

  it('表格：行动1-4 中英文导出/导入，与 effects 平行', () => {
    const record: UnitRecord = {
      ...(UNIT_SAMPLES[0] as UnitRecord),
      effects: ['攻击效果', '移动效果'],
      effectMagic: ['red', null],
      effectActions: ['attack', 'move'],
      bodyText: '',
    };
    for (const lang of ['zh', 'en'] as const) {
      const csv = exportCardTableCsv('unit', [record], lang);
      expect(csv).toContain(lang === 'zh' ? '行动1' : 'Action 1');
      expect(csv).toContain(lang === 'zh' ? '攻击' : 'Attack');
      const parsed = parseCardTableText('unit', csv);
      const applied = applyCardTable('unit', parsed.rows, []);
      expect(applied.created).toBe(1);
      expect(applied.records[0].effectActions?.slice(0, 2)).toEqual(['attack', 'move']);
    }
  });

  it('schema：接受全部行动图标与 null，拒绝未知值与超过 4 条', () => {
    const base = UNIT_SAMPLES[0] as UnitRecord;
    for (const id of UNIT_ACTION_ICONS) {
      expect(unitRecordSchema.safeParse({ ...base, effectActions: [id] }).success).toBe(true);
    }
    expect(unitRecordSchema.safeParse({ ...base, effectActions: [null, 'attack'] }).success).toBe(true);
    expect(unitRecordSchema.safeParse({ ...base, effectActions: ['nope'] }).success).toBe(false);
    expect(
      unitRecordSchema.safeParse({ ...base, effectActions: ['attack', 'move', 'heal', 'block', 'move'] }).success,
    ).toBe(false);
  });
});
