/**
 * 2026-12-08 部队效果分割线：
 * - 效果 1–4 条，effects 数组为准，旧 bodyText 按空行兼容；
 * - 效果之间一张固定 x/宽、纵坐标自适应的分割线；
 * - 总高超框时字号/行高自动缩小。
 */
import { describe, expect, it } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import { inlineIconMinHeight, richTextLineBoxes } from '../src/core/cards/inline-icons';
import { unitRecordSchema } from '../src/core/cards/schema';
import { UNIT_SAMPLES } from '../src/core/cards/samples';
import {
  MAX_UNIT_EFFECTS,
  UNIT_EFFECT_DIVIDER,
} from '../src/core/cards/template';
import {
  layoutUnitEffects,
  splitUnitEffects,
  splitUnitEffectsForUi,
  unitEffectTexts,
} from '../src/core/cards/unit-effects';
import type { UnitRecord } from '../src/core/cards/types';

const measureCtx = createCanvas(8, 8).getContext('2d');
const measure = (text: string, size: number) => {
  measureCtx.font = `400 ${size}px "SimHei"`;
  return measureCtx.measureText(text).width;
};

describe('部队效果块 / 效果分割线', () => {
  it('effects 数组优先；旧 bodyText 按空行拆分；空效果忽略', () => {
    expect(MAX_UNIT_EFFECTS).toBe(4);
    expect(unitEffectTexts({ effects: ['甲', '', '乙'], bodyText: '旧' })).toEqual(['甲', '乙']);
    expect(unitEffectTexts({ bodyText: '甲\n\n乙' })).toEqual(['甲', '乙']);
    expect(unitEffectTexts({ bodyText: '' })).toEqual(['部队能力文字（占位）']);
    expect(splitUnitEffects('a\n\nb')).toEqual(['a', 'b']);
    expect(splitUnitEffectsForUi('a\n\n')).toEqual(['a', '']);
  });

  it('1 条无分割线；2–4 条分别在相邻效果之间生成分割线', () => {
    const make = (count: number) =>
      layoutUnitEffects(Array.from({ length: count }, (_, index) => `效果 ${index + 1}`), {
        width: 548,
        top: 660,
        maxHeight: 380,
        startSize: 26,
        startLineHeight: 35,
        dividerHeight: UNIT_EFFECT_DIVIDER.height,
        measure,
      });
    expect(make(1).dividers).toHaveLength(0);
    for (const count of [2, 3, 4]) {
      const layout = make(count);
      expect(layout.dividers).toHaveLength(count - 1);
      expect(layout.dividers.map((divider) => divider.y)).toEqual(
        [...layout.dividers.map((divider) => divider.y)].sort((a, b) => a - b),
      );
      expect(layout.effects).toHaveLength(count);
    }
  });

  it('正文区按效果条数等分，每条在各自区域垂直居中', () => {
    const make = (count: number) =>
      layoutUnitEffects(Array.from({ length: count }, (_, index) => `效果 ${index + 1}`), {
        width: 548,
        top: 660,
        maxHeight: 380,
        startSize: 26,
        startLineHeight: 35,
        dividerHeight: UNIT_EFFECT_DIVIDER.height,
        measure,
      });
    const one = make(1);
    expect(one.effects).toHaveLength(1);
    expect(one.effects[0].top + one.effects[0].height / 2).toBeCloseTo(850, 5);
    expect(one.dividers).toHaveLength(0);

    const two = make(2);
    expect(two.effects.map((effect) => effect.regionTop + effect.regionHeight / 2)).toEqual([755, 945]);
    expect(two.dividers[0].centerY).toBeCloseTo(850, 5);

    const three = make(3);
    const threeCenters = three.effects.map((effect) => effect.top + effect.height / 2);
    expect(threeCenters[0]).toBeCloseTo(723.333, 2);
    expect(threeCenters[1]).toBeCloseTo(850, 2);
    expect(threeCenters[2]).toBeCloseTo(976.667, 2);
    expect(three.dividers[0].centerY).toBeCloseTo(786.667, 2);
    expect(three.dividers[1].centerY).toBeCloseTo(913.333, 2);

    const four = make(4);
    expect(four.effects.map((effect) => effect.regionTop + effect.regionHeight / 2)).toEqual([
      707.5, 802.5, 897.5, 992.5,
    ]);
    expect(four.dividers.map((divider) => divider.centerY)).toEqual([755, 850, 945]);
    expect(four.dividers.map((divider) => divider.y)).toEqual([745.5, 840.5, 935.5]);
  });

  it('总高超出正文区时字号/行高自动缩小', () => {
    const short = layoutUnitEffects(['短效果'], {
      width: 548,
      top: 660,
      maxHeight: 380,
      startSize: 26,
      startLineHeight: 35,
      dividerHeight: UNIT_EFFECT_DIVIDER.height,
      measure,
    });
    const long = layoutUnitEffects(
      [
        '移动力2。本回合中森林、丘陵和沼泽的移动费用降低1点，最低至0。相邻的友方部队获得格挡+1。',
        '格挡3。相邻的友方部队获得格挡+1，持续到本回合结束。重整：弃置一张创伤卡牌。',
        '攻击时若目标有护甲，改为造成火焰伤害。攻击后若目标仍在场，抽一张牌。',
        '重整：弃置一张创伤卡牌，然后摸一张牌。本回合中所有友方部队获得移动力+1。',
      ],
      {
        width: 548,
        top: 660,
        maxHeight: 380,
        startSize: 26,
        startLineHeight: 35,
        dividerHeight: UNIT_EFFECT_DIVIDER.height,
        measure,
      },
    );
    expect(long.fontSize).toBeLessThan(short.fontSize);
    expect(long.totalHeight).toBeLessThanOrEqual(380);
  });

  it('行内图标：缩字后图标仍保留最小高度，图标所在行高不少于图标高度', () => {
    const layout = layoutUnitEffects(
      ['一二三四五六七八九十{heavy}一二三四五六七八九十'],
      {
        width: 160,
        top: 660,
        maxHeight: 40,
        startSize: 26,
        startLineHeight: 35,
        dividerHeight: UNIT_EFFECT_DIVIDER.height,
        measure: (text, size) => text.length * size,
      },
    );
    const effect = layout.effects[0];
    expect(effect.layout.hasIcons).toBe(true);
    expect(effect.layout.iconHeight).toBeGreaterThanOrEqual(inlineIconMinHeight(26));
    expect(effect.layout.iconHeight).toBeGreaterThan(layout.fontSize);
    const boxes = richTextLineBoxes(effect.layout, layout.lineHeight);
    expect(Math.max(...boxes.map((box) => box.height))).toBeGreaterThanOrEqual(effect.layout.iconHeight);
    expect(layout.lineHeight).toBeLessThan(effect.layout.iconHeight);
  });

  it('只有含图标的行加高，其他行保持默认行高（4 行不比全段等高浪费）', () => {
    const layout = layoutUnitEffects(['第一行\n第二行{heavy}\n第三行\n第四行', '格挡3。'], {
      width: 400,
      top: 0,
      maxHeight: 380,
      startSize: 26,
      startLineHeight: 35,
      dividerHeight: UNIT_EFFECT_DIVIDER.height,
      measure: (text, size) => text.length * size,
    });
    const effect = layout.effects[0];
    expect(layout.fontSize).toBe(26);
    expect(layout.lineHeight).toBe(35);
    const boxes = richTextLineBoxes(effect.layout, layout.lineHeight);
    expect(boxes.map((box) => box.height)).toEqual([35, 52, 35, 35]);
    expect(effect.height).toBe(157);
  });

  it('分割线素材固定 389×19、x=264', () => {
    expect(UNIT_EFFECT_DIVIDER.width).toBe(389);
    expect(UNIT_EFFECT_DIVIDER.height).toBe(19);
    expect(UNIT_EFFECT_DIVIDER.x).toBe(264);
  });

  it('schema 允许 1–4 条 effects，拒绝 0/5 条', () => {
    const base = UNIT_SAMPLES[0] as UnitRecord;
    expect(unitRecordSchema.safeParse({ ...base, effects: ['a'] }).success).toBe(true);
    expect(unitRecordSchema.safeParse({ ...base, effects: ['a', 'b', 'c', 'd'] }).success).toBe(true);
    expect(unitRecordSchema.safeParse({ ...base, effects: [] }).success).toBe(false);
    expect(unitRecordSchema.safeParse({ ...base, effects: ['a', 'b', 'c', 'd', 'e'] }).success).toBe(false);
  });
});
