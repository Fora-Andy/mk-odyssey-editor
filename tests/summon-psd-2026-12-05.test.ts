/**
 * 2026-12-05 召唤板块「导出分层 PSD」专项测试（模板整页版）。
 *
 * 作者追加要求：3665×2527 模板页、板块转 +30°、页面透明、模板原图置顶正片叠底。
 *
 * 用真实的 `ag-psd` 写出 PSD，再用 `readPsd` 读回，逐项核对：
 *  - 文档 3665×2527 / 300 PPI / RGB 8 位；
 *  - PSD 存储顺序（从底到顶）与 Photoshop 面板顺序（05→01、模板最上）；
 *  - 每个图层 left/top/right/bottom = 页面上的实际 alpha 边界；
 *  - 按图层树 + 混合模式反向合成 = `renderSummonPsdComposite`（明确 RGB/alpha 容差）；
 *  - 板块图层在「旋转后的出血六边形」外 alpha 全 0；
 *  - locationOffset、标记旋转、旧版整图、缺素材/缺模板中止。
 */
import { beforeAll, describe, expect, it } from 'vitest';
import path from 'node:path';
import { initializeCanvas, readPsd, writePsdUint8Array, type Layer, type Psd } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData, loadImage } from '@napi-rs/canvas';
import {
  SUMMON_PSD_DPI,
  SUMMON_PSD_MIME,
  SUMMON_TEMPLATE_LAYER_NAME,
  buildSummonPsd,
  summonPsdFileName,
  writeSummonPsd,
} from '../src/core/summon/export-psd';
import {
  PAGE,
  SUMMON_PAGE_ROTATION_DEG,
  SUMMON_TEMPLATE_PAGE_ASSET,
  pagePointToDesign,
  renderSummonPage,
  renderSummonPsdComposite,
} from '../src/core/summon/page';
import { CX, CY, EDGE_ANGLES, HEX_SIZE, CUT_APOTHEM, markerDrawRect } from '../src/core/summon/geometry';
import {
  CITY_WALL_ASSETS,
  ELEMENT_WALL_ASSETS,
  LOCATION_IDS,
  MARKER_ASSET,
  TERRAIN_ASSET,
  TRAIT_ASSET,
  locationAsset,
} from '../src/core/summon/elements';
import { locationPlacementAsset } from '../src/core/summon/location-layout';
import { setFontLang } from '../src/core/fonts';
import type { SummonTileRecord } from '../src/core/summon/types';

initializeCanvas(
  createCanvas as unknown as (w: number, h: number) => HTMLCanvasElement,
  ((w: number, h: number) => new CanvasImageData(w, h)) as unknown as (w: number, h: number) => ImageData,
);

const create = (w: number, h: number) => createCanvas(w, h);
/** 合成图容差：canvas 预乘 alpha 与逐层旋转重采样会产生 ±1 级舍入 */
const COMPOSITE_MEAN_RGB_TOLERANCE = 1.5;
const COMPOSITE_MAX_ALPHA_TOLERANCE = 2;
/** 不含模板的板块页：逐层旋转 vs 整块旋转，六边形边缘抗锯齿单像素 alpha 可能差到 ~36 */
const ARTWORK_MAX_ALPHA_TOLERANCE = 40;

const FULL_RECORD: SummonTileRecord = {
  schemaVersion: 1,
  id: 'summon-psd-full',
  number: '8',
  title: '全元素',
  color: 'blue',
  terrain: 'forest',
  location: '法术要塞',
  edges: [
    { wall: 'wall' },
    { wall: 'ice' },
    { wall: 'fire' },
    { wall: 'wind' },
    { marker: 'blue1' },
    { marker: 'brown1' },
  ],
  traits: { pursuit: true },
};

const BASE_RECORD: SummonTileRecord = {
  schemaVersion: 1,
  id: 'summon-psd-base',
  number: '1',
  title: '平原',
  color: 'green',
  terrain: 'plain',
  edges: [null, null, null, null, null, null],
  traits: {},
};

interface Store {
  get(path: string): unknown;
}

