/**
 * 2026-12-08 影响力价格 1–99：素材 + 部队卡渲染证据。
 *
 * 输出：docs/00_冲压预览/2026-12-08_影响力价格/
 *  - 01_影响力价格_1-99_预览.png（1/5/9/10/12/40/99）
 *  - 02_影响力价格_素材对照.png（single 1–9 / tens 1–9 / units 0–9）
 *  - 00_验收报告.json
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/render-unit-price-2026-12-08.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import '../../../tests/setup-fonts';
import { loadCardStore } from '../../../tests/enemy-card-fixtures';
import { UNIT_SAMPLES } from '../../../src/core/cards/samples';
import { unitPsdLayerAssets, unitPriceAsset } from '../../../src/core/cards/template';
import { renderUnitCard } from '../../../src/core/cards/renderer';

const OUT = 'docs/00_冲压预览/2026-12-08_影响力价格';
const COSTS = [1, 5, 9, 10, 12, 40, 99];
fs.mkdirSync(OUT, { recursive: true });
const store = await loadCardStore(unitPsdLayerAssets());
const record = UNIT_SAMPLES[0];
const report = { date: '2026-12-08', costs: [], samples: [] };

const cell = 300;
const gap = 16;
const header = 84;
const cols = 4;
const rows = Math.ceil(COSTS.length / cols);
const sheet = createCanvas(24 + cols * cell + (cols - 1) * gap, header + rows * (cell + 44) + 12);
const ctx = sheet.getContext('2d');
ctx.fillStyle = '#14151a';
ctx.fillRect(0, 0, sheet.width, sheet.height);
ctx.fillStyle = '#f5d98b';
ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
ctx.fillText('2026-12-08 影响力价格 1–99 · 作者 PSD「影响力价格」组', 16, 32);
ctx.fillStyle = '#9aa0ae';
ctx.font = '14px "Microsoft YaHei", sans-serif';
ctx.fillText('1–9 用居中大数字；10–99 用十位 + 个位；低/高级部队共用同一套价格素材', 16, 58);

for (const [index, cost] of COSTS.entries()) {
  const current = { ...record, cost };
  const rendered = renderUnitCard(current, (w, h) => createCanvas(w, h), store);
  const x = 12 + (index % cols) * (cell + gap);
  const y = header + Math.floor(index / cols) * (cell + 44);
  ctx.fillStyle = '#1e2027';
  ctx.fillRect(x, y, cell, cell + 38);
  ctx.drawImage(rendered.canvas, x, y + 4, cell, cell);
  ctx.fillStyle = '#f5d98b';
  ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
  ctx.fillText(`费用 ${cost}`, x + 8, y + cell + 26);
  fs.writeFileSync(path.join(OUT, `cost-${String(cost).padStart(2, '0')}.png`), rendered.canvas.toBuffer('image/png'));
  const imageData = rendered.canvas.getContext('2d').getImageData(60, 70, 100, 110).data;
  let ink = 0;
  for (let i = 0; i < imageData.length; i += 4) {
    if (imageData[i] > 180 && imageData[i + 1] > 180 && imageData[i + 2] > 180 && imageData[i + 3] > 0) ink += 1;
  }
  report.costs.push({ cost, warnings: rendered.warnings, inkPixels: ink });
}
fs.writeFileSync(path.join(OUT, '01_影响力价格_1-99_预览.png'), sheet.toBuffer('image/png'));

// 素材对照：三组数字分别排一行
const iconSheet = createCanvas(24 + 10 * 84, 3 * 110 + 50);
const ictx = iconSheet.getContext('2d');
ictx.fillStyle = '#14151a';
ictx.fillRect(0, 0, iconSheet.width, iconSheet.height);
ictx.fillStyle = '#f5d98b';
ictx.font = 'bold 18px "Microsoft YaHei", sans-serif';
ictx.fillText('single 1–9', 12, 24);
ictx.fillText('tens 1–9', 12, 134);
ictx.fillText('units 0–9', 12, 244);
for (const [row, [part, digits]] of [
  ['single', [1, 2, 3, 4, 5, 6, 7, 8, 9]],
  ['tens', [1, 2, 3, 4, 5, 6, 7, 8, 9]],
  ['units', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]],
].entries()) {
  for (const [col, digit] of digits.entries()) {
    const img = await loadImage(path.join('public/assets', unitPriceAsset(part, digit)));
    const x = 16 + col * 84;
    const y = 46 + row * 110;
    ictx.fillStyle = '#262832';
    ictx.fillRect(x - 4, y - 4, 76, 92);
    ictx.drawImage(img, x, y, img.width, img.height);
    ictx.fillStyle = '#9aa0ae';
    ictx.font = '12px Consolas, monospace';
    ictx.fillText(`${part}-${digit}`, x, y + 88);
  }
}
fs.writeFileSync(path.join(OUT, '02_影响力价格_素材对照.png'), iconSheet.toBuffer('image/png'));

fs.writeFileSync(path.join(OUT, '00_验收报告.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(`写出 ${OUT}`);
for (const item of report.costs) console.log(item.cost, 'warnings', item.warnings.length, 'ink', item.inkPixels);
