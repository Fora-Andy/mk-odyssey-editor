/**
 * 从作者 PSD「地形」组提取 8 种地形的完整图层与唯一摆放设定。
 *
 * 作者 2026-12-04 指定：`image_已置入地形.psd` 的「地形（源PSD顺时针30°）」组为准。
 * 组内 8 个图层都是整块六角地形（点顶，600×690 左右），其中「森林」「湖」是智能对象；
 * 智能对象同样读取 `layer.canvas`（已按 placedLayer.transform 光栅化），并校验 transform
 * 没有旋转、包围盒与图层边界一致。
 *
 * 输出：
 *   public/assets/summon/terrain-psd/<id>.png   图层完整画布原样导出（不裁 alpha）
 *   src/data/summon-terrain-layout.json         每种地形的中心坐标、尺寸、scale=1、rotate=0
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/build-summon-terrains.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { readPsd, initializeCanvas } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';

initializeCanvas(createCanvas, undefined, (w, h) => new CanvasImageData(w, h));

const PSD_PATH = 'F:/dsh/MK/mk民间扩展/奥德赛/物料/召唤六角格基底/image_已置入地形.psd';
const ASSET_DIR = 'public/assets/summon/terrain-psd';
const OUT_PATH = 'src/data/summon-terrain-layout.json';
/** 编辑器的地形 id → PSD 图层名 */
const TERRAINS = {
  plain: '平原',
  forest: '森林',
  hills: '丘陵',
  mountain: '山脉',
  lake: '湖',
  desert: '沙漠',
  waste: '废土',
  swamp: '沼泽',
};
/** 出血六边形在设计画布里的范围（604×690，中心 302,345）：地形图层必须盖住它 */
const BLEED_HEX = { left: 4, top: 4, right: 600, bottom: 686 };

const psd = readPsd(fs.readFileSync(PSD_PATH), { skipCompositeImageData: true, skipThumbnail: true });
const group = psd.children?.find((node) => node.name?.includes('地形') && Array.isArray(node.children));
if (!group) throw new Error('PSD 缺少「地形」组');
if (group.children.length !== Object.keys(TERRAINS).length) {
  throw new Error(`地形组图层数 ${group.children.length}，期望 ${Object.keys(TERRAINS).length}`);
}
if (psd.width !== 604 || psd.height !== 690) throw new Error(`PSD 画布 ${psd.width}×${psd.height}，期望 604×690`);

fs.mkdirSync(ASSET_DIR, { recursive: true });
for (const file of fs.readdirSync(ASSET_DIR)) {
  if (file.toLowerCase().endsWith('.png')) fs.unlinkSync(path.join(ASSET_DIR, file));
}

const terrains = {};
for (const [id, layerName] of Object.entries(TERRAINS)) {
  const sourceLayer = `${group.name}/${layerName}`;
  const layer = group.children.find((node) => node.name === layerName);
  if (!layer) throw new Error(`缺少 ${sourceLayer}`);
  if (!layer.canvas) throw new Error(`${sourceLayer} 没有可读取的完整像素（智能对象请确认已光栅化）`);
  const { left, top, right, bottom } = layer;
  if ([left, top, right, bottom].some((value) => value === undefined)) throw new Error(`${sourceLayer} 没有完整边界`);
  const width = right - left;
  const height = bottom - top;
  if (width <= 0 || height <= 0 || layer.canvas.width !== width || layer.canvas.height !== height) {
    throw new Error(`${sourceLayer} 的边界与像素尺寸不一致（图层 ${width}×${height}，像素 ${layer.canvas.width}×${layer.canvas.height}）`);
  }
  if (left > BLEED_HEX.left || top > BLEED_HEX.top || right < BLEED_HEX.right || bottom < BLEED_HEX.bottom) {
    throw new Error(`${sourceLayer} 没有盖住出血六边形（${left},${top},${right},${bottom}）`);
  }

  // 智能对象：transform 必须是轴对齐矩形，且包围盒等于图层边界（否则光栅化结果和摆放对不上）
  const transform = layer.placedLayer?.transform;
  if (transform) {
    const xs = transform.filter((_, index) => index % 2 === 0);
    const ys = transform.filter((_, index) => index % 2 === 1);
    const box = { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
    const same = (a, b) => Math.abs(a - b) <= 0.5;
    const aligned = same(box.left, box.right) === false && same(box.top, box.bottom) === false;
    if (!aligned || !same(box.left, left) || !same(box.top, top) || !same(box.right, right) || !same(box.bottom, bottom)) {
      throw new Error(`${sourceLayer} 的智能对象 transform 与图层边界不一致：${JSON.stringify(box)} vs (${left},${top},${right},${bottom})`);
    }
  }

  const asset = `summon/terrain-psd/${id}.png`;
  fs.writeFileSync(path.join(ASSET_DIR, `${id}.png`), layer.canvas.toBuffer('image/png'));
  terrains[id] = {
    asset,
    x: left + width / 2,
    y: top + height / 2,
    width,
    height,
    scale: 1,
    rotate: 0,
    sourceLayer,
    ...(transform ? { smartObject: true } : {}),
  };
  console.log(
    `${sourceLayer} → ${width}×${height} @ (${terrains[id].x}, ${terrains[id].y})，1:1、0°${transform ? '，智能对象' : ''}`,
  );
}

const payload = {
  $comment:
    '地形直接采用作者 PSD「地形」组（image_已置入地形.psd）的完整图层像素、原始尺寸与中心坐标；禁止程序缩放、改位置或额外旋转。渲染时按出血六边形裁剪。',
  source: path.basename(PSD_PATH),
  canvas: { width: psd.width, height: psd.height, dpi: 300 },
  group: group.name,
  generatedAt: new Date().toISOString(),
  terrains,
};
fs.writeFileSync(OUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
console.log(`写入 ${OUT_PATH}`);