let store: Store;
let missingLocationStore: Store;
let missingMarkerStore: Store;
let missingTemplateStore: Store;
let fullBuild: ReturnType<typeof buildSummonPsd>;
let fullBytes: Uint8Array;
/** 带图层像素的回读（useImageData，避免 canvas 预乘 alpha 干扰 alpha 边界判断） */
let fullPsd: Psd;
/** 普通回读（含合成图 canvas / 缩略图），用于反向合成对照 */
let fullPsdCanvas: Psd;

async function loadStore(omit: string[] = []): Promise<Store> {
  const paths = new Set([
    ...Object.values(TERRAIN_ASSET),
    ...CITY_WALL_ASSETS,
    ...ELEMENT_WALL_ASSETS,
    ...Object.values(MARKER_ASSET),
    ...Object.values(TRAIT_ASSET),
    ...LOCATION_IDS.map((id) => locationPlacementAsset(id, locationAsset(id))),
    'summon/tiles/1.png',
    SUMMON_TEMPLATE_PAGE_ASSET,
  ]);
  for (const asset of omit) paths.delete(asset);
  const map = new Map<string, unknown>();
  for (const asset of paths) map.set(asset, await loadImage(path.join('public/assets', asset)));
  return { get: (asset: string) => map.get(asset) };
}

interface FlatLayer {
  group?: string;
  layer: Layer;
}

/** PSD 图层记录顺序 = 从底到顶（`children` 数组最后一项在 Photoshop 面板最上面）。 */
function flatten(psd: Psd): FlatLayer[] {
  const out: FlatLayer[] = [];
  for (const node of psd.children ?? []) {
    if (node.children) {
      for (const child of node.children) out.push({ group: node.name, layer: child });
    } else {
      out.push({ layer: node });
    }
  }
  return out;
}

/** Photoshop 面板从上到下：存储顺序整体反向（组与组内都反向）。 */
function panelLayers(psd: Psd): FlatLayer[] {
  return flatten(psd).reverse();
}

function layerName(entry: FlatLayer): string {
  const name = entry.layer.name ?? '';
  return entry.group ? `${entry.group}/${name}` : name;
}

/** 图层实际 alpha>0 的整数边界（PSD 图层坐标） */
function alphaBounds(layer: Layer): { left: number; top: number; right: number; bottom: number } {
  const image = layer.imageData;
  if (!image) throw new Error(`图层「${layer.name}」没有 imageData`);
  const { width, height, data } = image;
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] === 0) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  return { left, top, right, bottom };
}

/** 设计画布上的点到出血六边形边界的距离（负数 = 在线外） */
function bleedClearance(x: number, y: number): number {
  let projection = -Infinity;
  for (const angle of EDGE_ANGLES) {
    const rad = (angle * Math.PI) / 180;
    projection = Math.max(projection, (x - CX) * Math.cos(rad) + (y - CY) * Math.sin(rad));
  }
  return HEX_SIZE.width / 2 - projection;
}

/** 设计画布上的点到裁切（冲压）六边形边界的距离（负数 = 在线外） */
function cutClearance(x: number, y: number): number {
  let projection = -Infinity;
  for (const angle of EDGE_ANGLES) {
    const rad = (angle * Math.PI) / 180;
    projection = Math.max(projection, (x - CX) * Math.cos(rad) + (y - CY) * Math.sin(rad));
  }
  return CUT_APOTHEM - projection;
}

function rgba(canvas: any): Uint8ClampedArray {
  return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
}

/** 按 PSD 图层记录从底到顶依次叠加，并应用图层混合模式 */
function compositeFromTree(psd: Psd, options: { includeTemplate?: boolean } = {}): any {
  const includeTemplate = options.includeTemplate ?? true;
  const canvas = create(PAGE.width, PAGE.height);
  const ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
  for (const { layer } of flatten(psd)) {
    if (!includeTemplate && layer.name === SUMMON_TEMPLATE_LAYER_NAME) continue;
    if (!layer.canvas) continue;
    ctx.globalCompositeOperation = layer.blendMode === 'multiply' ? 'multiply' : 'source-over';
    ctx.drawImage(layer.canvas as never, layer.left as number, layer.top as number);
  }
  ctx.globalCompositeOperation = 'source-over';
  return canvas;
}

