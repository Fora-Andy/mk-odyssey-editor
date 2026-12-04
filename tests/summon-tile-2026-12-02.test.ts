import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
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
import {
  LOCATION_LAYOUT_CANVAS,
  LOCATION_LAYOUT_HEX_CENTER,
  LOCATION_PLACEMENTS,
  locationPlacementAsset,
} from '../src/core/summon/location-layout';
import {
  CITY_WALL_ASSETS,
  EDITABLE_WALL_EDGES,
  ELEMENT_WALL_ASSETS,
  LOCATION_IDS,
  TERRAIN_ASSET,
  cityWallPlacement,
  elementWallPlacement,
  locationAsset,
  normalizeWallId,
  traitPlacement,
  type WallId,
} from '../src/core/summon/elements';

const create = (w: number, h: number) => createCanvas(w, h);

async function artStore() {
  const img = await loadImage('public/assets/summon/terrain-psd/plain.png');
  return { get: (id: string) => (id === TERRAIN_ASSET.plain ? img : undefined) };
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

  it('瘴气按作者 PSD 图层 1:1 绘制，不再用旧的「正上顶点 + 30°」方案', () => {
    const placement = LOCATION_PLACEMENTS['瘴气喷涌点'];
    expect(placement).toBeDefined();
    expect(placement.rotate).toBe(0);
    expect(placement.scale).toBe(1);
    expect(placement.asset).toBe('summon/locations-psd/瘴气喷涌点.png');
  });

  it.each(['ambush', 'pursuit'] as const)('%s 特性与作者 PSD 图层的尺寸、坐标及 0° 方向一致', async (trait) => {
    const placement = traitPlacement(trait);
    const expectedLayout = trait === 'ambush'
      ? { x: 302.5, y: 577, width: 83, height: 84, sourceLayer: '能力/伏击' }
      : { x: 302.5, y: 565.5, width: 109, height: 127, sourceLayer: '能力/追击 icon' };
    expect(placement).toMatchObject({ ...expectedLayout, scale: 1, rotate: 0 });
    const image = await loadImage(`public/assets/${placement.asset}`);
    expect(image.width).toBe(placement.width);
    expect(image.height).toBe(placement.height);
    const transparent = createCanvas(1, 1);
    const assets = { get: (path: string) => path === TERRAIN_ASSET.plain ? transparent : path === placement.asset ? image : undefined };
    const result = renderSummonPreview({ ...record, traits: { [trait]: true } }, assets, create);
    expect(result.warnings).toEqual([]);

    const expected = create(DESIGN.width, DESIGN.height);
    const ectx = expected.getContext('2d');
    ectx.translate(placement.x, placement.y);
    ectx.imageSmoothingEnabled = true;
    ectx.imageSmoothingQuality = 'high';
    ectx.drawImage(image, -placement.width / 2, -placement.height / 2, placement.width, placement.height);

    const actualData = result.canvas.getContext('2d').getImageData(0, 0, DESIGN.width, DESIGN.height).data;
    const expectedData = ectx.getImageData(0, 0, DESIGN.width, DESIGN.height).data;
    expect(Buffer.from(actualData).equals(Buffer.from(expectedData))).toBe(true);
  });

  it('预览同时画出品红出血线与青色裁切线，关闭参考线时不留像素', () => {
    const transparent = createCanvas(1, 1);
    const assets = { get: (path: string) => path === TERRAIN_ASSET.plain ? transparent : undefined };
    const withoutGuides = renderSummonPreview(record, assets, create);
    const withGuides = renderSummonPreview(record, assets, create, { drawGuides: true });
    expect(withoutGuides.warnings).toEqual([]);
    expect(withGuides.warnings).toEqual([]);
    const off = withoutGuides.canvas.getContext('2d').getImageData(0, 0, DESIGN.width, DESIGN.height).data;
    expect(off.every((_: number, index: number) => index % 4 !== 3 || off[index] === 0)).toBe(true);

    const on = withGuides.canvas.getContext('2d').getImageData(0, 0, DESIGN.width, DESIGN.height).data;
    let bleedCount = 0;
    let cutCount = 0;
    let minX = DESIGN.width;
    let minY = DESIGN.height;
    let maxX = -1;
    let maxY = -1;
    for (let i = 0; i < on.length; i += 4) {
      const [r, g, b, a] = [on[i], on[i + 1], on[i + 2], on[i + 3]];
      if (a > 80 && r > 150 && g < 100 && b > 100) bleedCount++;
      if (a > 80 && r < 100 && g > 140 && b > 180) {
        cutCount++;
        const pixel = i / 4;
        const x = pixel % DESIGN.width;
        const y = Math.floor(pixel / DESIGN.width);
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
    expect(bleedCount).toBeGreaterThan(20);
    expect(cutCount).toBeGreaterThan(20);
    const radius = SUMMON_HEX.cutWidth / 2;
    const halfWidth = radius * Math.sqrt(3) / 2;
    expect(Math.abs(minY - (DESIGN.height / 2 - radius))).toBeLessThanOrEqual(2);
    expect(Math.abs(maxY - (DESIGN.height / 2 + radius))).toBeLessThanOrEqual(2);
    expect(Math.abs(minX - (DESIGN.width / 2 - halfWidth))).toBeLessThanOrEqual(2);
    expect(Math.abs(maxX - (DESIGN.width / 2 + halfWidth))).toBeLessThanOrEqual(2);
  });
});

describe('召唤板块：地点摆放取自作者 PSD 的设定文件', () => {
  it('设定文件覆盖全部地点，画布与设计画布一致', () => {
    expect(LOCATION_LAYOUT_CANVAS).toEqual({ width: 604, height: 690, dpi: 300 });
    expect(LOCATION_LAYOUT_HEX_CENTER).toEqual({ x: 302, y: 345 });
    expect(DESIGN.width).toBe(LOCATION_LAYOUT_CANVAS.width);
    expect(DESIGN.height).toBe(LOCATION_LAYOUT_CANVAS.height);
    expect(Object.keys(LOCATION_PLACEMENTS).sort()).toEqual([...LOCATION_IDS].sort());
  });

  it('全部 28 个地点都使用 PSD 原图，保持 1:1、0°且素材存在', () => {
    const entries = Object.entries(LOCATION_PLACEMENTS);
    expect(entries).toHaveLength(28);
    for (const [id, p] of entries) {
      expect(p.scale, id).toBe(1);
      expect(p.rotate, id).toBe(0);
      expect(p.asset, id).toBe(`summon/locations-psd/${id}.png`);
      expect(existsSync(`public/assets/${p.asset}`), `${id} -> ${p.asset}`).toBe(true);
    }
  });

  /** 渲染地点后测出可见像素框（设计画布坐标），与 PSD 图层的像素框对照 */
  async function renderedLocationBox(id: string) {
    const terrain = createCanvas(1, 1); // 全透明地形，只留下地点
    const location = await loadImage(`public/assets/${locationPlacementAsset(id, locationAsset(id))}`);
    const assets = {
      get: (path: string) => {
        if (path === TERRAIN_ASSET.plain) return terrain;
        if (path === locationPlacementAsset(id, locationAsset(id))) return location;
        return undefined;
      },
    };
    const result = renderSummonPreview({ ...record, location: id }, assets, create);
    expect(result.warnings).toEqual([]);
    const ctx = result.canvas.getContext('2d');
    const data = ctx.getImageData(0, 0, result.canvas.width, result.canvas.height).data;
    let x0 = result.canvas.width;
    let y0 = result.canvas.height;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < result.canvas.height; y++) {
      for (let x = 0; x < result.canvas.width; x++) {
        if (data[(y * result.canvas.width + x) * 4 + 3] > 16) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  it.each([
    // 期望值 = 作者 PSD「地点」组里该图层的可见像素框（见摆放提取报告）
    ['法术要塞', { x: 180, y: 140, w: 244, h: 391 }],
    ['智慧之书-残忍', { x: 188, y: 106, w: 225, h: 435 }],
    ['修道院', { x: 103, y: 102, w: 398, h: 419 }],
  ])('%s 的渲染像素框与 PSD 图层一致', async (id, expected) => {
    const box = await renderedLocationBox(id);
    expect(Math.abs(box.x - expected.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(box.y - expected.y)).toBeLessThanOrEqual(2);
    expect(Math.abs(box.w - expected.w)).toBeLessThanOrEqual(3);
    expect(Math.abs(box.h - expected.h)).toBeLessThanOrEqual(3);
  });
});

describe('召唤板块：城墙与冰火风墙使用作者 PSD 的四边独立图层', () => {
  const wallCases = (['ice', 'fire', 'wind'] as const).flatMap((id) =>
    EDITABLE_WALL_EDGES.map((edge) => [id, edge] as const),
  );
  const allWallCases = (['wall', 'ice', 'fire', 'wind'] as const).flatMap((id) =>
    EDITABLE_WALL_EDGES.map((edge) => [id, edge] as const),
  );

  it('三种元素各有四张方向素材，全部保持原始尺寸且不旋转', () => {
    expect(wallCases).toHaveLength(12);
    expect(ELEMENT_WALL_ASSETS).toHaveLength(12);
    expect(new Set(ELEMENT_WALL_ASSETS).size).toBe(12);
    for (const [id, edge] of wallCases) {
      const placement = elementWallPlacement(id, edge)!;
      expect(placement, `${id}/${edge}`).toBeDefined();
      expect(placement.scale).toBe(1);
      expect(placement.rotate).toBe(0);
      expect(existsSync(`public/assets/${placement.asset}`), placement.asset).toBe(true);
    }
  });

  it('城墙四个智能对象均按 PSD 原图 1:1、0°接入，并保留来源名称', () => {
    const sourceLayers = ['左右墙/城墙右', '下侧墙/城墙右', '下侧墙/城墙左', '左右墙/城墙左'];
    expect(CITY_WALL_ASSETS).toHaveLength(4);
    expect(new Set(CITY_WALL_ASSETS).size).toBe(4);
    for (const edge of EDITABLE_WALL_EDGES) {
      const placement = cityWallPlacement(edge)!;
      expect(placement, `wall/${edge}`).toBeDefined();
      expect(placement.scale).toBe(1);
      expect(placement.rotate).toBe(0);
      expect(placement.sourceLayer).toBe(sourceLayers[edge]);
      expect(placement.asset).toBe(`summon/walls/city/${['wall-right.png', 'wall-lower-right.png', 'wall-lower-left.png', 'wall-left.png'][edge]}`);
      expect(existsSync(`public/assets/${placement.asset}`), placement.asset).toBe(true);
    }
  });

  it('旧竖版 / 斜版名称归并为元素类型', () => {
    expect(normalizeWallId('fire_vert')).toBe('fire');
    expect(normalizeWallId('fire_diag')).toBe('fire');
    expect(normalizeWallId('wind_vert')).toBe('wind');
    expect(normalizeWallId('wind_diag')).toBe('wind');
    expect(normalizeWallId('ice')).toBe('ice');
    expect(normalizeWallId('invalid')).toBeUndefined();
  });

  it.each(allWallCases)('%s / 边 %i 的渲染与 PSD 图层 1:1 摆放一致', async (id: WallId, edge: number) => {
    const placement = (id === 'wall' ? cityWallPlacement(edge) : elementWallPlacement(id, edge))!;
    const image = await loadImage(`public/assets/${placement.asset}`);
    expect(image.width).toBe(placement.width);
    expect(image.height).toBe(placement.height);
    const transparent = createCanvas(1, 1);
    const assets = {
      get: (asset: string) => {
        if (asset === TERRAIN_ASSET.plain) return transparent;
        if (asset === placement.asset) return image;
        return undefined;
      },
    };
    const edges: SummonTileRecord['edges'] = [null, null, null, null, null, null];
    edges[edge] = { wall: id };
    const result = renderSummonPreview({ ...record, edges }, assets, create);
    expect(result.warnings).toEqual([]);

    const expected = create(DESIGN.width, DESIGN.height);
    const ectx = expected.getContext('2d');
    const cx = DESIGN.width / 2;
    const cy = DESIGN.height / 2;
    const radius = HEX_SIZE.height / 2;
    const halfWidth = radius * Math.sqrt(3) / 2;
    const points = [
      [cx, cy - radius], [cx + halfWidth, cy - radius / 2], [cx + halfWidth, cy + radius / 2],
      [cx, cy + radius], [cx - halfWidth, cy + radius / 2], [cx - halfWidth, cy - radius / 2],
    ];
    ectx.beginPath();
    points.forEach(([x, y], index) => index === 0 ? ectx.moveTo(x, y) : ectx.lineTo(x, y));
    ectx.closePath();
    ectx.clip();
    // 与渲染器使用同一 Canvas 光栅化路径；测试关注几何与素材，不混入不同画法的抗锯齿差。
    ectx.translate(placement.x, placement.y);
    ectx.imageSmoothingEnabled = true;
    ectx.imageSmoothingQuality = 'high';
    ectx.drawImage(image, -placement.width / 2, -placement.height / 2, placement.width, placement.height);

    const actualData = result.canvas.getContext('2d').getImageData(0, 0, DESIGN.width, DESIGN.height).data;
    const expectedData = ectx.getImageData(0, 0, DESIGN.width, DESIGN.height).data;
    let sum = 0;
    let count = 0;
    let maxAlphaDiff = 0;
    for (let i = 0; i < actualData.length; i += 4) {
      if (Math.max(actualData[i + 3], expectedData[i + 3]) < 8) continue;
      sum += Math.abs(actualData[i] - expectedData[i]) + Math.abs(actualData[i + 1] - expectedData[i + 1]) + Math.abs(actualData[i + 2] - expectedData[i + 2]);
      count += 3;
      maxAlphaDiff = Math.max(maxAlphaDiff, Math.abs(actualData[i + 3] - expectedData[i + 3]));
    }
    expect(sum / count).toBeLessThan(2);
    expect(maxAlphaDiff).toBeLessThanOrEqual(32);
  });

  it('上方两条边不再接受元素墙', async () => {
    const placement = elementWallPlacement('ice', 0)!;
    const image = await loadImage(`public/assets/${placement.asset}`);
    const transparent = createCanvas(1, 1);
    const assets = { get: (asset: string) => asset === TERRAIN_ASSET.plain ? transparent : asset === placement.asset ? image : undefined };
    const edges = [null, null, null, null, { wall: 'ice' }, null];
    const result = renderSummonPreview({ ...record, edges }, assets, create);
    expect(result.warnings).toContain('不支持的墙或边：ice / 4');
    const pixels = result.canvas.getContext('2d').getImageData(0, 0, DESIGN.width, DESIGN.height).data;
    expect(pixels.every((_: number, index: number) => index % 4 !== 3 || pixels[index] === 0)).toBe(true);
  });
});
