import { describe, expect, it } from 'vitest';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import {
  SUMMON_HEX,
  SUMMON_MM,
  SUMMON_PAGE,
  SUMMON_PREVIEW,
  SUMMON_PREVIEW_SCALE,
  SUMMON_TILE_CENTER,
  mmToPx,
} from '../src/core/summon/template';
import { renderSummonCut, renderSummonExport, renderSummonPreview } from '../src/core/summon/renderer';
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

describe('召唤板块：版面几何（来自模板与作者 PSD）', () => {
  it('版面 = 整张 PSD 画布 3226×2435（不裁剪）', () => {
    expect(SUMMON_PAGE.width).toBe(3226);
    expect(SUMMON_PAGE.height).toBe(2435);
  });

  it('模板六边形：出血 57.23×50.21mm / 裁切 51.14×44.79mm，单边出血约 3mm', () => {
    expect(SUMMON_MM.bleed.width).toBeCloseTo(57.23, 2);
    expect(SUMMON_MM.bleed.height).toBeCloseTo(50.21, 2);
    expect(SUMMON_MM.cut.width).toBeCloseTo(51.14, 2);
    expect(SUMMON_MM.cut.height).toBeCloseTo(44.79, 2);
    expect(mmToPx(SUMMON_MM.bleed.width)).toBe(676);
    expect(mmToPx(SUMMON_MM.cut.height)).toBe(529);
    expect(SUMMON_HEX.cutWidth).toBe(604);
    expect(SUMMON_HEX.cutHeight).toBe(529);
  });

  it('板块在版面里的位置来自 PSD（中心 1832.5,1264.5）', () => {
    expect(SUMMON_TILE_CENTER.x).toBeCloseTo(1832.5, 1);
    expect(SUMMON_TILE_CENTER.y).toBeCloseTo(1264.5, 1);
  });

  it('预览是版面的一半', () => {
    expect(SUMMON_PREVIEW_SCALE).toBe(0.5);
    expect(SUMMON_PREVIEW.width).toBe(1613);
    expect(SUMMON_PREVIEW.height).toBe(1218);
  });
});

describe('召唤板块：渲染', () => {
  it('整页导出 3226×2435，缺素材给警告', () => {
    const result = renderSummonExport(record, { get: () => undefined }, create);
    expect(result.canvas.width).toBe(SUMMON_PAGE.width);
    expect(result.canvas.height).toBe(SUMMON_PAGE.height);
    expect(result.warnings.some((w) => w.includes('缺少板块素材'))).toBe(true);
  });

  it('有素材时整页导出，板块画在原位置（与 PSD 一致）', async () => {
    const assets = await artStore();
    const result = renderSummonExport(record, assets, create);
    expect(result.warnings).toEqual([]);
    expect(result.canvas.width).toBe(3226);
    // 版面中心是空白（板块在右下方），板块中心处应有颜色
    const ctx = result.canvas.getContext('2d');
    const blank = ctx.getImageData(100, 100, 1, 1).data;
    expect([...blank].slice(0, 3)).toEqual([255, 255, 255]);
    const tilePixel = ctx.getImageData(Math.round(SUMMON_TILE_CENTER.x), Math.round(SUMMON_TILE_CENTER.y), 1, 1).data;
    expect([...tilePixel].slice(0, 3)).not.toEqual([255, 255, 255]);
  });

  it('预览是 1613×1218，可画参考线', async () => {
    const assets = await artStore();
    const result = renderSummonPreview(record, assets, create, { drawGuides: true });
    expect(result.canvas.width).toBe(1613);
    expect(result.canvas.height).toBe(1218);
    expect(result.warnings).toEqual([]);
  });

  it('裁切对照图 604×529（只用于对照，不改变版面导出）', async () => {
    const assets = await artStore();
    const result = renderSummonCut(record, assets, create);
    expect(result.canvas.width).toBe(SUMMON_HEX.cutWidth);
    expect(result.canvas.height).toBe(SUMMON_HEX.cutHeight);
    expect(result.warnings).toEqual([]);
  });
});
