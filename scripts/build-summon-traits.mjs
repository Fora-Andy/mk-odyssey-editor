/** 从作者 PSD「能力」组提取伏击、追击的完整图层及唯一摆放设定。 */
import fs from 'node:fs';
import path from 'node:path';
import { readPsd, initializeCanvas } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';

initializeCanvas(createCanvas, undefined, (w, h) => new CanvasImageData(w, h));
const PSD_PATH = 'F:/dsh/MK/mk民间扩展/奥德赛/物料/召唤六角格基底/image_已置入地形与地点.psd';
const ASSET_DIR = 'public/assets/summon/traits-psd';
const OUT_PATH = 'src/data/summon-trait-layout.json';
const TRAITS = { ambush: '伏击', pursuit: '追击 icon' };

const psd = readPsd(fs.readFileSync(PSD_PATH), { skipCompositeImageData: true, skipThumbnail: true });
const group = psd.children?.find((node) => node.name === '能力' && Array.isArray(node.children));
if (!group) throw new Error('PSD 缺少「能力」组');
fs.mkdirSync(ASSET_DIR, { recursive: true });
for (const file of fs.readdirSync(ASSET_DIR)) {
  if (file.toLowerCase().endsWith('.png')) fs.unlinkSync(path.join(ASSET_DIR, file));
}

const traits = {};
for (const [id, layerName] of Object.entries(TRAITS)) {
  const sourceLayer = `能力/${layerName}`;
  const layer = group.children.find((node) => node.name === layerName);
  if (!layer) throw new Error(`缺少 ${sourceLayer}`);
  if (!layer.canvas) throw new Error(`${sourceLayer} 没有可读取的完整像素`);
  const { left, top, right, bottom } = layer;
  if ([left, top, right, bottom].some((value) => value === undefined)) throw new Error(`${sourceLayer} 没有完整边界`);
  const width = right - left;
  const height = bottom - top;
  if (width <= 0 || height <= 0 || layer.canvas.width !== width || layer.canvas.height !== height) {
    throw new Error(`${sourceLayer} 的边界与像素尺寸不一致`);
  }
  const transform = layer.placedLayer?.transform;
  if (transform && (Math.abs(transform[1] - transform[3]) > 1e-6 || Math.abs(transform[0] - transform[6]) > 1e-6)) {
    throw new Error(`${sourceLayer} 带有非预期旋转，不能按 0° 处理`);
  }
  const asset = `summon/traits-psd/${id}.png`;
  fs.writeFileSync(path.join(ASSET_DIR, `${id}.png`), layer.canvas.toBuffer('image/png'));
  traits[id] = {
    asset,
    x: left + width / 2,
    y: top + height / 2,
    width,
    height,
    scale: 1,
    rotate: 0,
    sourceLayer,
  };
  console.log(`${sourceLayer} → ${width}×${height} @ (${traits[id].x}, ${traits[id].y})，1:1、0°`);
}

const payload = {
  $comment: '地点特性直接采用作者 PSD「能力」组的完整图层像素、原始尺寸与中心坐标；禁止程序缩放、改位置或额外旋转。',
  source: path.basename(PSD_PATH),
  canvas: { width: psd.width, height: psd.height, dpi: 300 },
  generatedAt: new Date().toISOString(),
  traits,
};
fs.writeFileSync(OUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
console.log(`写入 ${OUT_PATH}`);
