/**
 * 将 Photoshop 烘焙的影响力价格数字（含浮雕/投影/外发光）按 alpha 裁成素材，
 * 并按含效果边界重写位置表。
 *
 * 前置：tmp/price-baked/{single,tens,units}-<n>.png（由 Photoshop 单层导出）。
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/crop-unit-price-effects-2026-12-11.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const OUT = 'public/assets/unit/psd/price';
const LAYOUT = 'src/data/unit-price-layout.json';
const layout = JSON.parse(fs.readFileSync(LAYOUT, 'utf8'));
let count = 0;
for (const part of ['single', 'tens', 'units']) {
  const digits = Object.keys(layout[part]);
  for (const digit of digits) {
    const input = `tmp/price-baked/${part}-${digit}.png`;
    if (!fs.existsSync(input)) throw new Error(`缺少烘焙图：${input}`);
    const img = await loadImage(input);
    const canvas = createCanvas(img.width, img.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, img.width, img.height).data;
    let left = img.width;
    let top = img.height;
    let right = -1;
    let bottom = -1;
    for (let y = 0; y < img.height; y += 1) {
      for (let x = 0; x < img.width; x += 1) {
        if (data[(y * img.width + x) * 4 + 3] === 0) continue;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
    if (right < left || bottom < top) throw new Error(`${input} 没有可见像素`);
    const width = right - left + 1;
    const height = bottom - top + 1;
    const crop = createCanvas(width, height);
    crop.getContext('2d').drawImage(canvas, left, top, width, height, 0, 0, width, height);
    fs.writeFileSync(path.join(OUT, `${part}-${digit}.png`), crop.toBuffer('image/png'));
    layout[part][digit] = { x: left, y: top, width, height };
    count += 1;
    console.log(`${part}-${digit}: ${left},${top} ${width}x${height}`);
  }
}
fs.writeFileSync(LAYOUT, `${JSON.stringify(layout, null, 2)}\n`, 'utf8');
console.log(`替换 ${count} 张价格数字并更新 ${LAYOUT}`);