function compare(a: any, b: any): { meanRgbDiff: number; maxAlphaDiff: number; count: number } {
  const A = rgba(a);
  const B = rgba(b);
  let sum = 0;
  let count = 0;
  let maxAlphaDiff = 0;
  for (let i = 0; i < A.length; i += 4) {
    maxAlphaDiff = Math.max(maxAlphaDiff, Math.abs(A[i + 3] - B[i + 3]));
    if (Math.max(A[i + 3], B[i + 3]) < 8) continue;
    sum += Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]);
    count += 3;
  }
  return { meanRgbDiff: count ? sum / count : 0, maxAlphaDiff, count };
}

beforeAll(async () => {
  store = await loadStore();
  missingLocationStore = await loadStore(['summon/locations-psd/法术要塞.png']);
  missingMarkerStore = await loadStore([MARKER_ASSET.blue1]);
  missingTemplateStore = await loadStore([SUMMON_TEMPLATE_PAGE_ASSET]);

  fullBuild = buildSummonPsd(FULL_RECORD, store, create);
  fullBytes = writeSummonPsd(fullBuild, { writePsdUint8Array });
  fullPsd = readPsd(Buffer.from(fullBytes), { useImageData: true, skipThumbnail: true });
  fullPsdCanvas = readPsd(Buffer.from(fullBytes));
}, 600000);

describe('召唤板块 PSD：文档与图层树（模板整页）', () => {
  it('文档为 3665×2527、RGB 8 位、横竖 300 PPI', () => {
    expect(fullPsd.width).toBe(3665);
    expect(fullPsd.height).toBe(2527);
    expect(fullPsd.colorMode).toBe(3); // RGB
    expect(fullPsd.bitsPerChannel).toBe(8);
    expect(fullPsd.imageResources?.resolutionInfo).toEqual({
      horizontalResolution: SUMMON_PSD_DPI,
      horizontalResolutionUnit: 'PPI',
      widthUnit: 'Inches',
      verticalResolution: SUMMON_PSD_DPI,
      verticalResolutionUnit: 'PPI',
      heightUnit: 'Inches',
    });
  });

  it('存储顺序 01→05 后接模板层；Photoshop 面板顺序模板最上、05→01', () => {
    // PSD 存储顺序（children 原顺序）= 从底到顶
    const storageChildren = fullPsd.children ?? [];
    expect(storageChildren.filter((node) => node.children).map((node) => node.name)).toEqual([
      '01 地形',
      '02 召唤标记',
      '03 地点与左右墙',
      '04 下侧墙',
      '05 地点特性',
    ]);
    expect(storageChildren.at(-1)?.name).toBe(SUMMON_TEMPLATE_LAYER_NAME);
    // 面板顺序 = 存储顺序整体反向
    const panel = panelLayers(fullPsd);
    expect(panel.map(layerName)).toEqual([
      '00 模板原图',
      '05 地点特性/追击',
      '04 下侧墙/左下 · 火墙',
      '04 下侧墙/右下 · 冰墙',
      '03 地点与左右墙/左 · 风墙',
      '03 地点与左右墙/右 · 城墙',
      '03 地点与左右墙/地点 · 法术要塞',
      '02 召唤标记/左上 · 蓝1',
      '02 召唤标记/右上 · 棕1',
      '01 地形/地形 · 森林',
    ]);
    expect(panel[0].layer.blendMode).toBe('multiply');
    expect(panel[0].layer.left).toBe(0);
    expect(panel[0].layer.top).toBe(0);
    expect(panel[0].layer.right).toBe(PAGE.width);
    expect(panel[0].layer.bottom).toBe(PAGE.height);
    expect(panel.filter((entry) => entry.group)).toHaveLength(9);
    expect(fullPsd.children).toHaveLength(6); // 5 组 + 模板原图
  });

  it('元素图层正常混合 / 100% / 可见；模板原图正片叠底', () => {
    for (const { layer } of flatten(fullPsd)) {
      expect(layer.opacity, layer.name).toBe(1);
      expect(layer.hidden ?? false, layer.name).toBe(false);
      expect(layer.clipping ?? false, layer.name).toBe(false);
      expect(layer.blendMode, layer.name).toBe(layer.name === SUMMON_TEMPLATE_LAYER_NAME ? 'multiply' : 'normal');
    }
  });

  it('writeSummonPsd 写出非空字节且内容确定（同输入两次一致）', () => {
    expect(fullBytes.length).toBeGreaterThan(1_000_000);
    const again = writeSummonPsd(fullBuild, { writePsdUint8Array });
    expect(Buffer.compare(Buffer.from(again), Buffer.from(fullBytes))).toBe(0);
    expect(Buffer.from(fullBytes.subarray(0, 4)).toString('ascii')).toBe('8BPS');
    expect(Buffer.from(fullBytes.subarray(4, 6)).readUInt16BE(0)).toBe(1);
  });

  it('文件名与 MIME 符合模板整页口径', () => {
    expect(summonPsdFileName({ number: '8', title: '全元素' })).toBe('8_全元素_layers_3665x2527.psd');
    expect(summonPsdFileName({ number: '8', title: '' })).toBe('8_tile_layers_3665x2527.psd');
    expect(SUMMON_PSD_MIME).toBe('image/vnd.adobe.photoshop');
  });

  it('每个图层的边界与其实际 alpha 边界一致（相对模板页）', () => {
    for (const { layer } of flatten(fullPsd)) {
      if (layer.name === SUMMON_TEMPLATE_LAYER_NAME) {
        // 模板原图整页不透明：0,0 → 3665,2527
        expect([layer.left, layer.top, layer.right, layer.bottom]).toEqual([0, 0, PAGE.width, PAGE.height]);
        expect(layer.imageData?.width).toBe(PAGE.width);
        expect(layer.imageData?.height).toBe(PAGE.height);
        continue;
      }
      const bounds = alphaBounds(layer);
      expect(layer.imageData?.width, layer.name).toBe(bounds.right - bounds.left + 1);
      expect(layer.imageData?.height, layer.name).toBe(bounds.bottom - bounds.top + 1);
      expect(bounds.left, layer.name).toBe(0);
      expect(bounds.top, layer.name).toBe(0);
      expect(layer.right, layer.name).toBe((layer.left as number) + (layer.imageData?.width as number));
      expect(layer.bottom, layer.name).toBe((layer.top as number) + (layer.imageData?.height as number));
      const reported = fullBuild.entries.find((entry) => entry.name === layer.name)!;
      expect(reported.left, layer.name).toBe(layer.left);
      expect(reported.top, layer.name).toBe(layer.top);
      expect(reported.right, layer.name).toBe(layer.right);
      expect(reported.bottom, layer.name).toBe(layer.bottom);
      expect(reported.blendMode, layer.name).toBe(layer.blendMode);
    }
  });
});

