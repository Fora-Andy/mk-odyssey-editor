/**
 * 基础行动右上角标资产（2026-11-28）。
 *
 * 从作者 PSD `白I.psd` 的 4 个智能对象中提取临时角色盾徽：
 *   巨斧纹章设计 → AAA（红）
 *   鹰与弓箭纹章设计 → BBB（白鹰）
 *   水蛇主题纹章设计 (1) → CCC（蓝蛇）
 *   水蛇主题纹章设计 → DDD（绿树）
 *
 * 4 张官方角色盾徽后续由作者提供；本脚本只生成**同尺寸的临时占位**，
 * 替换时保持文件名 `public/assets/action/badges/character/<AAA|BBB|CCC|DDD>.png`。
 *
 * 等级 1–5 使用作者提供的官方图标（I–V.png），复制到
 * `public/assets/action/badges/level/<1|2|3|4|5>.png`；行动卡只用 2–5，部队卡用 1–5。
 *
 * 用法：npx vite-node scripts/build-action-badges-2026-11-28.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readPsd } from 'ag-psd';

const ROOT = path.resolve('.');
const PSD = 'F:/dsh/MK/mk民间扩展/奥德赛/卡牌/基础行动/白I.psd';
const LEVEL_SOURCE = 'F:/dsh/MK/mk民间扩展/奥德赛/物料/等级标记1-5';
const OUT = path.join(ROOT, 'public/assets/action/badges');
const SIZE = 96;
const PADDING = 3;

const LEVEL_FILES: Record<number, string> = { 1: 'I.png', 2: 'II.png', 3: 'III.png', 4: 'IV.png', 5: 'V.png' };

interface SourceImage {
  src: string;
  buffer: Buffer;
}
const sources: SourceImage[] = [];
const psd = readPsd(fs.readFileSync(PSD), { skipLayerImageData: true, skipCompositeImageData: true, skipThumbnail: true });
for (const file of Object.values(psd.linkedFiles ?? {}) as { name?: string; data?: Uint8Array }[]) {
  if (!file.name || !file.data) continue;
  if (!/^巨斧|^鹰与弓箭|^水蛇/.test(file.name)) continue;
  sources.push({ src: file.name, buffer: Buffer.from(file.data) });
}
if (sources.length < 4) throw new Error(`白I.psd 中只找到 ${sources.length} 个角色纹章智能对象`);

function pick(pattern: RegExp): SourceImage {
  const found = sources.find((source) => pattern.test(source.src));
  if (!found) throw new Error(`找不到角色纹章：${pattern}`);
  return found;
}

const characterSources: { key: 'AAA' | 'BBB' | 'CCC' | 'DDD'; label: string; source: SourceImage }[] = [
  { key: 'AAA', label: '巨斧（红）', source: pick(/^巨斧/) },
  { key: 'BBB', label: '鹰与弓箭（白鹰）', source: pick(/^鹰与弓箭/) },
  { key: 'CCC', label: '水蛇（蓝蛇）', source: pick(/^水蛇主题纹章设计 \(1\)/) },
  { key: 'DDD', label: '树（绿）', source: pick(/^水蛇主题纹章设计\./) },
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
  return maxX < 0 ? { x: 0, y: 0, width: img.width, height: img.height } : {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}

fs.mkdirSync(path.join(OUT, 'character'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'level'), { recursive: true });

const manifest: Record<string, unknown> = {
  generatedAt: '2026-11-28',
  sourcePsd: PSD,
  note: '临时占位：角色纹章从 PSD 智能对象提取，等级圆牌为程序绘制。作者提供官方 PNG 后按同名替换。',
  size: SIZE,
  character: {},
  level: {},
};

for (const entry of characterSources) {
  const img = await loadImage(entry.source.buffer);
  const temp = createCanvas(img.width, img.height);
  const tempCtx = temp.getContext('2d');
  tempCtx.drawImage(img, 0, 0);
  const bounds = visibleBounds(img, tempCtx.getImageData(0, 0, img.width, img.height).data);
  const scale = Math.min(
    (SIZE - PADDING * 2) / bounds.width,
    (SIZE - PADDING * 2) / bounds.height,
  );
  const w = bounds.width * scale;
  const h = bounds.height * scale;
  const canvas = createCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    img,
    bounds.x,
    bounds.y,
    bounds.width,
    bounds.height,
    (SIZE - w) / 2,
    (SIZE - h) / 2,
    w,
    h,
  );
  const file = path.join(OUT, 'character', `${entry.key}.png`);
  fs.writeFileSync(file, canvas.toBuffer('image/png'));
  manifest.character = {
    ...(manifest.character as Record<string, unknown>),
    [entry.key]: { label: entry.label, source: entry.source.src, file: `character/${entry.key}.png` },
  };
  console.log('character', entry.key, entry.label, '<-', entry.source.src, `${Math.round(w)}x${Math.round(h)}`);
}

for (const level of [1, 2, 3, 4, 5]) {
  const sourceFile = path.join(LEVEL_SOURCE, LEVEL_FILES[level]);
  if (!fs.existsSync(sourceFile)) throw new Error(`缺少官方等级图标：${sourceFile}`);
  const output = path.join(OUT, 'level', `${level}.png`);
  fs.copyFileSync(sourceFile, output);
  manifest.level = {
    ...(manifest.level as Record<string, unknown>),
    [level]: {
      file: `level/${level}.png`,
      source: sourceFile,
      note: '作者官方等级图标（I–V）',
    },
  };
  console.log('level', level, '<-', sourceFile);
}

fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(JSON.stringify({ out: OUT, manifest }, null, 2));
