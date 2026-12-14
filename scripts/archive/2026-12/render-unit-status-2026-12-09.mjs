/**
 * 2026-12-09 部队特殊标记：无法特殊招募（低/高）/ x2 / +- 证据。
 *
 * 输出：docs/00_冲压预览/2026-12-09_部队特殊标记/
 *  - 01_特殊标记_四态预览.png
 *  - 02_特殊标记_素材.png
 *  - 00_验收报告.json
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/render-unit-status-2026-12-09.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import '../../../tests/setup-fonts';
import { loadCardStore } from '../../../tests/enemy-card-fixtures';
import { UNIT_SAMPLES } from '../../../src/core/cards/samples';
import { unitCardOps } from '../../../src/core/cards/renderer';
import {
  UNIT_STATUS_LABEL,
  UNIT_STATUS_LAYOUT,
  unitPsdLayerAssets,
  unitStatusAsset,
} from '../../../src/core/cards/template';

const OUT = 'docs/00_冲压预览/2026-12-09_部队特殊标记';
fs.mkdirSync(OUT, { recursive: true });
const store = await loadCardStore(unitPsdLayerAssets());
const base = UNIT_SAMPLES[0];
const CASES = [
  { key: 'x2', label: 'x2', record: { ...base, statusMarker: 'x2' } },
  { key: 'plus-minus', label: '+-', record: { ...base, statusMarker: 'plus-minus' } },
  { key: 'cannot-basic', label: '无法特殊招募 · 低级', record: { ...base, statusMarker: 'cannot-recruit' } },
  { key: 'cannot-advanced', label: '无法特殊招募 · 高级', record: { ...base, tier: 'advanced', statusMarker: 'cannot-recruit' } },
];
const report = { date: '2026-12-09', cases: [] };
const cell = 300;
const gap = 16;
const header = 82;
const sheet = createCanvas(24 + 4 * cell + 3 * gap, header + cell + 58);
const sctx = sheet.getContext('2d');
sctx.fillStyle = '#14151a';
sctx.fillRect(0, 0, sheet.width, sheet.height);
sctx.fillStyle = '#f5d98b';
sctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
sctx.fillText('2026-12-09 部队特殊标记：无法特殊招募 / x2 / +-', 16, 32);
sctx.fillStyle = '#9aa0ae';
sctx.font = '14px "Microsoft YaHei", sans-serif';
sctx.fillText('图标位置来自作者 PSD；无法特殊招募低级灰、高级金；x2/+- 低高级通用', 16, 58);

for (const [index, item] of CASES.entries()) {
  const { ops, warnings } = unitCardOps(item.record, (w, h) => createCanvas(w, h), store);
  const canvas = createCanvas(822, 1122);
  for (const op of ops) op.draw(canvas.getContext('2d'));
  const op = ops.find((entry) => entry.key === 'status-marker');
  const x = 12 + index * (cell + gap);
  const y = header;
  sctx.fillStyle = '#1e2027';
  sctx.fillRect(x, y, cell, cell + 42);
  sctx.drawImage(canvas, x, y + 4, cell, cell);
  sctx.fillStyle = '#f5d98b';
  sctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
  sctx.fillText(item.label, x + 8, y + cell + 26);
  fs.writeFileSync(path.join(OUT, `${item.key}.png`), canvas.toBuffer('image/png'));
  report.cases.push({
    key: item.key,
    marker: item.record.statusMarker,
    tier: item.record.tier,
    warnings,
    op: op ? { name: op.name, box: op.box } : null,
  });
}
fs.writeFileSync(path.join(OUT, '01_特殊标记_四态预览.png'), sheet.toBuffer('image/png'));

const assets = [
  ['低级！', unitStatusAsset('cannot-recruit', 'basic')],
  ['高级！', unitStatusAsset('cannot-recruit', 'advanced')],
  ['x2', unitStatusAsset('x2', 'basic')],
  ['+-', unitStatusAsset('plus-minus', 'basic')],
];
const assetSheet = createCanvas(4 * 120 + 24, 160);
const actx = assetSheet.getContext('2d');
actx.fillStyle = '#14151a';
actx.fillRect(0, 0, assetSheet.width, assetSheet.height);
actx.fillStyle = '#f5d98b';
actx.font = 'bold 16px "Microsoft YaHei", sans-serif';
actx.fillText('作者 PSD 特殊标记图层（x/y 固定）', 12, 24);
for (const [index, [label, asset]] of assets.entries()) {
  const image = await loadImage(path.join('public/assets', asset));
  const x = 16 + index * 120;
  actx.drawImage(image, x, 42, image.width, image.height);
  actx.fillStyle = '#9aa0ae';
  actx.font = '14px "Microsoft YaHei", sans-serif';
  actx.fillText(label, x, 150);
}
fs.writeFileSync(path.join(OUT, '02_特殊标记_素材.png'), assetSheet.toBuffer('image/png'));
fs.writeFileSync(path.join(OUT, '00_验收报告.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(`写出 ${OUT}`);
for (const item of report.cases) console.log(item.key, item.op?.name, item.op?.box, 'warnings', item.warnings.length);