describe('召唤板块 PSD：像素、旋转与合成', () => {
  it('按图层树 + 混合模式反向合成与 PSD 合成图一致（明确容差）', () => {
    const actual = compositeFromTree(fullPsdCanvas);
    const diff = compare(fullPsdCanvas.canvas, actual);
    expect(diff.count).toBeGreaterThan(5_000_000);
    expect(diff.meanRgbDiff).toBeLessThan(COMPOSITE_MEAN_RGB_TOLERANCE);
    expect(diff.maxAlphaDiff).toBeLessThanOrEqual(COMPOSITE_MAX_ALPHA_TOLERANCE);
  });

  it('PSD 合成图 = renderSummonPsdComposite（模板正片叠底结果）', () => {
    const expected = renderSummonPsdComposite(FULL_RECORD, store, create).canvas;
    const diff = compare(expected, fullPsdCanvas.canvas);
    expect(diff.meanRgbDiff).toBeLessThan(COMPOSITE_MEAN_RGB_TOLERANCE);
    expect(diff.maxAlphaDiff).toBeLessThanOrEqual(COMPOSITE_MAX_ALPHA_TOLERANCE);
  });

  it('不含模板的图层反向合成 = 透明整页 + 30° 板块（renderSummonPage）', () => {
    const expected = renderSummonPage(FULL_RECORD, store, create).canvas;
    const actual = compositeFromTree(fullPsdCanvas, { includeTemplate: false });
    const diff = compare(expected, actual);
    expect(diff.count).toBeGreaterThan(500_000);
    expect(diff.meanRgbDiff).toBeLessThan(COMPOSITE_MEAN_RGB_TOLERANCE);
    expect(diff.maxAlphaDiff).toBeLessThanOrEqual(ARTWORK_MAX_ALPHA_TOLERANCE);
  });

  it('整页合成：模板衬满页面、板块外为白，透明页面只存在于图层里', () => {
    const composite = rgba(fullPsdCanvas.canvas!);
    const alphaAt = (x: number, y: number) => composite[(y * PAGE.width + x) * 4 + 3];
    const pixelAt = (x: number, y: number) => [
      composite[(y * PAGE.width + x) * 4],
      composite[(y * PAGE.width + x) * 4 + 1],
      composite[(y * PAGE.width + x) * 4 + 2],
      composite[(y * PAGE.width + x) * 4 + 3],
    ];
    expect(alphaAt(0, 0)).toBe(255);
    expect(pixelAt(0, 0)).toEqual([255, 255, 255, 255]);
    expect(pixelAt(PAGE.width - 1, PAGE.height - 1)).toEqual([255, 255, 255, 255]);
    // 透明底页面（不含模板）四角 alpha 0
    const page = renderSummonPage(FULL_RECORD, store, create).canvas;
    const pageData = rgba(page);
    for (const [x, y] of [
      [0, 0],
      [PAGE.width - 1, 0],
      [0, PAGE.height - 1],
      [PAGE.width - 1, PAGE.height - 1],
    ]) {
      expect(pageData[(y * PAGE.width + x) * 4 + 3]).toBe(0);
    }
  });

  it('所有板块图层在旋转后的出血六边形外 alpha 均为 0', () => {
    for (const { layer } of flatten(fullPsd)) {
      if (layer.name === SUMMON_TEMPLATE_LAYER_NAME) continue;
      const image = layer.imageData!;
      const { width, height, data } = image;
      let outside = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (data[(y * width + x) * 4 + 3] === 0) continue;
          const design = pagePointToDesign((layer.left as number) + x + 0.5, (layer.top as number) + y + 0.5);
          // 内缩 1px 判定，避开六边形边缘本身的抗锯齿半像素
          if (bleedClearance(design.x, design.y) < -1) outside += 1;
        }
      }
      expect(outside, layer.name).toBe(0);
    }
  });

  it('内嵌缩略图 160×110、四角白底', () => {
    const thumbnail = fullPsdCanvas.imageResources?.thumbnail;
    expect(thumbnail).toBeTruthy();
    expect(thumbnail!.width).toBe(160);
    expect(thumbnail!.height).toBe(110);
    const ctx = thumbnail!.getContext('2d') as unknown as CanvasRenderingContext2D;
    expect([...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3)).toEqual([255, 255, 255]);
    expect([...ctx.getImageData(thumbnail!.width - 1, thumbnail!.height - 1, 1, 1).data].slice(0, 3)).toEqual([
      255, 255, 255,
    ]);
  });
});

