/**
 * 2026-11-27 三区域返修诊断：从作者 overrides（PSD quad）归纳攻击/能力/召唤参考度量，
 * 并测量图标素材的 alpha 可见框与凸包。
 *
 * 用法：npx vite-node scripts/archive/2026-11/diag-2026-11-27.ts
 * 输出：F:\dsh\MK\_analysis\card_generator\fix-2026-11-27\
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { importFactTable } from '../../../src/core/import/factTable';
import { ICONS } from '../../../src/core/icons';
import { ENEMY_TEMPLATE } from '../../../src/types/enemy/template';

const require = createRequire(import.meta.url);
const { loadImage } = require('@napi-rs/canvas') as typeof import('@napi-rs/canvas');

const CSV = 'F:\\dsh\\MK\\奥德赛\\MK敌人数据_事实列_2026-11-17.csv';
const OUT = 'F:\\dsh\\MK\\_analysis\\card_generator\\fix-2026-11-27';
const ASSET_ROOT = path.resolve('public/assets');

const result = importFactTable(fs.readFileSync(CSV, 'utf8'));
console.log('records', result.records.length, 'issues', result.issues.length);

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const attackGroups = new Map<string, { number: string; index: number; box: Box }[]>();
const abilityGroups = new Map<string, { number: string; index: number; box: Box }[]>();
const summonGroups: { number: string; index: number; box: Box }[] = [];

for (const record of result.records) {
  const byKey = new Map((record.overrides ?? []).map((o) => [o.key, o]));
  const count = record.attacks.length;
  record.attacks.forEach((atk, i) => {
    const o = byKey.get(`attack.${i}`);
    if (!o || o.x == null) return;
    const key = `${atk.element}|${count}`;
    const list = attackGroups.get(key) ?? [];
    list.push({ number: record.number, index: i, box: { x: o.x!, y: o.y!, width: o.width!, height: o.height! } });
    attackGroups.set(key, list);
  });
  record.attackAbilities.forEach((iconId, i) => {
    const o = byKey.get(`attackAbility.${i}`);
    if (!o || o.x == null) return;
    const list = abilityGroups.get(iconId) ?? [];
    list.push({ number: record.number, index: i, box: { x: o.x!, y: o.y!, width: o.width!, height: o.height! } });
    abilityGroups.set(iconId, list);
  });
  record.summons.forEach((_, i) => {
    const o = byKey.get(`summon.${i}`);
    if (o && o.x != null) {
      summonGroups.push({ number: record.number, index: i, box: { x: o.x, y: o.y!, width: o.width!, height: o.height! } });
    }
  });
}

const sortBox = (a: { number: string; index: number }, b: { number: string; index: number }) =>
  a.number.localeCompare(b.number) || a.index - b.index;

const attackReport: Record<string, unknown> = {};
for (const [key, list] of [...attackGroups.entries()].sort()) {
  const sizes = new Map<string, number>();
  for (const item of list) {
    const s = `${item.box.width}x${item.box.height}`;
    sizes.set(s, (sizes.get(s) ?? 0) + 1);
  }
  attackReport[key] = {
    sizes: Object.fromEntries([...sizes.entries()].sort((a, b) => b[1] - a[1])),
    samples: list.sort(sortBox).slice(0, 30).map((s) => `${s.number}.${s.index} ${s.box.x},${s.box.y},${s.box.width},${s.box.height}`),
  };
}
const abilityReport: Record<string, unknown> = {};
for (const [iconId, list] of [...abilityGroups.entries()].sort()) {
  const sizes = new Map<string, number>();
  for (const item of list) {
    const s = `${item.box.width}x${item.box.height}`;
    sizes.set(s, (sizes.get(s) ?? 0) + 1);
  }
  abilityReport[iconId] = {
    sizes: Object.fromEntries([...sizes.entries()].sort((a, b) => b[1] - a[1])),
    samples: list.sort(sortBox).slice(0, 30).map((s) => `${s.number}.${s.index} ${s.box.x},${s.box.y},${s.box.width},${s.box.height}`),
  };
}
const summonReport = summonGroups
  .sort(sortBox)
  .map((s) => `${s.number}.${s.index} ${s.box.x},${s.box.y},${s.box.width},${s.box.height}`);

fs.writeFileSync(
  path.join(OUT, 'author-geometry-summary.json'),
  JSON.stringify(
    {
      attack: attackReport,
      attackAbility: abilityReport,
      summons: summonReport,
      templateSummonSlots: {
        'summon.0': ENEMY_TEMPLATE.slots['summon.0'],
        'summon.1': ENEMY_TEMPLATE.slots['summon.1'],
      },
    },
    null,
    1,
  ),
  'utf8',
);

// ---- alpha bbox + convex hull ----
const THRESHOLD = 8;
const HULL_ROUND = 4;

function convexHull(points: [number, number][]): [number, number][] {
  if (points.length <= 2) return points;
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: [number, number], a: [number, number], b: [number, number]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: [number, number][] = [];
  for (let i = pts.length - 1; i >= 0; i -= 1) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

const metrics: Record<string, unknown> = {};
const assets = new Set<string>();
for (const icon of Object.values(ICONS)) assets.add(icon.asset);
for (const asset of [...assets].sort()) {
  const abs = path.join(ASSET_ROOT, asset);
  if (!fs.existsSync(abs)) {
    console.warn('missing', asset);
    continue;
  }
  const img = await loadImage(abs);
  const canvas = require('@napi-rs/canvas').createCanvas(img.width, img.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, img.width, img.height).data;
  let left = img.width;
  let top = img.height;
  let right = 0;
  let bottom = 0;
  const boundary: [number, number][] = [];
  for (let y = 0; y < img.height; y += 1) {
    for (let x = 0; x < img.width; x += 1) {
      const a = data[(y * img.width + x) * 4 + 3];
      if (a <= THRESHOLD) continue;
      if (x < left) left = x;
      if (y < top) top = y;
      if (x + 1 > right) right = x + 1;
      if (y + 1 > bottom) bottom = y + 1;
      boundary.push([x, y]);
    }
  }
  if (right === 0) {
    metrics[asset] = { width: img.width, height: img.height, empty: true };
    continue;
  }
  // 只需要外轮廓参与凸包：稀疏采样边界像素（每 2px 取一列的最高/最低点足够近似）
  const hull = convexHull(boundary);
  metrics[asset] = {
    width: img.width,
    height: img.height,
    visible: { left, top, right, bottom },
    alphaPixels: boundary.length,
    hull: hull.map(([x, y]) => [
      Number((x / img.width).toFixed(HULL_ROUND)),
      Number((y / img.height).toFixed(HULL_ROUND)),
    ]),
  };
  console.log(
    asset,
    `${img.width}x${img.height}`,
    'visible',
    `${left},${top},${right},${bottom}`,
    'hull',
    hull.length,
  );
}

fs.writeFileSync(path.join(OUT, 'icon-metrics.json'), JSON.stringify(metrics, null, 1), 'utf8');
console.log('wrote', OUT);
