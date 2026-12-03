import { describe, expect, it } from 'vitest';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import {
  SUMMON_HEX,
  SUMMON_MM,
  SUMMON_PAGE,
  SUMMON_PREVIEW_ROTATION_DEG,
  SUMMON_TILE_CENTER,
  mmToPx,
} from '../src/core/summon/template';
import { DESIGN, HEX_SIZE, renderSummonCut, renderSummonExport, renderSummonPreview } from '../src/core/summon/renderer';
import type { SummonTileRecord } from '../src/core/summon/types';
import { LOCATION_OVERRIDES } from '../src/data/summon-locations';

const create = (w: number, h: number) => createCanvas(w, h);

async function artStore() {
  const img = await loadImage('public/assets/summon/terrain/plain.png');
  return { get: (id: string) => (id === 'summon/terrain/plain.png' ? img : undefined) };
}

const record: SummonTileRecord = {
  schemaVersion: 1,
  id: 'summon-plain-1',
  number: '1',
  title: '平原',
  color: 'green',
  terrain: 'plain',
  edges: [null, null, null, null, null, null],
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

  it('预览画布 = 六边形 + 4px 边距（内容裁在出血内），导出转 +30° 对齐模板', () => {
    expect(DESIGN.width).toBe(HEX_SIZE.width + 4 * 2);
    expect(DESIGN.height).toBe(HEX_SIZE.height + 4 * 2);
    expect(SUMMON_PREVIEW_ROTATION_DEG).toBe(30);
  });
});

describe('召唤板块：渲染', () => {
  it('模板页导出 3665×2527，缺素材给警告', () => {
    const result = renderSummonExport(record, { get: () => undefined }, create);
    expect(result.canvas.width).toBe(SUMMON_PAGE.width);
    expect(result.canvas.height).toBe(SUMMON_PAGE.height);
    expect(result.warnings.some((w) => w.includes('缺少地形素材'))).toBe(true);
  });

  it('有素材时整页导出，板块在页面正中', async () => {
    const assets = await artStore();
    const result = renderSummonExport(record, assets, create);
    expect(result.canvas.width).toBe(3665);
    const ctx = result.canvas.getContext('2d');
    const blank = ctx.getImageData(100, 100, 1, 1).data;
    expect([...blank].slice(0, 3)).toEqual([255, 255, 255]);
    const tilePixel = ctx.getImageData(Math.round(SUMMON_TILE_CENTER.x), Math.round(SUMMON_TILE_CENTER.y), 1, 1).data;
    expect([...tilePixel].slice(0, 3)).not.toEqual([255, 255, 255]);
    const corner = ctx.getImageData(3600, 2460, 1, 1).data;
    expect([...corner].slice(0, 3)).toEqual([255, 255, 255]);
  });

  it('预览是设计画布（六边形 + 留白），可画参考线', async () => {
    const assets = await artStore();
    const result = renderSummonPreview(record, assets, create, { drawGuides: true });
    expect(result.canvas.width).toBe(DESIGN.width);
    expect(result.canvas.height).toBe(DESIGN.height);
    expect(result.canvas.width).toBe(HEX_SIZE.width + 4 * 2);
    expect(result.warnings).toEqual([]);
  });

  it('裁切对照图按模板裁切六边形（只用于对照，不改变版面导出）', async () => {
    const assets = await artStore();
    const result = renderSummonCut(record, assets, create);
    expect(result.canvas.width).toBe(SUMMON_HEX.cutWidth);
    expect(result.canvas.height).toBe(SUMMON_HEX.cutHeight);
    expect(result.warnings).toEqual([]);
  });

  it('瘴气烟柱拐角锚定正上顶点，素材回正 30°', async () => {
    const override = LOCATION_OVERRIDES['瘴气喷涌点'];
    expect(override.anchorTarget).toBe('topVertex');
    expect(override.anchor).toEqual({ x: 120, y: 95 });
    expect(override.rotate).toBe(30);

    const terrain = await loadImage('public/assets/summon/terrain/plain.png');
    const location = await loadImage('public/assets/summon/locations/瘴气喷涌点.png');
    const assets = {
      get: (id: string) => {
        if (id === 'summon/terrain/plain.png') return terrain;
        if (id === 'summon/locations/瘴气喷涌点.png') return location;
        return undefined;
      },
    };
    const result = renderSummonPreview({ ...record, location: '瘴气喷涌点' }, assets, create);
    expect(result.warnings).toEqual([]);
  });
});