describe('召唤板块 PSD：元素选择与特殊记录', () => {
  it('只导出实际选择的元素：仅地形记录 = 模板 + 地形 2 层', () => {
    const build = buildSummonPsd(BASE_RECORD, store, create);
    const psd = readPsd(Buffer.from(writeSummonPsd(build, { writePsdUint8Array })), { useImageData: true, skipThumbnail: true });
    expect(panelLayers(psd).map(layerName)).toEqual(['00 模板原图', '01 地形/地形 · 平原']);
    expect(psd.children?.map((node) => node.name)).toEqual(['01 地形', SUMMON_TEMPLATE_LAYER_NAME]);
  });

  it('locationOffset 的 dx/dy/scale 进入页面位置与尺寸', () => {
    const baseRecord: SummonTileRecord = { ...BASE_RECORD, location: '修道院' };
    const base = buildSummonPsd(baseRecord, store, create);
    // dx/dy：页面中心位移 = R(+30°) · (dx,dy)
    const moved = buildSummonPsd({ ...baseRecord, locationOffset: { dx: -12.5, dy: 7.25 } }, store, create);
    const baseLayer = base.entries.find((entry) => entry.key === 'location')!;
    const movedLayer = moved.entries.find((entry) => entry.key === 'location')!;
    const rad = (SUMMON_PAGE_ROTATION_DEG * Math.PI) / 180;
    const expectedDx = Math.cos(rad) * -12.5 - Math.sin(rad) * 7.25;
    const expectedDy = Math.sin(rad) * -12.5 + Math.cos(rad) * 7.25;
    const actualDx = (movedLayer.left + movedLayer.right) / 2 - (baseLayer.left + baseLayer.right) / 2;
    const actualDy = (movedLayer.top + movedLayer.bottom) / 2 - (baseLayer.top + baseLayer.bottom) / 2;
    expect(Math.abs(actualDx - expectedDx)).toBeLessThanOrEqual(2);
    expect(Math.abs(actualDy - expectedDy)).toBeLessThanOrEqual(2);
    // scale：尺寸按倍率变化，中心基本不动
    const scaled = buildSummonPsd({ ...baseRecord, locationOffset: { scale: 1.08 } }, store, create);
    const scaledLayer = scaled.entries.find((entry) => entry.key === 'location')!;
    expect(scaledLayer.width / baseLayer.width).toBeGreaterThan(1.05);
    expect(scaledLayer.width / baseLayer.width).toBeLessThan(1.12);
    expect(scaledLayer.height / baseLayer.height).toBeGreaterThan(1.05);
    expect(scaledLayer.height / baseLayer.height).toBeLessThan(1.12);
  });

  it('上方两枚标记：面板顺序左上在上、尺寸对称、旋转方向正确、都在冲压线内', async () => {
    const record: SummonTileRecord = {
      ...BASE_RECORD,
      edges: [null, null, null, null, { marker: 'green1' }, { marker: 'green1' }],
    };
    const build = buildSummonPsd(record, store, create);
    const psd = readPsd(Buffer.from(writeSummonPsd(build, { writePsdUint8Array })), { useImageData: true, skipThumbnail: true });
    const markers = panelLayers(psd).filter((entry) => entry.group === '02 召唤标记');
    expect(markers.map(layerName)).toEqual(['02 召唤标记/左上 · 绿1', '02 召唤标记/右上 · 绿1']);
    const [left, right] = markers.map((entry) => entry.layer);
    expect(Math.abs((left.imageData?.width as number) - (right.imageData?.width as number))).toBeLessThanOrEqual(1);
    expect(Math.abs((left.imageData?.height as number) - (right.imageData?.height as number))).toBeLessThanOrEqual(1);

    // 把页面图层每个像素逆变换回设计画布，alpha 加权质心应回到 markerDrawRect 的设计中心
    const image = await loadImage('public/assets/summon/markers/green1.png');
    const expectedCenters = [4, 5].map((edge) => markerDrawRect(edge, image.width, image.height));
    const layers = [left, right];
    for (let index = 0; index < layers.length; index++) {
      const layer = layers[index];
      const data = layer.imageData!;
      let sx = 0;
      let sy = 0;
      let sw = 0;
      for (let y = 0; y < data.height; y++) {
        for (let x = 0; x < data.width; x++) {
          const alpha = data.data[(y * data.width + x) * 4 + 3];
          if (alpha === 0) continue;
          const design = pagePointToDesign((layer.left as number) + x + 0.5, (layer.top as number) + y + 0.5);
          sx += design.x * alpha;
          sy += design.y * alpha;
          sw += alpha;
        }
      }
      const centroid = { x: sx / sw, y: sy / sw };
      expect(Math.abs(centroid.x - expectedCenters[index].x), `marker ${index} x`).toBeLessThanOrEqual(1.5);
      expect(Math.abs(centroid.y - expectedCenters[index].y), `marker ${index} y`).toBeLessThanOrEqual(1.5);
    }

    // 旋转后没有像素压到青色裁切线外
    for (const layer of [left, right]) {
      const imageData = layer.imageData!;
      for (let y = 0; y < imageData.height; y++) {
        for (let x = 0; x < imageData.width; x++) {
          if (imageData.data[(y * imageData.width + x) * 4 + 3] < 24) continue;
          const design = pagePointToDesign((layer.left as number) + x + 0.5, (layer.top as number) + y + 0.5);
          expect(cutClearance(design.x, design.y), layer.name).toBeGreaterThan(0);
        }
      }
    }
  });

  it('旧版整图记录：模板 + 单个「旧版整图」层，不虚构分层', () => {
    const record: SummonTileRecord = {
      ...BASE_RECORD,
      art: { assetId: 'summon/tiles/1.png' },
    };
    const build = buildSummonPsd(record, store, create);
    expect(build.groups).toEqual([]);
    const psd = readPsd(Buffer.from(writeSummonPsd(build, { writePsdUint8Array })), { useImageData: true, skipThumbnail: true });
    // 面板：模板最上，旧版整图在下
    expect(panelLayers(psd).map(layerName)).toEqual(['00 模板原图', '旧版整图']);
    expect(psd.children?.filter((node) => node.children ?? false)).toHaveLength(0);
    expect(psd.children).toHaveLength(2);
    const legacy = flatten(psd).find((entry) => entry.layer.name === '旧版整图')!.layer;
    const image = legacy.imageData!;
    for (let y = 0; y < image.height; y++) {
      for (let x = 0; x < image.width; x++) {
        if (image.data[(y * image.width + x) * 4 + 3] === 0) continue;
        const design = pagePointToDesign((legacy.left as number) + x + 0.5, (legacy.top as number) + y + 0.5);
        expect(bleedClearance(design.x, design.y)).toBeGreaterThan(-1);
      }
    }
  });
});

