import { describe, expect, it } from 'vitest';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import {
  SUMMON_CUT_RECT,
  SUMMON_EXPORT,
  SUMMON_MM,
  SUMMON_PREVIEW,
  SUMMON_PREVIEW_ROTATION_DEG,
  SUMMON_ROTATION_DEG,
  mmToPx,
} from '../src/core/summon/template';
import { hexagonPoints, renderSummonCut, renderSummonExport, renderSummonPreview } from '../src/core/summon/renderer';
import type { SummonTileRecord } from '../src/core/summon/types';

const create = (w: number, h: number) => createCanvas(w, h);

async function artStore() {
  const img = await loadImage('public/assets/summon/tiles/1.png');
  return { get: (id: string) => (id === 'summon/tiles/1.png' ? img : undefined) };
}

const record: SummonTileRecord = {
  schemaVersion: 1,
  id: 'summon-blue-1',
  number: '1',
  title: '蓝色独立板块 1',
  color: 'blue',
  art: { assetId: 'summon/tiles/1.png' },
};

describe('召唤板块：模板几何（来自模板.pdf / 模板.psd 实测）', () => {
  it('出血 57.23×50.21mm、裁切 51.14×44.79mm，单边出血约 3mm', () => {
    expect(SUMMON_MM.bleed.width).toBeCloseTo(57.23, 2);
    expect(SUMMON_MM.bleed.height).toBeCloseTo(50.21, 2);
    expect(SUMMON_MM.cut.width).toBeCloseTo(51.14, 2);
    expect(SUMMON_MM.cut.height).toBeCloseTo(44.79, 2);
    expect(SUMMON_MM.margin).toBeGreaterThan(2.9);
    expect(SUMMON_MM.margin).toBeLessThan(3.2);
  });

  it('300 DPI 下导出 676×593、裁切 604×529，裁切居中', () => {
    expect(mmToPx(SUMMON_MM.bleed.width)).toBe(676);
    expect(mmToPx(SUMMON_MM.bleed.height)).toBe(593);
    expect(SUMMON_EXPORT.width).toBe(676);
    expect(SUMMON_EXPORT.height).toBe(593);
    expect(SUMMON_EXPORT.cutWidth).toBe(604);
    expect(SUMMON_EXPORT.cutHeight).toBe(529);
    expect(SUMMON_CUT_RECT.x).toBeCloseTo((676 - 604) / 2, 5);
    expect(SUMMON_CUT_RECT.y).toBeCloseTo((593 - 529) / 2, 5);
  });

  it('导出保持模板方向（0°）；预览是尖顶正向（593×676，素材转 +30°）', () => {
    expect(SUMMON_ROTATION_DEG).toBe(0);
    expect(SUMMON_PREVIEW_ROTATION_DEG).toBe(30);
    expect(SUMMON_PREVIEW.width).toBe(SUMMON_EXPORT.height);
    expect(SUMMON_PREVIEW.height).toBe(SUMMON_EXPORT.width);
  });

  it('六边形顶点落在包围盒内', () => {
    const points = hexagonPoints(676, 593);
    expect(points).toHaveLength(6);
    for (const [x, y] of points) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(676);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(593);
    }
  });
});

describe('召唤板块：渲染', () => {
  it('出血导出 676×593，缺少素材时给警告', () => {
    const result = renderSummonExport(record, { get: () => undefined }, create);
    expect(result.canvas.width).toBe(676);
    expect(result.canvas.height).toBe(593);
    expect(result.warnings.some((w) => w.includes('缺少板块素材'))).toBe(true);
  });

  it('成品裁切 604×529', async () => {
    const assets = await artStore();
    const result = renderSummonCut(record, assets, create);
    expect(result.canvas.width).toBe(604);
    expect(result.canvas.height).toBe(529);
    expect(result.warnings).toEqual([]);
  });

  it('预览默认转成尖顶正向，可切到模板方向', async () => {
    const assets = await artStore();
    const normal = renderSummonPreview(record, assets, create, { drawGuides: true });
    expect(normal.rotation).toBe(30);
    expect(normal.canvas.width).toBe(593);
    expect(normal.canvas.height).toBe(676);
    const template = renderSummonPreview(record, assets, create, { showTemplate: true });
    expect(template.rotation).toBe(0);
  });

  it('导出与预览在素材一致时像素不同（说明预览确实转了 +30°）', async () => {
    const assets = await artStore();
    const exported = renderSummonExport(record, assets, create).canvas;
    const preview = renderSummonPreview(record, assets, create).canvas;
    const a = exported.getContext('2d').getImageData(300, 300, 1, 1).data;
    const b = preview.getContext('2d').getImageData(300, 300, 1, 1).data;
    expect([...a]).not.toEqual([...b]);
  });
});
