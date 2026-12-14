/**
 * 2026-12-14 招募地点竖幅定位修正：用真实 unitCardOps 渲染验收图。
 * 运行：node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/render-unit-recruit-layout-preview-2026-12-14.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { unitCardOps } from '../../../src/core/cards/renderer';
import { UNIT_SAMPLES } from '../../../src/core/cards/samples';
import {
  UNIT_RECRUIT_ICONS,
  UNIT_RECRUIT_LAYOUT,
  unitPsdLayerAssets,
  unitRecruitRects,
} from '../../../src/core/cards/template';
import { loadCardStore } from '../../../tests/enemy-card-fixtures';

const OUT = path.join('docs', '00_冲压预览', '2026-12-13_招募地点');
fs.mkdirSync(OUT, { recursive: true });
const store = await loadCardStore(unitPsdLayerAssets());

const cases = [
  { key: '1-basic', label: '1 / BASIC / village', tier: 'basic', recruits: ['village'] },
  { key: '2-basic', label: '2 / BASIC / village + keep', tier: 'basic', recruits: ['village', 'keep'] },
  { key: '3-basic-tall', label: '3 / BASIC / tall', tier: 'basic', recruits: ['keep', 'monastery', 'mage-tower'] },
  { key: '3-basic-wide', label: '3 / BASIC / wide', tier: 'basic', recruits: ['magic-glade', 'mine', 'city'] },
  { key: '3-advanced-tall', label: '3 / ADVANCED / tall', tier: 'advanced', recruits: ['keep', 'monastery', 'mage-tower'] },
];

function render(record) {
  const { ops, warnings } = unitCardOps(record, (w, h) => createCanvas(w, h), store);
  if (warnings.length) throw new Error(warnings.join('\n'));
  const canvas = createCanvas(822, 1122);
  const ctx = canvas.getContext('2d');
  for (const op of ops) op.draw(ctx);
  return canvas;
}

const rendered = cases.map((item) => {
  const sample = UNIT_SAMPLES[item.tier === 'advanced' ? 1 : 0];
  return { ...item, canvas: render({ ...sample, tier: item.tier, recruits: item.recruits }) };
});

function makeSheet(detail) {
  const scale = detail ? 2 : 0.4;
  const crop = detail ? { x: 60, y: 250, width: 150, height: 260 } : { x: 0, y: 0, width: 822, height: 1122 };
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
  ctx.fillText(detail ? 'Recruit locations / banner detail / fixed cells' : 'Recruit locations / actual unitCardOps / 2026-12-14', 12, 28);
  ctx.fillStyle = '#c8c8c8';
  ctx.font = '15px sans-serif';
  ctx.fillText('solid band y=290..470; basic width=48; advanced width=40; max solid height=56', 12, 53);
  rendered.forEach((item, index) => {
    const x = index * (cellW + gap);
    ctx.drawImage(item.canvas, crop.x, crop.y, crop.width, crop.height, x, header, cellW, cellH);
    ctx.fillStyle = '#ffffff';
    ctx.font = '15px sans-serif';
    ctx.fillText(item.label, x + 4, header + cellH + 25);
  });
  return sheet;
}

const full = makeSheet(false);
fs.writeFileSync(path.join(OUT, '13_配图_2026-12-14_固定槽位落位.png'), full.toBuffer('image/png'));
const detail = makeSheet(true);
fs.writeFileSync(path.join(OUT, '14_配图_2026-12-14_竖幅局部.png'), detail.toBuffer('image/png'));

const report = {
  layout: UNIT_RECRUIT_LAYOUT,
  cases: cases.map((item) => ({
    key: item.key,
    recruits: item.recruits,
    solid: unitRecruitRects(item.recruits, item.tier).map((rect) => {
      const icon = UNIT_RECRUIT_ICONS[rect.id];
      const scale = Math.min(
        UNIT_RECRUIT_LAYOUT.width[item.tier] / icon.solidWidth,
        UNIT_RECRUIT_LAYOUT.height / icon.solidHeight,
      );
      return {
        id: rect.id,
        centerX: rect.x + (icon.solidX + icon.solidWidth / 2) * scale,
        centerY: rect.y + (icon.solidY + icon.solidHeight / 2) * scale,
        x: rect.x + icon.solidX * scale,
        y: rect.y + icon.solidY * scale,
        width: icon.solidWidth * scale,
        height: icon.solidHeight * scale,
      };
    }),
  })),
};
fs.writeFileSync(path.join(OUT, '15_布局验收_2026-12-14.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`已输出 ${rendered.length} 种实际渲染组合 → ${OUT}`);
