/**
 * 2026-12-06 作者新部队 PSD（新基础部队.psd）图层接入：
 * - 图层按整张 822×1122 画布导出，编辑器必须 drawImage(img, 0, 0) 1:1 叠放；
 * - 有 PSD 图层时走 PSD 版式（背景 → 插画 → 牌框 → 护甲 → 文字）；
 * - 护甲值 1–29 使用敌人图标的现成渲染图（enemy/baked/armour/<值>.png），按作者 Armour 图层的可见框缩放；
 * - 部队插画铺满全卡，并按标题牌中线往下淡出（和行动卡同一套渐隐线）；
 * - 没有 PSD 素材时退回原来的程序绘制牌框。
 */
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { unitCardOps } from '../src/core/cards/renderer';
import { UNIT_PSD_ASSET, UNIT_ARMOUR_BOX, UNIT_EFFECT_DIVIDER, enemyArmourAsset, unitArmourDrawRect, unitPriceAssets, UNIT_PRICE_LAYOUT } from '../src/core/cards/template';
import type { UnitRecord } from '../src/core/cards/types';

const RECORD: UnitRecord = {
  schemaVersion: 1,
  id: 'unit-psd-test',
  number: 'U00',
  title: '测试部队',
  tier: 'basic',
  cost: 5,
  level: 1,
  armour: 2,
  bodyText: '移动力2。',
  notes: '2026-12-06 PSD 图层验收',
};

async function loadUnitPsdAssets(extra: string[] = []) {
  const map = new Map<string, unknown>();
  const files = [
    ...Object.values(UNIT_PSD_ASSET.background),
    ...Object.values(UNIT_PSD_ASSET.frame),
    ...Object.values(UNIT_PSD_ASSET.cost),
    UNIT_PSD_ASSET.armour,
    ...Object.values(UNIT_PSD_ASSET.level),
    ...unitPriceAssets(),
    UNIT_EFFECT_DIVIDER.asset,
    ...extra,
  ];
  for (const file of files) {
    map.set(file, await loadImage(path.join('public/assets', file)));
  }
  return { get: (p: string) => map.get(p) };
}

function opsFor(record: UnitRecord, assets?: { get: (p: string) => unknown }) {
  const { ops, warnings } = unitCardOps(record, (w, h) => createCanvas(w, h), assets as never);
  return { ops, warnings };
}

function renderOps(record: UnitRecord, assets: { get: (p: string) => unknown }, keys?: string[]) {
  const { ops } = opsFor(record, assets);
  const canvas = createCanvas(822, 1122);
  const ctx = canvas.getContext('2d');
  for (const op of ops) if (!keys || keys.includes(op.key)) op.draw(ctx as never);
  return canvas;
}

