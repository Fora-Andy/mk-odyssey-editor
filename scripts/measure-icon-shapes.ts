/**
 * 从 public/assets 的实际 PNG 生成图标形状表（alpha 可见框 + 可见像素凸包 + 数字保护区）。
 *
 * 用途：
 *   - 攻击：用可见框计算可见中心，参考 quad 与可见外接框分离；
 *   - 右侧能力：用凸包求“完整落在裁切圆内、并尽量贴圆”的平移量；
 *   - 混合攻击：用数字保护区（烘焙素材与空白素材的差异）避免数值被相邻攻击盖住。
 *
 * 数字保护区：对每个有 baked 贴图的图标，逐值比较「烘焙图 vs 空白图」的像素差异，
 * 取差异外接框（外扩 2px）并按源画布归一化；同时给出 0–9 的并集。
 * 有些素材的烘焙图尺寸不同（如瘴气 10×），无法逐像素对齐，不写数字框，由代码按
 * NumberStyle 估算兜底。
 *
 * 用法：npx vite-node scripts/measure-icon-shapes.ts
 * 输出：src/data/icon-shapes.json（按资产路径索引；坐标归一化到素材画布 0..1）
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ICONS } from '../src/core/icons';
import bakedJson from '../src/data/baked.json';

const require = createRequire(import.meta.url);
const { createCanvas, loadImage } = require('@napi-rs/canvas') as typeof import('@napi-rs/canvas');

const ALPHA_THRESHOLD = 8;
const COLOR_DIFF = 60;
const ALPHA_DIFF = 8;
const NUMBER_PADDING = 2;
const ROUND = 5;
const ASSET_ROOT = path.resolve('public/assets');
const OUT = path.resolve('src/data/icon-shapes.json');

const BAKED = bakedJson as Record<string, Record<string, string>>;

interface Point {
  0: number;
  1: number;
}

interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function convexHull(points: Point[]): Point[] {
  if (points.length <= 2) return points;
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Point, a: Point, b: Point) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Point[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Point[] = [];
  for (let i = pts.length - 1; i >= 0; i -= 1) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

async function loadPixels(asset: string): Promise<{ width: number; height: number; data: Uint8ClampedArray }> {
  const img = await loadImage(path.join(ASSET_ROOT, asset));
  const canvas = createCanvas(img.width, img.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  return {
    width: img.width,
    height: img.height,
    data: ctx.getImageData(0, 0, img.width, img.height).data,
  };
}

/** 烘焙图与空白图的差异外接框（外扩 padding）。 */
function diffBounds(
  blank: { width: number; height: number; data: Uint8ClampedArray },
  baked: { width: number; height: number; data: Uint8ClampedArray },
): Bounds | undefined {
  if (blank.width !== baked.width || blank.height !== baked.height) return undefined;
  let left = blank.width;
  let top = blank.height;
  let right = 0;
  let bottom = 0;
  for (let y = 0; y < blank.height; y += 1) {
    for (let x = 0; x < blank.width; x += 1) {
      const i = (y * blank.width + x) * 4;
      const da = Math.abs(blank.data[i + 3] - baked.data[i + 3]);
      const dr = Math.abs(blank.data[i] - baked.data[i]);
      const dg = Math.abs(blank.data[i + 1] - baked.data[i + 1]);
      const db = Math.abs(blank.data[i + 2] - baked.data[i + 2]);
      if (da <= ALPHA_DIFF && dr + dg + db <= COLOR_DIFF) continue;
      if (x < left) left = x;
      if (y < top) top = y;
      if (x + 1 > right) right = x + 1;
      if (y + 1 > bottom) bottom = y + 1;
    }
  }
  if (right === 0 || bottom === 0) return undefined;
  return {
    left: Math.max(0, left - NUMBER_PADDING),
    top: Math.max(0, top - NUMBER_PADDING),
    right: Math.min(blank.width, right + NUMBER_PADDING),
    bottom: Math.min(blank.height, bottom + NUMBER_PADDING),
  };
}

function normalize(bounds: Bounds, width: number, height: number): [number, number, number, number] {
  return [
    Number((bounds.left / width).toFixed(ROUND)),
    Number((bounds.top / height).toFixed(ROUND)),
    Number((bounds.right / width).toFixed(ROUND)),
    Number((bounds.bottom / height).toFixed(ROUND)),
  ];
}

const assets = [...new Set(Object.values(ICONS).map((icon) => icon.asset))].sort();
const byAsset = new Map<string, string[]>();
for (const [id, icon] of Object.entries(ICONS)) {
  const list = byAsset.get(icon.asset) ?? [];
  list.push(id);
  byAsset.set(icon.asset, list);
}

const result: Record<
  string,
  {
    width: number;
    height: number;
    visible: Bounds;
    hull: [number, number][];
    numberBoxes?: Record<string, [number, number, number, number]>;
    numberUnion?: [number, number, number, number];
  }
> = {};

for (const asset of assets) {
  const abs = path.join(ASSET_ROOT, asset);
  if (!fs.existsSync(abs)) {
    console.warn('missing asset', asset);
    continue;
  }
  const image = await loadPixels(asset);
  const { width, height, data } = image;
  const boundary: Point[] = [];
  let left = width;
  let top = height;
  let right = 0;
  let bottom = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] <= ALPHA_THRESHOLD) continue;
      boundary.push([x, y]);
      if (x < left) left = x;
      if (y < top) top = y;
      if (x + 1 > right) right = x + 1;
      if (y + 1 > bottom) bottom = y + 1;
    }
  }
  if (!boundary.length) {
    console.warn('fully transparent asset', asset);
    continue;
  }

  // 同一素材可能被多个图标 id 共享（例如召唤 token），取任一有 baked 清单的 id
  const numberBoxes: Record<string, [number, number, number, number]> = {};
  let union: Bounds | undefined;
  for (const id of byAsset.get(asset) ?? []) {
    const values = BAKED[id];
    if (!values) continue;
    for (const [value, bakedAsset] of Object.entries(values)) {
      const bakedAbs = path.join(ASSET_ROOT, bakedAsset);
      if (!fs.existsSync(bakedAbs)) continue;
      const baked = await loadPixels(bakedAsset);
      const diff = diffBounds(image, baked);
      if (!diff) continue;
      numberBoxes[value] = normalize(diff, width, height);
      union = union
        ? {
            left: Math.min(union.left, diff.left),
            top: Math.min(union.top, diff.top),
            right: Math.max(union.right, diff.right),
            bottom: Math.max(union.bottom, diff.bottom),
          }
        : diff;
    }
  }

  const shape: (typeof result)[string] = {
    width,
    height,
    visible: { left, top, right, bottom },
    hull: convexHull(boundary).map(([x, y]) => [
      Number((x / width).toFixed(ROUND)),
      Number((y / height).toFixed(ROUND)),
    ]),
  };
  const valueCount = Object.keys(numberBoxes).length;
  if (valueCount > 0) shape.numberBoxes = numberBoxes;
  if (union) shape.numberUnion = normalize(union, width, height);
  result[asset] = shape;

  console.log(
    asset,
    `${width}x${height}`,
    `hull ${shape.hull.length}`,
    valueCount ? `numbers ${valueCount}` : '',
  );
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify(result, null, 1)}\n`, 'utf8');
console.log(`wrote ${OUT} (${(fs.statSync(OUT).size / 1024).toFixed(1)} KB)`);
