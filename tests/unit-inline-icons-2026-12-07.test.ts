/**
 * 行内图标（作者卡里夹在效果文字中的特殊图片，如「剧毒」「吸血」「笨重」）：
 * - 文字里用 `{iconId}` 标记，parseRichText 拆成文字/图标段；
 * - 图标参与断行（宽度按字号 × ratio，换行时整体不拆）；
 * - 瘴气符文（文本高亮）与图标共用同一份行布局；
 * - 渲染器会把图标真正画进正文（字体行高内居中）。
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import {
  INLINE_ICON_SCALE,
  INLINE_ICONS,
  inlineIconMinHeight,
  layoutRichText,
  parseRichText,
  richTextRects,
} from '../src/core/cards/inline-icons';
import { unitCardOps } from '../src/core/cards/renderer';
import { UNIT_PSD_ASSET, unitPriceAssets } from '../src/core/cards/template';
import type { UnitRecord } from '../src/core/cards/types';

const POISON = INLINE_ICONS.find((icon) => icon.id === 'poison')!;

describe('行内图标（2026-12-07）', () => {
  it('所有行内图标的 ratio 都等于素材原始宽高比（等比缩放）', () => {
    for (const icon of INLINE_ICONS) {
      const buffer = fs.readFileSync(path.join('public/assets', icon.asset));
      const width = buffer.readUInt32BE(16);
      const height = buffer.readUInt32BE(20);
      expect(icon.ratio, icon.id).toBeCloseTo(width / height, 3);
    }
  });

  it('当前方案 D：字号 ×2 为图标高度（最小为基准字号的 160%）', () => {
    expect(INLINE_ICON_SCALE).toBe(2);
    expect(inlineIconMinHeight(26)).toBe(42);
    const layout = layoutRichText('{fast}', {
      maxWidth: 500,
      fontSize: 20,
      measure: (text) => text.length * 10,
    });
    expect(layout.iconHeight).toBe(40);
  });

  it('字号缩小时图标仍不低于基准字号的 160%，宽度按实际比例', () => {
    const layout = layoutRichText('{heavy}', {
      maxWidth: 500,
      fontSize: 16,
      measure: (text) => text.length * 10,
      minIconHeight: inlineIconMinHeight(26),
    });
    expect(layout.hasIcons).toBe(true);
    expect(layout.iconHeight).toBe(42);
    const icon = layout.lines[0].items[0];
    const heavy = INLINE_ICONS.find((item) => item.id === 'heavy')!;
    expect(icon.width).toBeCloseTo(layout.iconHeight * heavy.ratio, 3);
  });

  it('parseRichText：已知 token 变图标，未知 token 原样保留', () => {
    const segments = parseRichText('血{poison}攻击{nope}');
    expect(segments.map((segment) => segment.kind)).toEqual(['text', 'icon', 'text']);
    expect(segments[1].icon?.id).toBe('poison');
    expect(segments[1].text).toBe('{poison}');
    expect(segments[1].end - segments[1].start).toBe('{poison}'.length);
    expect(segments[2].text).toBe('攻击{nope}');
  });

  it('layoutRichText：图标不拆分、放不下时整体换行', () => {
    const measure = (text: string) => text.length * 10;
    const layout = layoutRichText('abcd{poison}ef', { maxWidth: 60, fontSize: 20, measure });
    expect(layout.iconHeight).toBe(40);
    expect(layout.lines).toHaveLength(2);
    expect(layout.lines[0].items.map((item) => item.text).join('')).toBe('abcd');
    const iconItem = layout.lines[1].items[0];
    expect(iconItem.kind).toBe('icon');
    expect(iconItem.width).toBeCloseTo(40 * POISON.ratio, 3);
    expect(iconItem.end - iconItem.start).toBe('{poison}'.length);
    expect(layout.lines[1].items.map((item) => item.text).join('')).toBe('{poison}ef');
  });

  it('richTextRects：文字与图标连续成框，含图标的连续段按行框高度包住图标', () => {
    const measure = (text: string) => text.length * 10;
    const layout = layoutRichText('ab{poison}cd', { maxWidth: 200, fontSize: 20, measure });
    const rects = richTextRects(layout, 0, 2, { left: 100, top: 50, lineHeight: 30, fontSize: 20 });
    expect(rects).toHaveLength(1);
    expect(rects[0].x).toBe(100);
    expect(rects[0].width).toBe(20);
    expect(rects[0].height).toBe(Math.round(20 * 1.15));
    const iconRects = richTextRects(layout, 2, 10, { left: 100, top: 50, lineHeight: 30, fontSize: 20 });
    expect(iconRects).toHaveLength(1);
    expect(iconRects[0].x).toBeCloseTo(100 + 20, 3);
    expect(iconRects[0].width).toBeCloseTo(40 * POISON.ratio, 3);
    expect(iconRects[0].height).toBe(40);
    const combined = richTextRects(layout, 0, 10, { left: 100, top: 50, lineHeight: 30, fontSize: 20 });
    expect(combined).toHaveLength(1);
    expect(combined[0].x).toBe(100);
    expect(combined[0].width).toBeCloseTo(20 + 40 * POISON.ratio, 3);
    expect(combined[0].height).toBe(40);
  });

  it('渲染器把图标画进正文（与无图标版本有差异）', async () => {
    const store = new Map<string, unknown>();
    for (const file of [
      ...Object.values(UNIT_PSD_ASSET.background),
      ...Object.values(UNIT_PSD_ASSET.frame),
      ...Object.values(UNIT_PSD_ASSET.cost),
      UNIT_PSD_ASSET.armour,
      ...Object.values(UNIT_PSD_ASSET.level),
      ...unitPriceAssets(),
      'enemy/baked/armour/2.png',
      POISON.asset,
    ]) {
      store.set(file, await loadImage(path.join('public/assets', file)));
    }
    const render = (bodyText: string) => {
      const record: UnitRecord = {
        schemaVersion: 1,
        id: 'unit-icon-test',
        number: 'U01',
        title: '护林人',
        tier: 'basic',
        cost: 5,
        level: 1,
        armour: 2,
        bodyText,
      };
      const { ops } = unitCardOps(record, (w, h) => createCanvas(w, h), { get: (p: string) => store.get(p) } as never);
      const canvas = createCanvas(822, 1122);
      const ctx = canvas.getContext('2d');
      for (const op of ops) op.draw(ctx as never);
      return canvas;
    };
    const withIcon = render('格挡3。{poison}');
    const withoutIcon = render('格挡3。');
    const a = withIcon.getContext('2d').getImageData(205, 660, 548, 380).data;
    const b = withoutIcon.getContext('2d').getImageData(205, 660, 548, 380).data;
    let diff = 0;
    for (let i = 0; i < a.length; i += 4) diff += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    expect(diff).toBeGreaterThan(20000);
  });
});
