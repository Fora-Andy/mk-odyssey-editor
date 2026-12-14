/**
 * 2026-12-14 部队抗性：作者 PSD 固定槽位（中→左→右）与移动后的 Armour 位置验收图。
 * 运行：node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/render-unit-resistances-preview-2026-12-14.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { renderUnitCard } from '../../../src/core/cards/renderer';
import { UNIT_SAMPLES } from '../../../src/core/cards/samples';
import {
  UNIT_RESISTANCE_LAYOUT,
  unitPsdLayerAssets,
  unitResistanceRects,
} from '../../../src/core/cards/template';
import { loadCardStore } from '../../../tests/enemy-card-fixtures';

const OUT = path.join('docs', '00_冲压预览', '2026-12-14_部队抗性定位');
fs.mkdirSync(OUT, { recursive: true });
const store = await loadCardStore(unitPsdLayerAssets());
const cases = [
  { key: '1-basic', label: '1 / BASIC / physical', tier: 'basic', resistances: ['physical'] },
  { key: '2-basic', label: '2 / BASIC / ice + fire', tier: 'basic', resistances: ['ice', 'fire'] },
  { key: '3-basic-original', label: '3 / BASIC / original', tier: 'basic', resistances: ['physical', 'ice', 'fire'] },
  { key: '3-basic-expanded', label: '3 / BASIC / expanded', tier: 'basic', resistances: ['fire', 'resistant', 'city'] },
  { key: '3-advanced', label: '3 / ADVANCED / mixed', tier: 'advanced', resistances: ['physical', 'resistant', 'city'] },
];

const rendered = cases.map((item) => {
  const sample = UNIT_SAMPLES[item.tier === 'advanced' ? 1 : 0];
  const result = renderUnitCard({ ...sample, tier: item.tier, resistances: item.resistances }, (w, h) => createCanvas(w, h), store);
  if (result.warnings.length) throw new Error(result.warnings.join('\n'));
  return { ...item, canvas: result.canvas };
});

function makeSheet(detail) {
  const crop = detail ? { x: 590, y: 385, width: 232, height: 260 } : { x: 0, y: 0, width: 822, height: 1122 };
  const scale = detail ? 2 : 0.4;
  const cellW = Math.round(crop.width * scale);
  const cellH = Math.round(crop.height * scale);
  const gap = 12;
  const header = 70;
  const footer = 42;
  const sheet = createCanvas(rendered.length * cellW + (rendered.length - 1) * gap, header + cellH + footer);
  const ctx = sheet.getContext('2d');
  ctx.fillStyle = '#181818';
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(detail ? 'Unit resistances / armour detail (author PSD slots)' : 'Unit resistances / actual renderUnitCard / 2026-12-14', 12, 28);
  ctx.fillStyle = '#c8c8c8';
  ctx.font = '15px sans-serif';
  ctx.fillText('fixed slots: middle, left, right; armour box (611,406) 157x147; max 3', 12, 53);
  rendered.forEach((item, index) => {
    const x = index * (cellW + gap);
    ctx.drawImage(item.canvas, crop.x, crop.y, crop.width, crop.height, x, header, cellW, cellH);
    ctx.fillStyle = '#ffffff';
    ctx.font = '15px sans-serif';
    ctx.fillText(item.label, x + 4, header + cellH + 25);
  });
  return sheet;
}

fs.writeFileSync(path.join(OUT, '01_配图_抗性_固定槽位_1-2-3枚.png'), makeSheet(false).toBuffer('image/png'));
fs.writeFileSync(path.join(OUT, '02_配图_护甲局部.png'), makeSheet(true).toBuffer('image/png'));
fs.writeFileSync(
  path.join(OUT, '03_布局验收.json'),
  `${JSON.stringify({
    layout: UNIT_RESISTANCE_LAYOUT,
    cases: cases.map((item) => ({ key: item.key, rects: unitResistanceRects(item.resistances) })),
  }, null, 2)}\n`,
);
console.log(`已输出 ${rendered.length} 种实际渲染组合 → ${OUT}`);
