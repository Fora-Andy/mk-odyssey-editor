/**
 * 召唤板块地形（作者 2026-12-04 指定 `image_已置入地形.psd` 的「地形」组为准）：
 *  - 8 种地形全部按 PSD 图层的原始像素、尺寸与中心坐标 1:1 摆放；
 *  - 森林、湖是智能对象，同样按光栅化后的图层像素处理；
 *  - 地形必须铺满整个出血六边形，不能露白边。
 */
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { DESIGN, HEX_SIZE, renderSummonPreview } from '../src/core/summon/renderer';
import { TERRAIN_ASSET, TERRAIN_LABEL, terrainPlacement, type TerrainId } from '../src/core/summon/elements';
import { SUMMON_HEX } from '../src/core/summon/template';
import type { SummonTileRecord } from '../src/core/summon/types';
import terrainLayout from '../src/data/summon-terrain-layout.json';

const create = (w: number, h: number) => createCanvas(w, h);
const TERRAIN_IDS = Object.keys(TERRAIN_LABEL) as TerrainId[];
/** 裁切（冲压）六边形的边心距：地形必须完整铺满这个圈，出血边缘的透明抗锯齿不受影响 */
const CUT_APOTHEM = (SUMMON_HEX.cutWidth / 2) * (Math.sqrt(3) / 2);

const record: SummonTileRecord = {
  schemaVersion: 1,
  id: 'summon-terrain',
  number: '1',
  title: '地形',
  color: 'green',
  terrain: 'plain',
  edges: [null, null, null, null, null, null],
};

/** 点到裁切六边形边界的距离（负数 = 在线外）；六边形与渲染器 cutHexPoints 一致 */
function cutClearance(x: number, y: number): number {
  const cx = DESIGN.width / 2;
  const cy = DESIGN.height / 2;
  let projection = -Infinity;
  for (const angle of [0, 60, 120, 180, 240, 300]) {
    const rad = (angle * Math.PI) / 180;
    projection = Math.max(projection, (x - cx) * Math.cos(rad) + (y - cy) * Math.sin(rad));
  }
  return CUT_APOTHEM - projection;
}

describe('召唤板块：地形取自作者 PSD「地形」组', () => {
  it('设定文件覆盖 8 种地形，画布与设计画布一致', () => {
    expect(terrainLayout.canvas).toEqual({ width: 604, height: 690, dpi: 300 });
    expect(terrainLayout.source).toBe('image_已置入地形.psd');
    expect(terrainLayout.group).toContain('地形');
    expect(Object.keys(terrainLayout.terrains).sort()).toEqual([...TERRAIN_IDS].sort());
  });

  it('8 种地形全部 1:1、0°，素材存在且尺寸等于 PSD 图层', async () => {
    for (const id of TERRAIN_IDS) {
      const placement = terrainPlacement(id);
      expect(placement, id).toBeDefined();
      expect(placement!.scale, id).toBe(1);
      expect(placement!.rotate, id).toBe(0);
      expect(placement!.asset, id).toBe(`summon/terrain-psd/${id}.png`);
      expect(placement!.sourceLayer, id).toBe(`地形（源PSD顺时针30°）/${TERRAIN_LABEL[id].zh}`);
      expect(TERRAIN_ASSET[id], id).toBe(placement!.asset);
      expect(existsSync(`public/assets/${placement!.asset}`), placement!.asset).toBe(true);
      const image = await loadImage(`public/assets/${placement!.asset}`);
      expect(image.width, id).toBe(placement!.width);
      expect(image.height, id).toBe(placement!.height);
      // 中心 = PSD 图层的 left + width/2，全部接近画布中心
      expect(Math.abs(placement!.x - DESIGN.width / 2), id).toBeLessThanOrEqual(1);
      expect(Math.abs(placement!.y - DESIGN.height / 2), id).toBeLessThanOrEqual(1);
    }
  });

  it('森林、湖是智能对象，其余是普通图层', () => {
    const smart = TERRAIN_IDS.filter((id) => terrainPlacement(id)?.smartObject);
    expect(smart.sort()).toEqual(['forest', 'lake']);
  });

  it.each(TERRAIN_IDS)('%s 的渲染与「图层原图 1:1 放在 PSD 中心」逐像素一致', async (id) => {
    const placement = terrainPlacement(id)!;
    const image = await loadImage(`public/assets/${placement.asset}`);
    const assets = {
      get: (path: string) => (path === placement.asset ? image : undefined),
    };
    const result = renderSummonPreview({ ...record, terrain: id }, assets, create);
    expect(result.warnings).toEqual([]);

    const expected = create(DESIGN.width, DESIGN.height);
    const ectx = expected.getContext('2d');
    const cx = DESIGN.width / 2;
    const cy = DESIGN.height / 2;
    const radius = HEX_SIZE.height / 2;
    const halfWidth = (radius * Math.sqrt(3)) / 2;
    ectx.beginPath();
    [
      [cx, cy - radius], [cx + halfWidth, cy - radius / 2], [cx + halfWidth, cy + radius / 2],
      [cx, cy + radius], [cx - halfWidth, cy + radius / 2], [cx - halfWidth, cy - radius / 2],
    ].forEach(([x, y], index) => (index ? ectx.lineTo(x, y) : ectx.moveTo(x, y)));
    ectx.closePath();
    ectx.clip();
    ectx.imageSmoothingEnabled = true;
    ectx.imageSmoothingQuality = 'high';
    ectx.drawImage(image, placement.x - image.width / 2, placement.y - image.height / 2, image.width, image.height);

    const actualData = result.canvas.getContext('2d').getImageData(0, 0, DESIGN.width, DESIGN.height).data;
    const expectedData = ectx.getImageData(0, 0, DESIGN.width, DESIGN.height).data;
    let sum = 0;
    let count = 0;
    for (let i = 0; i < actualData.length; i += 4) {
      if (Math.max(actualData[i + 3], expectedData[i + 3]) < 8) continue;
      sum += Math.abs(actualData[i] - expectedData[i]) + Math.abs(actualData[i + 1] - expectedData[i + 1]) + Math.abs(actualData[i + 2] - expectedData[i + 2]);
      count += 3;
    }
    expect(count).toBeGreaterThan(100000);
    expect(sum / count).toBeLessThan(1);
  });

  it.each(TERRAIN_IDS)('%s 铺满裁切（冲压）六边形，内部没有透明像素', async (id) => {
    const placement = terrainPlacement(id)!;
    const image = await loadImage(`public/assets/${placement.asset}`);
    const result = renderSummonPreview({ ...record, terrain: id }, { get: (path: string) => (path === placement.asset ? image : undefined) }, create);
    expect(result.warnings).toEqual([]);
    const ctx = result.canvas.getContext('2d');
    const data = ctx.getImageData(0, 0, DESIGN.width, DESIGN.height).data;
    let checked = 0;
    let holes = 0;
    let minAlpha = 255;
    for (let y = 0; y < DESIGN.height; y++) {
      for (let x = 0; x < DESIGN.width; x++) {
        if (cutClearance(x + 0.5, y + 0.5) < 1) continue; // 只看裁切线以内（内缩 1px）
        checked += 1;
        const alpha = data[(y * DESIGN.width + x) * 4 + 3];
        if (alpha < minAlpha) minAlpha = alpha;
        if (alpha < 250) holes += 1;
      }
    }
    expect(checked).toBeGreaterThan(150000);
    expect(holes).toBe(0);
    expect(minAlpha).toBeGreaterThanOrEqual(250);
  });
});
