/**
 * 将 Photoshop 烘焙好的「低级/高级部队！」图层效果（投影/外发光/斜角）裁成最终素材，
 * 并按「含图层效果」的可见外接框写回 unit-status-layout.json。
 *
 * 前置：tmp/status-low-full.png、tmp/status-high-full.png（由 Photoshop 只显示单个图层导出）。
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/crop-unit-exclaim-effects-2026-12-09.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const specs = [
  ['low', 'tmp/status-low-full.png', 'public/assets/unit/psd/status/low-exclaim.png'],
  ['high', 'tmp/status-high-full.png', 'public/assets/unit/psd/status/high-exclaim.png'],
];
const layoutPath = 'src/data/unit-status-layout.json';
const layout = JSON.parse(fs.readFileSync(layoutPath, 'utf8'));

for (const [key, input, output] of specs) {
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
  fs.writeFileSync(output, crop.toBuffer('image/png'));
  const entry = layout['cannot-recruit'][key];
  entry.asset = `unit/psd/status/${key}-exclaim.png`;
  entry.x = left;
  entry.y = top;
  entry.width = width;
  entry.height = height;
  console.log(`${key}: ${left},${top} ${width}x${height} -> ${output}`);
}
layout['cannot-recruit'].x = layout['cannot-recruit'].low.x;
layout['cannot-recruit'].y = layout['cannot-recruit'].low.y;
layout['cannot-recruit'].width = layout['cannot-recruit'].low.width;
layout['cannot-recruit'].height = layout['cannot-recruit'].low.height;
fs.writeFileSync(layoutPath, `${JSON.stringify(layout, null, 2)}\n`, 'utf8');
console.log(`写出 ${layoutPath}`);
