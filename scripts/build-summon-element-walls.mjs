/**
 * 从作者最终 PSD 提取冰 / 火 / 风墙的四边独立图层。
 *
 * 每张墙都按 PSD 原始像素与 left/top 坐标 1:1 使用，不旋转换向、不重新缩放。
 * 输出：public/assets/summon/walls/elemental/*.png + src/data/summon-element-wall-layout.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { readPsd, initializeCanvas } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';

initializeCanvas(createCanvas, undefined, (w, h) => new CanvasImageData(w, h));

const PSD_PATH = 'F:/dsh/MK/mk民间扩展/奥德赛/物料/召唤六角格基底/image_已置入地形与地点.psd';
const ASSET_DIR = 'public/assets/summon/walls/elemental';
const OUT_PATH = 'src/data/summon-element-wall-layout.json';
const WALL_IDS = { 冰: 'ice', 火: 'fire', 风: 'wind' };
const GROUP_EDGES = {
  左右墙: { 右: 0, 左: 3 },
  下侧墙: { 右: 1, 左: 2 },
};
const EDGE_NAMES = ['right', 'lower-right', 'lower-left', 'left'];

const psd = readPsd(fs.readFileSync(PSD_PATH), { skipCompositeImageData: true, skipThumbnail: true });
const walls = Object.fromEntries(Object.values(WALL_IDS).map((id) => [id, {}]));
const entries = [];

fs.mkdirSync(ASSET_DIR, { recursive: true });
for (const file of fs.readdirSync(ASSET_DIR)) {
  if (file.toLowerCase().endsWith('.png')) fs.unlinkSync(path.join(ASSET_DIR, file));
}

for (const [groupName, sideEdges] of Object.entries(GROUP_EDGES)) {
  const group = psd.children?.find((node) => node.name === groupName && Array.isArray(node.children));
  if (!group) throw new Error(`PSD 缺少「${groupName}」组`);
  for (const layer of group.children) {
    const side = layer.name?.slice(-1);
    const wallId = WALL_IDS[layer.name?.slice(0, -1)];
    const edge = sideEdges[side];
    if (!wallId || edge === undefined) throw new Error(`无法识别墙图层：${groupName}/${layer.name}`);
    if (!layer.canvas) throw new Error(`墙图层没有像素：${groupName}/${layer.name}`);
    const { left, top, right, bottom } = layer;
    if ([left, top, right, bottom].some((value) => value === undefined)) {
      throw new Error(`墙图层没有完整边界：${groupName}/${layer.name}`);
    }
    const width = right - left;
    const height = bottom - top;
    if (width <= 0 || height <= 0 || layer.canvas.width !== width || layer.canvas.height !== height) {
      throw new Error(`墙图层边界与像素尺寸不一致：${groupName}/${layer.name}`);
    }
    if (walls[wallId][edge]) throw new Error(`墙方向重复：${wallId}/edge ${edge}`);

    const filename = `${wallId}-${EDGE_NAMES[edge]}.png`;
    fs.writeFileSync(path.join(ASSET_DIR, filename), layer.canvas.toBuffer('image/png'));
    const placement = {
      asset: `summon/walls/elemental/${filename}`,
      x: left + width / 2,
      y: top + height / 2,
      width,
      height,
      scale: 1,
      rotate: 0,
      sourceLayer: `${groupName}/${layer.name}`,
    };
    walls[wallId][edge] = placement;
    entries.push({ wallId, edge, ...placement });
  }
}

const missing = [];
for (const wallId of Object.values(WALL_IDS)) {
  for (const edge of [0, 1, 2, 3]) if (!walls[wallId][edge]) missing.push(`${wallId}/edge ${edge}`);
}
if (missing.length || entries.length !== 12) throw new Error(`元素墙不完整：${missing.join('、')}`);

const payload = {
  $comment: '冰/火/风墙：作者 PSD 四边独立图层原样导出。x/y 为图层中心；scale 恒为 1，rotate 恒为 0；不得重新缩放或旋转换向。',
  source: path.basename(PSD_PATH),
  canvas: { width: psd.width, height: psd.height, dpi: 300 },
  generatedAt: new Date().toISOString(),
  walls,
};
fs.writeFileSync(OUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

console.log(`PSD ${PSD_PATH}`);
console.log(`导出 ${entries.length} 张元素墙，写入 ${OUT_PATH}`);
for (const entry of entries) {
  console.log(`${entry.sourceLayer.padEnd(12)} → edge=${entry.edge} ${entry.width}×${entry.height} @ (${entry.x}, ${entry.y}) 1:1`);
}
