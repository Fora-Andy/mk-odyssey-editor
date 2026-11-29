/**
 * 2026-11-29 宗派标记更新：把作者新图（紧裁切、带阴影）放回旧派系图标的可见占位，
 * 保持底部派系/声誉伴生布局的尺寸与锚点不变。
 *
 * 旧图（备份）的可见框：
 *   sect_element  256×256 可见 109×134 @ (74,56)
 *   sect_dark     256×256 可见 132×147 @ (65,61)
 *   sect_council  256×171 可见 162×117 @ (50,28)  ← 旧图其实是 ?，新的虚空议会复用这个占位
 * 新增：
 *   sect_apocalypse 复用 element 占位
 *   sect_unknown    复用 council 占位（?）
 *
 * 用法：npx vite-node scripts/build-sect-icons-2026-11-29.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const ROOT = path.resolve('.');
const SRC = 'F:/dsh/MK/mk民间扩展/奥德赛/物料/宗派标记';
const OUT = path.join(ROOT, 'public/assets/enemy/icons');

type Spec = {
  src: string;
  out: string;
  canvas: [number, number];
  box: { x: number; y: number; width: number; height: number };
};

const SPECS: Spec[] = [
  { src: '元素之力.png', out: 'sect_element.png', canvas: [256, 256], box: { x: 74, y: 56, width: 109, height: 134 } },
  { src: '黑暗远征军.png', out: 'sect_dark.png', canvas: [256, 256], box: { x: 65, y: 61, width: 132, height: 147 } },
  { src: '虚空议会.png', out: 'sect_council.png', canvas: [256, 171], box: { x: 50, y: 28, width: 162, height: 117 } },
  { src: '天启.png', out: 'sect_apocalypse.png', canvas: [256, 256], box: { x: 74, y: 56, width: 109, height: 134 } },
  { src: '？.png', out: 'sect_unknown.png', canvas: [256, 171], box: { x: 50, y: 28, width: 162, height: 117 } },
];

function visibleBounds(img: { width: number; height: number }, data: Uint8ClampedArray) {
  let minX = img.width;
  let minY = img.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < img.height; y += 1) {
    for (let x = 0; x < img.width; x += 1) {
      if (data[(y * img.width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) throw new Error('empty source image');
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

for (const spec of SPECS) {
  const img = await loadImage(path.join(SRC, spec.src));
  const source = createCanvas(img.width, img.height);
  const sourceCtx = source.getContext('2d');
  sourceCtx.drawImage(img, 0, 0);
  const data = sourceCtx.getImageData(0, 0, img.width, img.height).data;
  const visible = visibleBounds(img, data);

  const canvas = createCanvas(spec.canvas[0], spec.canvas[1]);
  const ctx = canvas.getContext('2d');
  const scale = Math.min(spec.box.width / visible.width, spec.box.height / visible.height);
  const width = visible.width * scale;
  const height = visible.height * scale;
  const x = spec.box.x + (spec.box.width - width) / 2;
  const y = spec.box.y + (spec.box.height - height) / 2;
  ctx.drawImage(img, visible.x, visible.y, visible.width, visible.height, x, y, width, height);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, spec.out), canvas.toBuffer('image/png'));
  console.log(`${spec.out}: ${spec.canvas.join('×')} visible box ${spec.box.x},${spec.box.y},${spec.box.width},${spec.box.height}`);
}

console.log('sect icons rebuilt');
