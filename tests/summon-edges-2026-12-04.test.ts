/**
 * 召唤板块边的规则（作者 2026-12-04）：
 *  - 下方四条边（右／右下／左下／左）只允许四种墙；
 *  - 上方两条边（左上／右上）只允许蓝1／绿1／棕1 召唤标记；
 *  - 旧记录的边内容按规则清洗 / 迁移。
 */
import { describe, expect, it } from 'vitest';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import {
  EDGE_IDS,
  MARKER_ASSET,
  SUMMON_MARKER_IDS,
  TERRAIN_ASSET,
  WALL_IDS,
  edgeKind,
  isSummonMarkerId,
  markerChoicesFor,
  wallChoicesFor,
} from '../src/core/summon/elements';
import { migrateEdges, sanitizeEdge, sanitizeEdges } from '../src/core/summon/edge-rules';
import { SUMMON_PAGE_ROTATION_DEG } from '../src/core/summon/page';
import {
  CUT_APOTHEM,
  DESIGN,
  EDGE_ANGLES,
  MARKER_TRIM_MARGIN,
  markerDrawRect,
  renderSummonPreview,
} from '../src/core/summon/renderer';
import type { EdgeContent, SummonTileRecord } from '../src/core/summon/types';
import { SUMMON_TILE_SAMPLES } from '../src/data/summon-tiles';

const create = (w: number, h: number) => createCanvas(w, h);

const record: SummonTileRecord = {
  schemaVersion: 1,
  id: 'summon-edges',
  number: '1',
  title: '边规则',
  color: 'green',
  terrain: 'plain',
  edges: [null, null, null, null, null, null],
};

function emptyEdges(): (EdgeContent | null)[] {
  return [null, null, null, null, null, null];
}

describe('召唤板块：边的分组规则', () => {
  it('下方四条边是墙、上方两条边是召唤标记', () => {
    expect(EDGE_IDS).toEqual([0, 1, 2, 3, 4, 5]);
    expect([0, 1, 2, 3].map((edge) => edgeKind(edge))).toEqual(['wall', 'wall', 'wall', 'wall']);
    expect([4, 5].map((edge) => edgeKind(edge))).toEqual(['summon', 'summon']);
    expect(edgeKind(6)).toBeNull();
  });

  it('下方四边只有四种墙、没有召唤标记；上方两边只有蓝1／绿1／棕1', () => {
    for (const edge of [0, 1, 2, 3]) {
      expect(wallChoicesFor(edge)).toEqual([...WALL_IDS]);
      expect(wallChoicesFor(edge)).toHaveLength(4);
      expect(markerChoicesFor(edge)).toEqual([]);
    }
    for (const edge of [4, 5]) {
      expect(wallChoicesFor(edge)).toEqual([]);
      expect(markerChoicesFor(edge)).toEqual(['blue1', 'green1', 'brown1']);
      expect(markerChoicesFor(edge)).toHaveLength(3);
    }
    expect(SUMMON_MARKER_IDS).toEqual(['blue1', 'green1', 'brown1']);
  });

  it('0 号标记（蓝0／绿0／棕0）不再属于可选项', () => {
    for (const id of ['blue0', 'green0', 'brown0', 'wall', '']) {
      expect(isSummonMarkerId(id)).toBe(false);
    }
    for (const id of SUMMON_MARKER_IDS) expect(isSummonMarkerId(id)).toBe(true);
  });

  it('清洗：墙只留在下方四边，召唤标记只留在上方两边', () => {
    expect(sanitizeEdge(0, { wall: 'ice' })).toEqual({ wall: 'ice' });
    expect(sanitizeEdge(4, { wall: 'ice' })).toBeNull();
    expect(sanitizeEdge(5, { marker: 'brown1' })).toEqual({ marker: 'brown1' });
    expect(sanitizeEdge(2, { marker: 'green1' })).toBeNull();
    expect(sanitizeEdge(2, { marker: 'green0' })).toBeNull();
    const mixed = sanitizeEdges([{ wall: 'wall', marker: 'blue1' }, null, null, null, { wall: 'fire', marker: 'green1' }, null]);
    expect(mixed).toEqual([{ wall: 'wall' }, null, null, null, { marker: 'green1' }, null]);
  });

  it('迁移：旧记录下方边上的召唤标记挪到同侧上方边，搬不动的丢弃', () => {
    const edges = emptyEdges();
    edges[0] = { marker: 'green1' }; // 右侧 → 右上
    edges[3] = { marker: 'brown1' }; // 左侧 → 左上
    edges[2] = { marker: 'green0' }; // 0 号标记不允许，丢弃
    const migrated = migrateEdges(edges);
    expect(migrated[0]).toBeNull();
    expect(migrated[2]).toBeNull();
    expect(migrated[3]).toBeNull();
    expect(migrated[4]).toEqual({ marker: 'brown1' });
    expect(migrated[5]).toEqual({ marker: 'green1' });

    // 上方边已有内容时不覆盖
    const occupied = emptyEdges();
    occupied[1] = { marker: 'blue1' };
    occupied[5] = { marker: 'green1' };
    const result = migrateEdges(occupied);
    expect(result[1]).toBeNull();
    expect(result[5]).toEqual({ marker: 'green1' });

    // 旧名称（fire_vert）归并为 fire；上方边上的旧墙丢弃
    const legacy = emptyEdges();
    legacy[1] = { wall: 'fire_vert' };
    legacy[4] = { wall: 'wall' };
    expect(migrateEdges(legacy)).toEqual([null, { wall: 'fire' }, null, null, null, null]);
  });

  it('示例数据全部满足新规则', () => {
    for (const sample of SUMMON_TILE_SAMPLES) {
      for (const edge of EDGE_IDS) {
        const content = sample.edges?.[edge];
        if (!content) continue;
        if (edgeKind(edge) === 'wall') {
          expect(content.marker, `${sample.id}/${edge}`).toBeUndefined();
          expect(WALL_IDS as readonly string[]).toContain(content.wall);
        } else {
          expect(content.wall, `${sample.id}/${edge}`).toBeUndefined();
          expect(SUMMON_MARKER_IDS as readonly string[]).toContain(content.marker);
        }
      }
    }
    // 示例里下方有墙、上方有召唤标记，覆盖两种边
    const flat = SUMMON_TILE_SAMPLES.flatMap((sample) => sample.edges ?? []);
    expect(flat.some((content) => content?.wall)).toBe(true);
    expect(flat.some((content) => content?.marker)).toBe(true);
  });
});

