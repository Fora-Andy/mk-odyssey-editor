/**
 * 2026-11-29 新守卫烘焙。
 *
 * 来源：08火焰蜘蛛.psd 的「守卫」图层（Photoshop 导出为 source/guard_08_layer.png）。
 * 该层带数字 1；先清掉 1 得到无数字盾牌，再按原数字风格烘焙 1–9、-1…-9。
 * 负数使用点燃护甲的红色 #FB493B。
 *
 * 用法：npx vite-node scripts/build-guard-baked-2026-11-29.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';

const ROOT = path.resolve('.');
const SOURCE = path.join(ROOT, 'public/assets/enemy/source/guard_08_layer.png');
const ICON_OUT = path.join(ROOT, 'public/assets/enemy/icons/def_guard.png');
const BAKED_OUT = path.join(ROOT, 'public/assets/enemy/baked/def.guard');
const SCALE = 4;
const IGNITE_RED = '#FB493B';
GlobalFonts.registerFromPath('C:/Windows/Fonts/arialbd.ttf', 'Arial Black');
GlobalFonts.registerFromPath('C:/Windows/Fonts/ariblk.ttf', 'Arial Black');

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

function numberBounds(data: Uint8ClampedArray, width: number, height: number) {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 8; y < height - 8; y += 1) {
    for (let x = 8; x < width - 8; x += 1) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < 200) continue;
      const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      if (lum > 120) {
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

function drawNumber(ctx: CanvasRenderingContext2D, value: number) {
  const text = String(Math.abs(value));
  const cx = 104;
  const cy = 106;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '166px "Arial Black", "Arial", sans-serif';
  if (value > 0) {
    const gradient = ctx.createLinearGradient(0, cy - 60, 0, cy + 60);
    gradient.addColorStop(0, '#f7f7f7');
    gradient.addColorStop(0.55, '#e4e4e4');
    gradient.addColorStop(1, '#b9b9b9');
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 3;
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#272727';
    ctx.strokeText(text, cx, cy);
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = gradient;
    ctx.fillText(text, cx, cy);
  } else {
    ctx.fillStyle = IGNITE_RED;
    ctx.fillText(text, cx, cy);
  }
  ctx.restore();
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
const originalData = cropCtx.getImageData(0, 0, crop.width, crop.height).data;
const number = numberBounds(originalData, crop.width, crop.height);
console.log({ visible, number });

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
// 4× 无数字盾牌（供烘焙数字）
const cleanLarge = scaleCanvas(clean, visible.width * SCALE, visible.height * SCALE);
const originalLarge = scaleCanvas(crop, visible.width * SCALE, visible.height * SCALE);
const softClean = createCanvas(cleanLarge.canvas.width, cleanLarge.canvas.height);
const softCtx = softClean.getContext('2d');
softCtx.filter = 'blur(1.1px)';
softCtx.drawImage(cleanLarge.canvas, 0, 0);
softCtx.filter = 'none';
fs.mkdirSync(BAKED_OUT, { recursive: true });

for (let value = -9; value <= 9; value += 1) {
  if (value === 0) continue;
  const base = { canvas: softClean, ctx: softCtx };
  const target = createCanvas(cleanLarge.canvas.width, cleanLarge.canvas.height);
  const ctx = target.getContext('2d');
  ctx.drawImage(base.canvas, 0, 0);
  drawNumber(ctx, value);
  const file = path.join(BAKED_OUT, `${value}.png`);
  fs.writeFileSync(file, target.toBuffer('image/png'));
}

// 数字 1 的原图保留为 1 的烘焙；无数字盾牌替换 fallback 图标。
fs.writeFileSync(ICON_OUT, clean.toBuffer('image/png'));
fs.writeFileSync(path.join(ROOT, 'tmp/guard_clean_preview.png'), scaleCanvas(clean, 104, 124).canvas.toBuffer('image/png'));

console.log('guard baked written');
