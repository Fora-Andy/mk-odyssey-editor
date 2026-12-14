/** 从现有图标素材生成 64×64 alpha 覆盖率表；不修改任何原始图片。 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { ICONS } from '../src/core/icons';
import { encodeAlphaRle } from '../src/core/alpha-rle';

const SIZE = 64;
const ROOT = path.resolve('.');
const result: Record<string, { size: number; rle: string }> = {};
for (const asset of new Set(Object.values(ICONS).map((icon) => icon.asset))) {
  const image = await loadImage(path.join(ROOT, 'public/assets', asset));
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.drawImage(image, 0, 0, SIZE, SIZE);
  const pixels = ctx.getImageData(0, 0, SIZE, SIZE).data;
  const alpha = new Uint8Array(SIZE * SIZE);
  for (let i = 0; i < alpha.length; i++) alpha[i] = pixels[i * 4 + 3];
  result[asset] = { size: SIZE, rle: encodeAlphaRle(alpha) };
}
const output = path.join(ROOT, 'src/data/icon-alpha.json');
fs.writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`);
console.log(`已生成 ${path.relative(ROOT, output)}：${Object.keys(result).length} 种图标素材，${fs.statSync(output).size} bytes`);
