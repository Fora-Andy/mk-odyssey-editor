/** 导入审计：把旧表里可导入的记录全部渲染一遍，汇总警告/缺图/未解析布局。 */

import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { importFactTable } from '../src/core/import/factTable';
import { renderDesign } from '../src/core/render-canvas';
import { ICONS } from '../src/core/icons';
import { allBakedAssets } from '../src/core/baked';
import { allRenownAssets } from '../src/core/renown';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import type { AssetStore } from '../src/core/renderer';

GlobalFonts.registerFromPath('C:/Windows/Fonts/ariblk.ttf', 'Arial Black');
GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei');
GlobalFonts.registerFromPath(
  path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft/Windows/Fonts/Bangle-Normal.ttf'),
  'Bangle Normal',
);

const csvPath = process.argv[2];
if (!csvPath) {
  console.error('usage: vite-node scripts/audit-import.ts <csv>');
  process.exit(1);
}

const assetRoot = path.resolve('public/assets');
const images = new Map<string, unknown>();
const create = (w: number, h: number) => createCanvas(w, h);
const store: AssetStore = { get: (p) => images.get(p) as never };

async function loadAll() {
  const paths = new Set<string>(Object.values(ICONS).map((i) => i.asset));
  for (const p of allBakedAssets()) paths.add(p);
  for (const p of allRenownAssets()) paths.add(p);
  for (const p of paths) {
    try {
      images.set(p, await loadImage(path.join(assetRoot, p)));
    } catch {
      /* 缺失资产会在渲染时告警 */
    }
  }
  for (const p of (await import('../src/data/imported-bases.json')).default as string[]) {
    images.set(`enemy/base/imported/${p}.png`, await loadImage(path.join(assetRoot, 'enemy/base/imported', `${p}.png`)));
  }
}

await loadAll();

const text = fs.readFileSync(csvPath, 'utf8');
const result = importFactTable(text);

const rows = result.records.map((record) => {
  const { vm } = buildEnemyViewModel(record);
  const { warnings } = renderDesign(record, store, create);
  return { number: record.number, name: record.name, warnings, layoutIssues: vm.layoutIssues ?? [] };
});

const warningsByNumber = rows.filter((r) => r.warnings.length > 0);
const counter = new Map<string, number>();
for (const r of rows) {
  for (const w of r.warnings) {
    const key = w.replace(/（.*?）/g, '').replace(/：.*$/, '').trim();
    counter.set(key, (counter.get(key) ?? 0) + 1);
  }
}

const outDir = path.resolve('tests/output');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'import-audit.json'), JSON.stringify({ rows, issues: result.issues }, null, 2));

const totalWarnings = rows.reduce((n, r) => n + r.warnings.length, 0);
console.log(
  `records: ${rows.length}, records with warnings: ${warningsByNumber.length}, total warnings: ${totalWarnings}`,
);
for (const [key, count] of [...counter.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${count} × ${key}`);
}
console.log('\n详情（前 40 条）：');
for (const r of warningsByNumber.slice(0, 40)) {
  console.log(`  ${r.number} ${r.name}: ${r.warnings.join(' | ')}`);
}