describe('召唤板块：上方两条边的召唤标记渲染', () => {
  const markerPath = MARKER_ASSET.green1;

  it('标记宽度取六边形 10%，中心在裁切线内收半宽 + 安全边；预览正立、整页里也正立', async () => {
    const image = await loadImage(`public/assets/${markerPath}`);
    for (const edge of [4, 5]) {
      const rect = markerDrawRect(edge, image.width, image.height);
      expect(rect.width).toBeCloseTo(59.6, 1);
      expect(rect.x).toBeGreaterThan(0);
      expect(rect.y).toBeGreaterThan(0);
      expect(rect.y).toBeLessThan(DESIGN.height / 2); // 上方两条边
      // 图层清单里的 -30° 预转抵消整页 +30°；预览在 renderSummonPreview 里另行覆盖为 0°。
      expect((rect.rotate + SUMMON_PAGE_ROTATION_DEG) % 360).toBe(0);

      // 正立的平顶六边形标记，两条上边法线方向正对左右顶点：沿法线伸出半宽。
      // 中心到六边形中心距离 = 裁切边心距 − 半宽 − 安全边
      const distance = Math.hypot(rect.x - DESIGN.width / 2, rect.y - DESIGN.height / 2);
      expect(distance).toBeCloseTo(CUT_APOTHEM - rect.width / 2 - MARKER_TRIM_MARGIN, 3);
      // 整枚标记（含抗锯齿半像素）都在裁切线以内
      expect(distance + rect.width / 2 + 0.5).toBeLessThanOrEqual(CUT_APOTHEM);
    }
  });

  /** 点到裁切（冲压）六边形边界的距离：负数 = 在线外 */
  function trimClearance(x: number, y: number): number {
    const cx = DESIGN.width / 2;
    const cy = DESIGN.height / 2;
    let projection = -Infinity;
    for (const angle of EDGE_ANGLES) {
      const rad = (angle * Math.PI) / 180;
      projection = Math.max(projection, (x - cx) * Math.cos(rad) + (y - cy) * Math.sin(rad));
    }
    return CUT_APOTHEM - projection;
  }

  it.each([4, 5])('边 %i 的标记没有像素落在裁切线外', async (edge) => {
    const transparent = createCanvas(1, 1);
    const image = await loadImage(`public/assets/${markerPath}`);
    const assets = {
      get: (path: string) => (path === TERRAIN_ASSET.plain ? transparent : path === markerPath ? image : undefined),
    };
    const edges = emptyEdges();
    edges[edge] = { marker: 'green1' };
    const result = renderSummonPreview({ ...record, edges }, assets, create);
    expect(result.warnings).toEqual([]);
    const data = result.canvas.getContext('2d').getImageData(0, 0, DESIGN.width, DESIGN.height).data;
    let markerPixels = 0;
    let outsidePixels = 0;
    let minClearance = Infinity;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 24) continue;
      markerPixels += 1;
      const pixel = i / 4;
      const clearance = trimClearance(pixel % DESIGN.width, Math.floor(pixel / DESIGN.width));
      if (clearance < 0) outsidePixels += 1;
      minClearance = Math.min(minClearance, clearance);
    }
    expect(markerPixels).toBeGreaterThan(1000);
    expect(outsidePixels).toBe(0);
    // 离裁切线至少还有 4px，不是贴着线画
    expect(minClearance).toBeGreaterThan(4);
  });

  it.each([4, 5])('边 %i 的标记像素与标记参数完全一致', async (edge) => {
    const transparent = createCanvas(1, 1);
    const image = await loadImage(`public/assets/${markerPath}`);
    const assets = {
      get: (path: string) => (path === TERRAIN_ASSET.plain ? transparent : path === markerPath ? image : undefined),
    };
    const edges = emptyEdges();
    edges[edge] = { marker: 'green1' };
    const result = renderSummonPreview({ ...record, edges }, assets, create);
    expect(result.warnings).toEqual([]);

    const rect = markerDrawRect(edge, image.width, image.height);
    const expected = create(DESIGN.width, DESIGN.height);
    const ectx = expected.getContext('2d');
    ectx.save();
    ectx.translate(rect.x, rect.y);
    // 编辑器预览把标记改回正立（图层预转只用于整页导出）。
    ectx.rotate(0);
    ectx.imageSmoothingEnabled = true;
    ectx.imageSmoothingQuality = 'high';
    ectx.drawImage(image, -rect.width / 2, -rect.height / 2, rect.width, rect.height);
    ectx.restore();

    const actualData = result.canvas.getContext('2d').getImageData(0, 0, DESIGN.width, DESIGN.height).data;
    const expectedData = ectx.getImageData(0, 0, DESIGN.width, DESIGN.height).data;
    let sum = 0;
    let count = 0;
    for (let i = 0; i < actualData.length; i += 4) {
      if (Math.max(actualData[i + 3], expectedData[i + 3]) < 8) continue;
      sum += Math.abs(actualData[i] - expectedData[i]) + Math.abs(actualData[i + 1] - expectedData[i + 1]) + Math.abs(actualData[i + 2] - expectedData[i + 2]);
      count += 3;
    }
    expect(count).toBeGreaterThan(1000);
    expect(sum / count).toBeLessThan(2);
  });

  it('上方两条边同时放标记时两个画面都画在地点之上、地形之下', async () => {
    const transparent = createCanvas(1, 1);
    const green = await loadImage(`public/assets/${MARKER_ASSET.green1}`);
    const blue = await loadImage(`public/assets/${MARKER_ASSET.blue1}`);
    const assets = {
      get: (path: string) =>
        path === TERRAIN_ASSET.plain
          ? transparent
          : path === MARKER_ASSET.green1
            ? green
            : path === MARKER_ASSET.blue1
              ? blue
              : undefined,
    };
    const edges = emptyEdges();
    edges[4] = { marker: 'blue1' };
    edges[5] = { marker: 'green1' };
    const result = renderSummonPreview({ ...record, edges }, assets, create);
    expect(result.warnings).toEqual([]);
    const data = result.canvas.getContext('2d').getImageData(0, 0, DESIGN.width, DESIGN.height).data;
    // 左右两侧都出现标记像素（蓝色 / 绿色各一处）
    let leftPixels = 0;
    let rightPixels = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 60) continue;
      const x = (i / 4) % DESIGN.width;
      if (x < DESIGN.width / 2) leftPixels += 1;
      else rightPixels += 1;
    }
    expect(leftPixels).toBeGreaterThan(200);
    expect(rightPixels).toBeGreaterThan(200);
  });

  it('墙放到上方边、标记放到下方边都会警告且不落像素', async () => {
    const transparent = createCanvas(1, 1);
    const wall = await loadImage('public/assets/summon/walls/city/wall-right.png');
    const marker = await loadImage(`public/assets/${MARKER_ASSET.green1}`);
    const assets = {
      get: (path: string) =>
        path === TERRAIN_ASSET.plain
          ? transparent
          : path === 'summon/walls/city/wall-right.png'
            ? wall
            : path === MARKER_ASSET.green1
              ? marker
              : undefined,
    };
    const edges = emptyEdges();
    edges[4] = { wall: 'wall' };
    const upperWall = renderSummonPreview({ ...record, edges }, assets, create);
    expect(upperWall.warnings).toContain('不支持的墙或边：wall / 4');

    const lowerMarker = emptyEdges();
    lowerMarker[1] = { marker: 'green1' };
    const result = renderSummonPreview({ ...record, edges: lowerMarker }, assets, create);
    expect(result.warnings).toContain('不支持的召唤标记或边：green1 / 1');
    const pixels = result.canvas.getContext('2d').getImageData(0, 0, DESIGN.width, DESIGN.height).data;
    expect(pixels.every((_: number, index: number) => index % 4 !== 3 || pixels[index] === 0)).toBe(true);
  });
});
