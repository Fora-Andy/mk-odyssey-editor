/**
 * 2026-11-29 新守卫图标（只生成无数字盾牌）。
 *
 * 来源：08火焰蜘蛛.psd 的「守卫」图层（Photoshop 导出为 source/guard_08_layer.png）。
 * 该层带数字 1；先清掉 1 得到无数字盾牌，作为 `public/assets/enemy/icons/def_guard.png`。
 *
 * 2026-12-10 用户验收：此脚本当年另外烘焙的 `enemy/baked/def.guard/*.png` 是**错误的旧守卫**
 * （黄边盾 + 灰渐变数字），已在运行时彻底删除；守卫数字改回 `ICONS['def.guard'].number`
 * 的代码绘制（白字 + 黑描边/阴影）。本脚本现在只负责无数字盾牌，不再生成烘焙图。
 *
 * 用法：npx vite-node scripts/build-guard-baked-2026-11-29.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const ROOT = path.resolve('.');
const SOURCE = path.join(ROOT, 'public/assets/enemy/source/guard_08_layer.png');
const ICON_OUT = path.join(ROOT, 'public/assets/enemy/icons/def_guard.png');

function visibleBounds(data: Uint8ClampedArray, width: number, height: number) {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

function scaleCanvas(source: any, width: number, height: number) {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, source.width, source.height, 0, 0, width, height);
  return { canvas, ctx };
}

const sourceImage = await loadImage(SOURCE);
const sourceCanvas = createCanvas(sourceImage.width, sourceImage.height);
const sourceCtx = sourceCanvas.getContext('2d');
sourceCtx.drawImage(sourceImage, 0, 0);
const sourceData = sourceCtx.getImageData(0, 0, sourceImage.width, sourceImage.height).data;
const visible = visibleBounds(sourceData, sourceImage.width, sourceImage.height);
const crop = createCanvas(visible.width, visible.height);
crop.getContext('2d').drawImage(
  sourceCanvas,
  visible.x,
  visible.y,
  visible.width,
  visible.height,
  0,
  0,
  visible.width,
  visible.height,
);
const cropCtx = crop.getContext('2d');

// 去掉旧数字：重绘盾牌内部（保留银色边框/外轮廓），深灰渐变；再在 4× 时轻微柔化边界。
const clean = createCanvas(crop.width, crop.height);
const cleanCtx = clean.getContext('2d');
cleanCtx.drawImage(crop, 0, 0);
const cleanImage = cleanCtx.getImageData(0, 0, clean.width, clean.height);
const cleanData = cleanImage.data;
const interior = new Uint8Array(clean.width * clean.height);
for (let y = 0; y < clean.height; y += 1) {
  for (let x = 0; x < clean.width; x += 1) {
    let inside = true;
    for (let dy = -2; dy <= 2 && inside; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= clean.width || ny >= clean.height || cleanData[(ny * clean.width + nx) * 4 + 3] < 128) {
          inside = false;
          break;
        }
      }
    }
    if (inside) interior[y * clean.width + x] = 1;
  }
}
for (let y = 0; y < clean.height; y += 1) {
  for (let x = 0; x < clean.width; x += 1) {
    if (!interior[y * clean.width + x]) continue;
    const i = (y * clean.width + x) * 4;
    const t = y / (clean.height - 1);
    const shade = Math.round(0x4a - 0x2d * t);
    cleanData[i] = shade;
    cleanData[i + 1] = shade;
    cleanData[i + 2] = shade;
    cleanData[i + 3] = 255;
  }
}
cleanCtx.putImageData(cleanImage, 0, 0);

fs.mkdirSync(path.dirname(ICON_OUT), { recursive: true });
fs.writeFileSync(ICON_OUT, clean.toBuffer('image/png'));
fs.writeFileSync(path.join(ROOT, 'tmp/guard_clean_preview.png'), scaleCanvas(clean, 104, 124).canvas.toBuffer('image/png'));

console.log('guard icon written (baked guard removed 2026-12-10)');
