/**
 * 导出作者 `新基础部队.psd` 的「护甲/Armour」图层为整张 822×1122 的
 * `public/assets/unit/psd/armour.png`（1:1 画布坐标，透明底）。
 *
 * 2026-12-14：作者移动了 Armour 图层的位置，并在同一「护甲」组里放了 3 枚
 * `Resistence - Blue` 作为部队抗性的定位标准。本脚本同时打印图层框与 alpha>8 可见框，
 * 供 `src/core/cards/template.ts` 的 UNIT_ARMOUR_BOX / UNIT_RESISTANCE_LAYOUT 核对。
 * 这些图层没有 Photoshop 图层效果（已用 ag-psd 核对 effects=null），可直接用裸图层像素导出。
 *
 * 用法：
 *   node node_modules/vite-node/vite-node.mjs scripts/export-unit-armour-2026-12-14.mjs
 *   node ... scripts/export-unit-armour-2026-12-14.mjs "<psd>" "<out png>"
 */
import fs from 'node:fs';
import path from 'node:path';
import { readPsd, initializeCanvas } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';

initializeCanvas(createCanvas, undefined, (w, h) => new CanvasImageData(w, h));

const PSD = process.argv[2] ?? 'F:/dsh/MK/mk民间扩展/奥德赛/卡牌/新部队/新基础部队.psd';
const OUT = process.argv[3] ?? 'public/assets/unit/psd/armour.png';
const ALPHA_THRESHOLD = 8;

const psd = readPsd(fs.readFileSync(PSD), { skipCompositeImageData: true, skipThumbnail: true });
const wanted = [];
function walk(nodes, prefix = '') {
  for (const node of nodes ?? []) {
    const p = prefix ? `${prefix}/${node.name}` : node.name;
    if (node.children) walk(node.children, p);
    else if (p === '护甲/Armour' || p === '护甲/Resistence - Blue') wanted.push({ path: p, node });
  }
}
walk(psd.children);

const armour = wanted.find((item) => item.path === '护甲/Armour')?.node;
if (!armour?.canvas) throw new Error('PSD 里找不到「护甲/Armour」图层');
if (psd.width !== 822 || psd.height !== 1122) throw new Error(`画布不是 822×1122：${psd.width}×${psd.height}`);

const out = createCanvas(psd.width, psd.height);
out.getContext('2d').drawImage(armour.canvas, armour.left ?? 0, armour.top ?? 0);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out.toBuffer('image/png'));

function visibleBox(canvas, offsetX, offsetY) {
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let minX = canvas.width, minY = canvas.height, maxX = -1, maxY = -1;
  for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
    if (data[(y * canvas.width + x) * 4 + 3] > ALPHA_THRESHOLD) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return { x: offsetX + minX, y: offsetY + minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

const box = visibleBox(armour.canvas, armour.left ?? 0, armour.top ?? 0);
console.log(`Armour 图层：(${armour.left},${armour.top}) ${armour.canvas.width}×${armour.canvas.height}`);
console.log(`Armour 可见框 alpha>${ALPHA_THRESHOLD}：${JSON.stringify(box)} → UNIT_ARMOUR_BOX`);
for (const { node } of wanted.filter((item) => item.path === '护甲/Resistence - Blue')) {
  const b = visibleBox(node.canvas, node.left ?? 0, node.top ?? 0);
  console.log(`Resistence - Blue 图层：(${node.left},${node.top}) ${node.canvas.width}×${node.canvas.height} 可见框=${JSON.stringify(b)}`);
}
console.log(`已写出 ${OUT}`);