describe('召唤板块 PSD：英文界面层名', () => {
  it('英文：根组、图层与模板层名走英文（地点名保留作者数据）', () => {
    setFontLang('en');
    try {
      const build = buildSummonPsd(FULL_RECORD, store, create);
      expect(build.psd.children?.map((node) => node.name)).toEqual([
        '01 Terrain',
        '02 Summon markers',
        '03 Site & side walls',
        '04 Bottom walls',
        '05 Site trait',
        '00 Template original',
      ]);
      expect(build.groups).toEqual([
        '05 Site trait',
        '04 Bottom walls',
        '03 Site & side walls',
        '02 Summon markers',
        '01 Terrain',
      ]);
      const childNames = (groupName: string) =>
        (build.psd.children ?? []).find((node) => node.name === groupName)?.children?.map((node) => node.name) ?? [];
      expect(childNames('01 Terrain')).toContain('Terrain · Forest');
      expect(childNames('02 Summon markers')).toEqual(
        expect.arrayContaining(['Upper left · Blue 1', 'Upper right · Brown 1']),
      );
      expect(childNames('03 Site & side walls')).toContain('Location · 法术要塞');
      expect(childNames('05 Site trait')).toEqual(['Pursuit']);
    } finally {
      setFontLang('zh');
    }
  });
});

