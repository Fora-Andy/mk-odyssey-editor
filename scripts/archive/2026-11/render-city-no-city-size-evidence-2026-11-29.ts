/**
 * 2026-11-29 城防 / 无城防尺寸归一证据。
 *
 * 用法：npx vite-node scripts/archive/2026-11/render-city-no-city-size-evidence-2026-11-29.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { renderDesign } from '../../../src/core/render-canvas';
import { ICONS } from '../../../src/core/icons';
import { allBakedAssets } from '../../../src/core/baked';
import { allRenownAssets } from '../../../src/core/renown';
import { visibleBoundsOf } from '../../../src/core/geometry';
import { buildEnemyViewModel } from '../../../src/types/enemy/adapter';
import { GHOST, SKELETON_TWINS } from '../../../src/data/enemies';
import type { EnemyRecord } from '../../../src/core/types';
import type { AssetStore } from '../../../src/core/renderer';

const ROOT = path.resolve('.');
const OUT = path.join(ROOT, 'docs/00_冲压预览/2026-11-29_城防无城防尺寸');
fs.mkdirSync(OUT, { recursive: true });
GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', 'Microsoft YaHei');
GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei');

const assets = new Map<string, unknown>();
const ids = new Set([
  ...Object.values(ICONS).map((icon) => icon.asset),
  ...allBakedAssets(),
  ...allRenownAssets(),
  ...(GHOST.art?.assetId ? [GHOST.art.assetId] : []),
  ...(SKELETON_TWINS.art?.assetId ? [SKELETON_TWINS.art.assetId] : []),
]);
for (const id of ids) {
  try { assets.set(id, await loadImage(path.join(ROOT, 'public/assets', id))); } catch { /* renderer reports */ }
}
const store: AssetStore = { get: (id) => assets.get(id) as never };
const factory = (w: number, h: number) => createCanvas(w, h);

const cityRecord: EnemyRecord = {
  ...JSON.parse(JSON.stringify(GHOST)),
  id: 'city-size-demo',
  number: '—',
  name: '城防',
  defence: { resistances: [], abilities: [], cityDefence: 3 },
  rewards: {},
  summons: [],
  overrides: undefined,
} as EnemyRecord;
const noCityRecord: EnemyRecord = {
  ...JSON.parse(JSON.stringify(GHOST)),
  id: 'no-city-size-demo',
  number: '—',
  name: '无城防',
  defence: { resistances: [], abilities: [], fakeCityDefence: true },
  rewards: {},
  summons: [],
  overrides: undefined,
} as EnemyRecord;

const city = renderDesign(cityRecord, store, factory);
const noCity = renderDesign(noCityRecord, store, factory);
const thirteen = renderDesign(SKELETON_TWINS, store, factory);
fs.writeFileSync(path.join(OUT, '城防_461.png'), city.canvas.toBuffer('image/png'));
fs.writeFileSync(path.join(OUT, '无城防_461.png'), noCity.canvas.toBuffer('image/png'));
fs.writeFileSync(path.join(OUT, '13_无城防_新尺寸_461.png'), thirteen.canvas.toBuffer('image/png'));

// 并排对照（300px 卡面）
{
  const cell = 340;
  const canvas = createCanvas(2 * cell + 40, 390);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#17181c'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#e9e7e2'; ctx.font = '700 22px "Microsoft YaHei"';
  ctx.fillText('城防 / 无城防：可见大小统一到约 70px', 24, 36);
  ctx.drawImage(city.canvas, 34, 60, 300, 300);
  ctx.drawImage(noCity.canvas, 34 + cell, 60, 300, 300);
  ctx.fillStyle = '#f2e8cf'; ctx.font = '600 16px "Microsoft YaHei"';
  ctx.fillText('城防（放大）', 34, 384);
  ctx.fillText('无城防（缩小，单图标）', 34 + cell, 384);
  fs.writeFileSync(path.join(OUT, '城防_无城防_并排.png'), canvas.toBuffer('image/png'));
}

const pick = (record: EnemyRecord, iconId: string, key?: string) => {
  const vm = buildEnemyViewModel(record).vm;
  const p = vm.placements.find((x) => (key ? x.key === key : x.iconId === iconId));
  if (!p) return null;
  const b = visibleBoundsOf(p.iconId, p);
  return {
    key: p.key,
    iconId: p.iconId,
    box: { x: p.x, y: p.y, width: p.width, height: p.height },
    visible: b ? {
      x: Number(b.rect.x.toFixed(2)), y: Number(b.rect.y.toFixed(2)),
      width: Number(b.rect.width.toFixed(2)), height: Number(b.rect.height.toFixed(2)),
      max: Number(Math.max(b.rect.width, b.rect.height).toFixed(2)),
      center: { x: Number(b.center.x.toFixed(2)), y: Number(b.center.y.toFixed(2)) },
    } : null,
  };
};
fs.writeFileSync(
  path.join(OUT, '尺寸.json'),
  JSON.stringify({
    city: pick(cityRecord, 'def.city'),
    noCity: pick(noCityRecord, 'def.noCity'),
    thirteen: pick(SKELETON_TWINS, 'def.noCity', 'fakeCity.noCity'),
    rule: '城防/无城防按可见外接框最大边 70px 归一；旧卡 override 只保留中心，尺寸也归一到 70。',
  }, null, 2),
);
console.log(JSON.stringify({ out: OUT }, null, 2));
