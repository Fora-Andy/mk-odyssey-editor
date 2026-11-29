/**
 * 渲染旧表导入的记录（无逐卡布局，用默认槽位），用于冒烟。
 * 用法：npx vite-node scripts/render-imported.ts <fact.csv> <编号> [编号...]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { importFactTable } from '../src/core/import/factTable';
import { renderDesign } from '../src/core/render-canvas';
import { ICONS } from '../src/core/icons';
import { allBakedAssets } from '../src/core/baked';
import { allRenownAssets } from '../src/core/renown';
import type { AssetStore } from '../src/core/renderer';

GlobalFonts.registerFromPath('C:/Windows/Fonts/ariblk.ttf', 'Arial Black');
GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei');
GlobalFonts.registerFromPath(
  path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft/Windows/Fonts/Bangle-Normal.ttf'),
  'Bangle Normal',
);

const args = process.argv.slice(2);
const noOverrides = args.includes('--no-overrides');
const clean = args.filter((a) => a !== '--no-overrides');
const csvPath = clean[0];
const numbers = clean.slice(1);
if (!csvPath || numbers.length === 0) {
  console.error('用法：npx vite-node scripts/render-imported.ts <fact.csv> 02 04');
  process.exit(1);
}

const result = importFactTable(fs.readFileSync(csvPath, 'utf8'));
const assetRoot = path.resolve('public/assets');
const images = new Map<string, unknown>();
for (const icon of Object.values(ICONS)) {
  images.set(icon.asset, await loadImage(path.join(assetRoot, icon.asset)));
}
for (const bakedPath of allBakedAssets()) {
  try {
    images.set(bakedPath, await loadImage(path.join(assetRoot, bakedPath)));
  } catch {
    /* 烘焙贴图缺失时回退 */
  }
}
for (const renownPath of allRenownAssets()) {
  try {
    images.set(renownPath, await loadImage(path.join(assetRoot, renownPath)));
  } catch {
    /* 名望图缺失时回退 */
  }
}
for (const record of result.records) {
  const assetId = record.art?.assetId;
  if (!assetId) continue;
  try {
    images.set(assetId, await loadImage(path.join(assetRoot, assetId)));
  } catch {
    /* 底图未导出时忽略，渲染会给出缺图警告 */
  }
}
const store: AssetStore = { get: (p) => images.get(p) as never };

fs.mkdirSync('tests/output', { recursive: true });
for (const number of numbers) {
  const record = result.records.find((r) => r.number === number);
  if (!record) {
    console.log('未找到可导入记录', number);
    continue;
  }
  const target = noOverrides ? { ...record, overrides: undefined } : record;
  const { canvas, warnings } = renderDesign(target, store, (w, h) => createCanvas(w, h));
  const suffix = noOverrides ? '_noov' : '';
  fs.writeFileSync(`tests/output/imported_${number}${suffix}.png`, canvas.toBuffer('image/png'));
  console.log(record.number, record.name, noOverrides ? '[no-overrides]' : '', 'warnings', warnings);
}

