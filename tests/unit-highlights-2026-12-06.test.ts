/**
 * 2026-12-06 瘴气符文（文本高亮）：
 * - 高亮按「段内字符区间」存，渲染时按换行拆成每行一个矩形；
 * - 框样式取自作者 PSD 的矩形图层（绿色填充 + 深绿虚线描边 + 54% 不透明）；
 * - 部队卡 PSD 版式下，正文里的高亮会实际画出来，文字保持在上层。
 */
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { highlightRects, layoutLines } from '../src/core/cards/highlight';
import { unitCardOps } from '../src/core/cards/renderer';
import { UNIT_PSD_ASSET } from '../src/core/cards/template';
import { unitRecordSchema } from '../src/core/cards/schema';
import type { UnitRecord } from '../src/core/cards/types';

const BODY = '移动力5。获得一个距离你2格内的蜘蛛网标记，否则一个目标格移动力花费-3（最低至0）。如果绿色稀缺：移动力-1。';
const RECORD: UnitRecord = {
  schemaVersion: 1,
  id: 'unit-highlight-test',
  number: 'U01',
  title: '护林人',
  tier: 'basic',
  cost: 5,
  level: 1,
  defence: 2,
  bodyText: BODY,
  highlights: [{ field: 'bodyText', paragraph: 0, start: 4, end: 16 }],
  notes: '高亮验收',
};

async function loadUnitPsdAssets() {
  const map = new Map<string, unknown>();
  for (const file of [
    ...Object.values(UNIT_PSD_ASSET.background),
    ...Object.values(UNIT_PSD_ASSET.frame),
    ...Object.values(UNIT_PSD_ASSET.cost),
    UNIT_PSD_ASSET.armour,
    ...Object.values(UNIT_PSD_ASSET.level),
  ]) {
    map.set(file, await loadImage(path.join('public/assets', file)));
  }
  return { get: (p: string) => map.get(p) };
}

function render(record: UnitRecord, assets: { get: (p: string) => unknown }) {
  const { ops } = unitCardOps(record, (w, h) => createCanvas(w, h), assets as never);
  const canvas = createCanvas(822, 1122);
  const ctx = canvas.getContext('2d');
  for (const op of ops) op.draw(ctx as never);
  return canvas;
}

describe('文本高亮（瘴气符文）', () => {
  it('layoutLines 断行并给出段内字符下标', () => {
    const measure = (text: string) => text.length * 10;
    const lines = layoutLines('一二三四五六七八九十', 30, measure);
    expect(lines.map((line) => line.text)).toEqual(['一二三', '四五六', '七八九', '十']);
    expect(lines[0]).toMatchObject({ start: 0, end: 3 });
    expect(lines[1]).toMatchObject({ start: 3, end: 6 });
    expect(lines[3]).toMatchObject({ start: 9, end: 10 });
  });

  it('highlightRects 跨行时拆成每行一个框', () => {
    const measure = (text: string) => text.length * 10;
    const rects = highlightRects('一二三四五六七八九十', 1, 8, {
      left: 100,
      top: 200,
      maxWidth: 30,
      lineHeight: 20,
      fontSize: 16,
      measure,
    });
    expect(rects).toHaveLength(3);
    expect(rects[0].x).toBe(100 + 10 - 3);
    expect(rects[0].width).toBe(20 + 6);
    expect(rects[1].width).toBe(30 + 6);
    expect(rects[2].width).toBe(20 + 6);
    expect(rects[0].y).toBe(200 + (20 - Math.round(16 * 1.15)) / 2);
  });

  it('schema 接受 highlights', () => {
    const parsed = unitRecordSchema.safeParse(RECORD);
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.highlights).toEqual(RECORD.highlights);
  });

  it('部队卡渲染会画出绿色高亮框，文字仍在上面', async () => {
    const assets = await loadUnitPsdAssets();
    const withHighlight = render(RECORD, assets);
    const withoutHighlight = render({ ...RECORD, highlights: [] }, assets);

    const countGreen = (canvas: any) => {
      const data = canvas.getContext('2d').getImageData(0, 660, 822, 380).data;
      let green = 0;
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
        if (g - r > 6 && g - b > 6) green += 1;
      }
      return green;
    };
    expect(countGreen(withoutHighlight)).toBeLessThan(20);
    expect(countGreen(withHighlight)).toBeGreaterThan(300);
  });
});