describe('召唤板块 PSD：异常处理（缺素材 / 缺模板 / 缺摆放数据必须失败）', () => {
  it('缺模板原图：中止并提示素材', () => {
    expect(() => buildSummonPsd(FULL_RECORD, missingTemplateStore, create)).toThrow(/缺少模板原图素材/);
  });

  it('模板原图尺寸不符：中止', () => {
    const badStore = {
      get: (asset: string) =>
        asset === SUMMON_TEMPLATE_PAGE_ASSET ? createCanvas(10, 10) : store.get(asset),
    };
    expect(() => buildSummonPsd(FULL_RECORD, badStore, create)).toThrow(/模板原图尺寸应为 3665×2527/);
  });

  it('缺地点素材：中止并列出缺失项，不生成残缺 PSD', () => {
    expect(() => buildSummonPsd(FULL_RECORD, missingLocationStore, create)).toThrow(/缺少地点素材：法术要塞/);
  });

  it('缺召唤标记素材：中止并列出缺失项', () => {
    expect(() => buildSummonPsd(FULL_RECORD, missingMarkerStore, create)).toThrow(/缺少标记素材：blue1/);
  });

  it('缺地形素材：中止（编辑器里的纯色占位不能当成图层）', () => {
    const noTerrain = {
      get: (asset: string) => (asset === SUMMON_TEMPLATE_PAGE_ASSET ? store.get(asset) : undefined),
    };
    expect(() => buildSummonPsd(BASE_RECORD, noTerrain, create)).toThrow(/缺少地形素材/);
  });

  it('边规则不支持的组合：中止', () => {
    const record: SummonTileRecord = {
      ...BASE_RECORD,
      edges: [null, null, null, null, { wall: 'wall' }, null],
    };
    expect(() => buildSummonPsd(record, store, create)).toThrow(/不支持的墙或边：wall \/ 4/);
  });

  it('旧版整图素材缺失：中止', () => {
    const record: SummonTileRecord = { ...BASE_RECORD, art: { assetId: 'summon/tiles/missing.png' } };
    expect(() => buildSummonPsd(record, store, create)).toThrow(/旧版整图素材缺失/);
  });
});
