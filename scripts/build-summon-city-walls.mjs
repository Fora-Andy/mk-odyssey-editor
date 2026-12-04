/**
 * 从作者最终 PSD 提取四边城墙智能对象的合成像素。
 * 不读取或猜测智能对象内部零件，不重画、不缩放、不旋转；保留 PSD 给出的完整合成效果。
 */
import fs from 'node:fs';
import path from 'node:path';
import { readPsd, initializeCanvas } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';

initializeCanvas(createCanvas, undefined, (w, h) => new CanvasImageData(w, h));
const PSD_PATH = 'F:/dsh/MK/mk民间扩展/奥德赛/物料/召唤六角格基底/image_已置入地形与地点.psd';
const ASSET_DIR = 'public/assets/summon/walls/city';
const OUT_PATH = 'src/data/summon-city-wall-layout.json';
const GROUPS = { 左右墙: { 右: 0, 左: 3 }, 下侧墙: { 右: 1, 左: 2 } };
const EDGE_NAMES = ['right', 'lower-right', 'lower-left', 'left'];

const psd = readPsd(fs.readFileSync(PSD_PATH), { skipCompositeImageData: true, skipThumbnail: true });
const placements = {};
const entries = [];
fs.mkdirSync(ASSET_DIR, { recursive: true });
for (const file of fs.readdirSync(ASSET_DIR)) {
  if (file.toLowerCase().endsWith('.png')) fs.unlinkSync(path.join(ASSET_DIR, file));
}

for (const [groupName, sides] of Object.entries(GROUPS)) {
  const group = psd.children?.find((node) => node.name === groupName && Array.isArray(node.children));
  if (!group) throw new Error(`PSD 缺少「${groupName}」组`);
  for (const [side, edge] of Object.entries(sides)) {
    const sourceLayer = `${groupName}/城墙${side}`;
    const layer = group.children.find((node) => node.name === `城墙${side}`);
    if (!layer) throw new Error(`缺少 ${sourceLayer}`);
    if (layer.children) throw new Error(`${sourceLayer} 应为已合成智能对象，不应按普通组猜测拼装`);
    if (!layer.canvas) throw new Error(`${sourceLayer} 没有可读取的合成像素`);
    const { left, top, right, bottom } = layer;
    if ([left, top, right, bottom].some((value) => value === undefined)) throw new Error(`${sourceLayer} 没有完整边界`);
    const width = right - left;
    const height = bottom - top;
    if (width <= 0 || height <= 0 || layer.canvas.width !== width || layer.canvas.height !== height) {
      throw new Error(`${sourceLayer} 的边界与合成像素尺寸不一致`);
    }
    const filename = `wall-${EDGE_NAMES[edge]}.png`;
    fs.writeFileSync(path.join(ASSET_DIR, filename), layer.canvas.toBuffer('image/png'));
    const placement = {
      asset: `summon/walls/city/${filename}`,
      x: left + width / 2,
      y: top + height / 2,
      width,
      height,
      scale: 1,
      rotate: 0,
      sourceLayer,
    };
    placements[edge] = placement;
    entries.push({ edge, ...placement });
  }
}

for (const edge of [0, 1, 2, 3]) if (!placements[edge]) throw new Error(`城墙方向不完整：edge ${edge}`);
const payload = {
  $comment: '四边城墙智能对象的 PSD 合成像素原样导出。x/y 为图层中心；scale=1，rotate=0；禁止再使用旧城墙的旋转、镜像和缩放规则。',
  source: path.basename(PSD_PATH),
  canvas: { width: psd.width, height: psd.height, dpi: 300 },
  generatedAt: new Date().toISOString(),
  placements,
};
fs.writeFileSync(OUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
console.log(`导出 ${entries.length} 张城墙智能对象合成图，写入 ${OUT_PATH}`);
for (const entry of entries) console.log(`${entry.sourceLayer.padEnd(12)} → edge=${entry.edge} ${entry.width}×${entry.height} @ (${entry.x}, ${entry.y}) 1:1`);
