/**
 * 2026-12-14 部队特殊标记「魔力招募」：从作者 `新基础部队.psd` 的智能对象导出 5 张组合图。
 *
 * 智能对象「魔力招募」（嵌入 PSB `Mana Tokens - Red.psb`，112×111，放在主 PSD 的 135,59）里：
 *   - 必有元素：`图层 1`、`复古金银卷云圆环装饰框`
 *   - 5 个可替换图素：`Mana Tokens - Red/White/Green/Blue/All Mana`
 * 按作者智能对象里的原始从底到顶顺序，把「图层 1 → 选中的魔力图层 → 装饰框」合成为 5 张 PNG：
 *   - public/assets/unit/psd/status/mana-recruit-{red,white,green,blue,all}.png
 *   - 同时把 5 个标记的固定位置写入 src/data/unit-status-layout.json（合并保留旧标记）。
 *
 * 这些层没有 Photoshop 图层效果（effects 为空），可直接用 ag-psd 的图层像素合成。
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/build-unit-mana-recruit-markers-2026-12-14.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { initializeCanvas, readPsd } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';

initializeCanvas(createCanvas, (w, h) => new CanvasImageData(w, h));

const PSD_PATH = String.raw`F:\dsh\MK\mk民间扩展\奥德赛\卡牌\新部队\新基础部队.psd`;
const SMART_LAYER_NAME = '魔力招募';
const REQUIRED_LAYERS = ['图层 1', '复古金银卷云圆环装饰框'];
const OUT_DIR = path.join('public', 'assets', 'unit', 'psd', 'status');
const LAYOUT_PATH = path.join('src', 'data', 'unit-status-layout.json');

const TOKENS = [
  { id: 'mana-recruit-red', layer: 'Mana Tokens - Red', file: 'mana-recruit-red.png' },
  { id: 'mana-recruit-white', layer: 'Mana Tokens - White', file: 'mana-recruit-white.png' },
  { id: 'mana-recruit-green', layer: 'Mana Tokens - Green', file: 'mana-recruit-green.png' },
  { id: 'mana-recruit-blue', layer: 'Mana Tokens - Blue', file: 'mana-recruit-blue.png' },
  { id: 'mana-recruit-gold', layer: 'Mana Tokens - Gold', file: 'mana-recruit-gold.png' },
  { id: 'mana-recruit-black', layer: 'Mana Tokens - Black', file: 'mana-recruit-black.png' },
  { id: 'mana-recruit-all', layer: 'Mana Tokens - All Mana', file: 'mana-recruit-all.png' },
];

function alphaBounds(canvas) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    if (data[(y * width + x) * 4 + 3] === 0) continue;
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  if (right < left || bottom < top) return undefined;
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

const mainPsd = readPsd(fs.readFileSync(PSD_PATH), {
  skipCompositeImageData: true,
  skipThumbnail: true,
  skipLayerImageData: true,
});
const smart = mainPsd.children?.find((node) => node.name === SMART_LAYER_NAME);
if (!smart?.placedLayer) {
  console.error(`找不到智能对象「${SMART_LAYER_NAME}」`);
  process.exit(1);
}
const linked = mainPsd.linkedFiles?.find((file) => file.id === smart.placedLayer.id);
if (!linked?.data) {
  console.error(`智能对象「${SMART_LAYER_NAME}」找不到嵌入文件（id=${smart.placedLayer.id}）`);
  process.exit(1);
}
const embedded = readPsd(Buffer.from(linked.data), {
  skipCompositeImageData: true,
  skipThumbnail: true,
});
const layerByName = new Map((embedded.children ?? []).map((layer) => [layer.name, layer]));
for (const name of REQUIRED_LAYERS) {
  const layer = layerByName.get(name);
  if (!layer?.canvas) {
    console.error(`嵌入 PSB 缺少必有图层「${name}」`);
    process.exit(1);
  }
  // 作者在调试新魔力时可能把`图层 1`隐藏；本导出按最初约定，必有图层始终纳入合成。
  if (layer.hidden) console.log(`必有图层「${name}」在智能对象中为隐藏状态，仍强制纳入合成。`);
}
for (const token of TOKENS) {
  if (!layerByName.get(token.layer)?.canvas) {
    console.error(`嵌入 PSB 缺少图层「${token.layer}」`);
    process.exit(1);
  }
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const layout = JSON.parse(fs.readFileSync(LAYOUT_PATH, 'utf8'));
const layerNames = new Set([...REQUIRED_LAYERS, ...TOKENS.map((token) => token.layer)]);
// 合成图坐标 = 智能对象在主 PSD 的位置 + 嵌入文件的图层局部坐标。
const offsetX = smart.left ?? 0;
const offsetY = smart.top ?? 0;

for (const token of TOKENS) {
  // 按嵌入 PSB 的 children 顺序（从底到顶）绘制，只保留必有图层与本次选中的魔力图层。
  const canvas = createCanvas(embedded.width, embedded.height);
  const ctx = canvas.getContext('2d');
  for (const layer of embedded.children ?? []) {
    if (!layerNames.has(layer.name)) continue;
    if (layer.name === token.layer || REQUIRED_LAYERS.includes(layer.name)) {
      ctx.drawImage(layer.canvas, layer.left ?? 0, layer.top ?? 0);
    }
  }
  const bounds = alphaBounds(canvas);
  if (!bounds) {
    console.error(`${token.id} 合成结果为空`);
    process.exit(1);
  }
  const cropped = createCanvas(bounds.width, bounds.height);
  cropped.getContext('2d').drawImage(canvas, bounds.x, bounds.y, bounds.width, bounds.height, 0, 0, bounds.width, bounds.height);
  fs.writeFileSync(path.join(OUT_DIR, token.file), cropped.toBuffer('image/png'));
  layout[token.id] = {
    asset: `unit/psd/status/${token.file}`,
    x: offsetX + bounds.x,
    y: offsetY + bounds.y,
    width: bounds.width,
    height: bounds.height,
  };
  console.log(`${token.id}: ${token.layer} → (${offsetX + bounds.x},${offsetY + bounds.y}) ${bounds.width}×${bounds.height}`);
}

fs.writeFileSync(LAYOUT_PATH, `${JSON.stringify(layout, null, 2)}\n`, 'utf8');
console.log(`已写出 ${TOKENS.length} 张 PNG 到 ${OUT_DIR}，并更新 ${LAYOUT_PATH}`);
