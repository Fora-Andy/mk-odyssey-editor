/**
 * 把敌人「烘焙贴图」里过大的素材降采样到合理尺寸。
 *
 * 背景：`enemy/baked/attack.poison/*.png` 是 4178×4500 的巨型 PNG（每张 9.4MB，共 94MB），
 * 但实际绘制尺寸只有 ~120–400px（设计画布 461，出血页里每个 token ~500px），
 * 保留 4178px 纯属浪费带宽 —— 首次打开编辑器要拉 160MB。
 *
 * 规则：最长边超过 `MAX_EDGE`（默认 900，约等于最大绘制尺寸的 2 倍余量）才缩放，
 * 其余小图原样跳过。缩放用高质量重采样，保持宽高比，覆盖原文件。
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/shrink-baked-2026-11-30.ts
 *      加 --dry 只看会改哪些，不写文件。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const ROOT = path.resolve('.');
const BAKED_DIR = path.join(ROOT, 'public/assets/enemy/baked');
const MAX_EDGE = 900;
const DRY = process.argv.includes('--dry');

const report: { file: string; from: string; to: string; kbBefore: number; kbAfter: number }[] = [];
let saved = 0;

function* walk(dir: string): Generator<string> {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (/\.png$/i.test(entry.name)) yield full;
  }
}

for (const file of walk(BAKED_DIR)) {
  const before = fs.statSync(file).size;
  const image = await loadImage(file);
  const longest = Math.max(image.width, image.height);
  if (longest <= MAX_EDGE) continue;

  const scale = MAX_EDGE / longest;
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, width, height);
  const buffer = canvas.toBuffer('image/png');

  if (!DRY) fs.writeFileSync(file, buffer);
  saved += before - buffer.length;
  report.push({
    file: path.relative(ROOT, file),
    from: `${image.width}x${image.height}`,
    to: `${width}x${height}`,
    kbBefore: Math.round(before / 1024),
    kbAfter: Math.round(buffer.length / 1024),
  });
}

console.log(
  JSON.stringify(
    {
      dryRun: DRY,
      maxEdge: MAX_EDGE,
      changed: report.length,
      savedMB: Number((saved / 1048576).toFixed(1)),
      files: report.slice(0, 20),
    },
    null,
    2,
  ),
);