describe('新部队 PSD 图层（2026-12-06）', () => {
  it('有图层时走 PSD 版式：背景 → 牌框 → 护甲 → 文字', async () => {
    const assets = await loadUnitPsdAssets();
    const { ops, warnings } = opsFor(RECORD, assets);
    expect(ops.map((op) => op.key)).toEqual(['psd-bg', 'psd-frame', 'armour', 'cost', 'title', 'body', 'number']);
    expect(warnings).toEqual([]);
  });

  it('背景 / 牌框 / 标题牌 / 羊皮纸按整张画布 1:1 叠放', async () => {
    const assets = await loadUnitPsdAssets();
    const canvas = renderOps(RECORD, assets);
    const ctx = canvas.getContext('2d');
    const pixel = (x: number, y: number) => ctx.getImageData(x, y, 1, 1).data;
    expect(pixel(610, 600)[0]).toBeGreaterThan(230); // 白色标题牌
    expect(pixel(400, 800)[0]).toBeGreaterThan(200); // 羊皮纸
    expect(pixel(137, 135)[3]).toBeGreaterThan(0); // 费用徽章
    expect(pixel(710, 110)[3]).toBeGreaterThan(0); // 等级 I
  });

  it('费用数字用作者「影响力价格」组：1–9 单数字，10–99 十位+个位', async () => {
    const assets = await loadUnitPsdAssets();
    expect(Object.keys(UNIT_PRICE_LAYOUT.single)).toHaveLength(9);
    expect(Object.keys(UNIT_PRICE_LAYOUT.tens)).toHaveLength(9);
    expect(Object.keys(UNIT_PRICE_LAYOUT.units)).toHaveLength(10);
    const signatures = new Map<number, string>();
    for (const cost of [1, 5, 9, 10, 12, 40, 99]) {
      const canvas = renderOps({ ...RECORD, cost }, assets, ['psd-frame', 'cost']);
      const data = canvas.getContext('2d').getImageData(60, 70, 100, 110).data;
      let hash = 0;
      for (let i = 0; i < data.length; i += 1) hash = (hash * 31 + data[i]) >>> 0;
      signatures.set(cost, String(hash));
    }
    expect(new Set(signatures.values()).size).toBe(7);
    expect(signatures.get(1)).not.toBe(signatures.get(5));
    expect(signatures.get(10)).not.toBe(signatures.get(40));
  });

  it('费用 12 的十位 / 个位分别落在作者 PSD 的固定坐标', async () => {
    const assets = await loadUnitPsdAssets();
    const canvas = renderOps({ ...RECORD, cost: 12 }, assets, ['psd-frame', 'cost']);
    const ctx = canvas.getContext('2d');
    const hasInk = (rect: { x: number; y: number; width: number; height: number }) => {
      const data = ctx.getImageData(rect.x, rect.y, rect.width, rect.height).data;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 0) return true;
      return false;
    };
    const tens = UNIT_PRICE_LAYOUT.tens['1'];
    const units = UNIT_PRICE_LAYOUT.units['2'];
    // 十位/个位图层都有白色笔画；各自矩形内应出现非透明像素
    expect(tens.x).toBe(75);
    expect(units.x).toBe(106);
    expect(hasInk(tens)).toBe(true);
    expect(hasInk(units)).toBe(true);
  });

  it('1–4 条效果：每两条之间一张效果分割线，字号/纵坐标自适应', async () => {
    const assets = await loadUnitPsdAssets();
    const one = opsFor({ ...RECORD, bodyText: '移动力2。' }, assets);
    const four = opsFor(
      {
        ...RECORD,
        bodyText: [
          '移动力2。本回合中森林、丘陵和沼泽的移动费用降低1点，最低至0。相邻的友方部队获得格挡+1。',
          '格挡3。相邻的友方部队获得格挡+1，持续到本回合结束。重整：弃置一张创伤卡牌。',
          '攻击时若目标有护甲，改为造成火焰伤害。攻击后若目标仍在场，抽一张牌。',
          '重整：弃置一张创伤卡牌，然后摸一张牌。本回合中所有友方部队获得移动力+1。',
        ].join('\n\n'),
      },
      assets,
    );
    const dividers = (result: ReturnType<typeof opsFor>) =>
      result.ops.filter((op) => op.key.startsWith('effect-divider.'));
    expect(dividers(one)).toHaveLength(0);
    expect(dividers(four)).toHaveLength(3);
    expect(dividers(four).every((op) => op.box?.x === UNIT_EFFECT_DIVIDER.x - 4)).toBe(true);
    const ys = dividers(four).map((op) => op.box!.y);
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
    const oneBody = one.ops.find((op) => op.key === 'body')!;
    const fourBody = four.ops.find((op) => op.key === 'body')!;
    expect(fourBody.text!.fontSize).toBeLessThan(oneBody.text!.fontSize);
    expect(one.warnings).toEqual([]);
    expect(four.warnings).toEqual([]);
  });

  it('护甲用敌人图标的现成渲染图（1–29），按作者 Armour 图框缩放', async () => {
    const assets = await loadUnitPsdAssets(['enemy/baked/armour/2.png', 'enemy/baked/armour/12.png']);
    const two = renderOps({ ...RECORD, armour: 2 }, assets);
    const twelve = renderOps({ ...RECORD, armour: 12 }, assets);
    const rect = unitArmourDrawRect();
    const box = { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) };
    expect(rect.x).toBeLessThan(UNIT_ARMOUR_BOX.x);
    expect(rect.width).toBeGreaterThan(UNIT_ARMOUR_BOX.width);
    const dataA = two.getContext('2d').getImageData(box.x, box.y, box.width, box.height).data;
    const dataB = twelve.getContext('2d').getImageData(box.x, box.y, box.width, box.height).data;
    let diff = 0;
    for (let i = 0; i < dataA.length; i += 4) diff += Math.abs(dataA[i] - dataB[i]) + Math.abs(dataA[i + 1] - dataB[i + 1]) + Math.abs(dataA[i + 2] - dataB[i + 2]);
    expect(diff).toBeGreaterThan(50000);
    expect(enemyArmourAsset(29)).toBe('enemy/baked/armour/29.png');
  });

  it('插画铺满全卡并按标题牌中线淡出（无硬截断）', async () => {
    const art = createCanvas(1200, 800);
    const actx = art.getContext('2d');
    actx.fillStyle = '#d02020';
    actx.fillRect(0, 0, 1200, 800);
    const assets = await loadUnitPsdAssets();
    const store = { get: (p: string) => (p === 'unit-art-test' ? art : assets.get(p)) };
    const canvas = renderOps({ ...RECORD, art: { assetId: 'unit-art-test', scale: 1 } }, store, ['psd-bg', 'art']);
    const ctx = canvas.getContext('2d');
    const pixel = (x: number, y: number) => ctx.getImageData(x, y, 1, 1).data;
    // 渐隐线以上：纯插画
    expect(pixel(400, 300)[0]).toBeGreaterThan(180);
    expect(pixel(400, 300)[1]).toBeLessThan(80);
    // 渐隐线以下：插画已淡出，回到背景
    expect(pixel(400, 700)[0]).toBeLessThan(160);
  });

  it('缺 PSD 素材时退回程序绘制版式', () => {
    const { ops } = opsFor(RECORD);
    expect(ops.map((op) => op.key)).toContain('frame');
    expect(ops.map((op) => op.key)).not.toContain('psd-bg');
  });
});
