import { describe, expect, it } from 'vitest';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import {
  SUMMON_HEX,
  SUMMON_MM,
  SUMMON_PAGE,
  SUMMON_PREVIEW,
  SUMMON_PREVIEW_ROTATION_DEG,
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
  it('版面 = 模板页 3665×2527（整页输出，不裁剪）', () => {
    expect(SUMMON_PAGE.width).toBe(3665);
    expect(SUMMON_PAGE.height).toBe(2527);
    expect(SUMMON_TILE_CENTER.x).toBe(SUMMON_PAGE.width / 2);
    expect(SUMMON_TILE_CENTER.y).toBe(SUMMON_PAGE.height / 2);
  });

  it('模板六边形：出血 57.71×50.44mm（682×596px），裁切 51.6×45.0mm', () => {
    expect(SUMMON_HEX.bleedWidth).toBe(682);
    expect(SUMMON_HEX.bleedHeight).toBe(596);
    expect(SUMMON_HEX.cutWidth).toBe(mmToPx(51.6));
    expect(SUMMON_HEX.cutHeight).toBe(mmToPx(45.0));
    expect(SUMMON_MM.margin).toBeCloseTo(3.05, 2);
  });

  it('板块放在页面正中（模板六边形就是居中的）', () => {
    expect(SUMMON_TILE_CENTER.x).toBeCloseTo(1832.5, 0);
    expect(SUMMON_TILE_CENTER.y).toBeCloseTo(1263.5, 0);
  });

  it('预览是板块局部（1120×1080，放大 1.2 倍），正向要转 +30°', () => {
    expect(SUMMON_PREVIEW_SCALE).toBe(1.2);
    expect(SUMMON_PREVIEW.width).toBe(1120);
    expect(SUMMON_PREVIEW.height).toBe(1080);
    expect(SUMMON_PREVIEW_ROTATION_DEG).toBe(30);
  });
});

describe('召唤板块：渲染', () => {
  it('模板页导出 3665×2527，缺素材给警告', () => {
    const result = renderSummonExport(record, { get: () => undefined }, create);
    expect(result.canvas.width).toBe(SUMMON_PAGE.width);
    expect(result.canvas.height).toBe(SUMMON_PAGE.height);
    expect(result.warnings.some((w) => w.includes('缺少板块素材'))).toBe(true);
  });

  it('有素材时整页导出，板块在页面正中', async () => {
    const assets = await artStore();
    const result = renderSummonExport(record, assets, create);
    expect(result.warnings).toEqual([]);
    expect(result.canvas.width).toBe(3665);
    const ctx = result.canvas.getContext('2d');
    const blank = ctx.getImageData(100, 100, 1, 1).data;
    expect([...blank].slice(0, 3)).toEqual([255, 255, 255]);
    const tilePixel = ctx.getImageData(Math.round(SUMMON_TILE_CENTER.x), Math.round(SUMMON_TILE_CENTER.y), 1, 1).data;
    expect([...tilePixel].slice(0, 3)).not.toEqual([255, 255, 255]);
    // 页面四角仍是空白（整页不裁剪）
    const corner = ctx.getImageData(3600, 2460, 1, 1).data;
    expect([...corner].slice(0, 3)).toEqual([255, 255, 255]);
  });

  it('预览 1120×1080，可画参考线', async () => {
    const assets = await artStore();
    const result = renderSummonPreview(record, assets, create, { drawGuides: true });
    expect(result.canvas.width).toBe(1120);
    expect(result.canvas.height).toBe(1080);
    expect(result.warnings).toEqual([]);
  });

  it('裁切对照图按模板裁切六边形（只用于对照，不改变版面导出）', async () => {
    const assets = await artStore();
    const result = renderSummonCut(record, assets, create);
    expect(result.canvas.width).toBe(SUMMON_HEX.cutWidth);
    expect(result.canvas.height).toBe(SUMMON_HEX.cutHeight);
    expect(result.warnings).toEqual([]);
  });
});
