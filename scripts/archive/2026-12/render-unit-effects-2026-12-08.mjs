/**
 * 2026-12-08 部队「效果分割线」：1–4 条效果的自适应排版证据。
 *
 * 输出：docs/00_冲压预览/2026-12-08_效果分割线/
 *  - 01_效果分割线_1-4条预览.png
 *  - 02_效果分割线_素材.png
 *  - 00_验收报告.json
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/render-unit-effects-2026-12-08.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import '../../../tests/setup-fonts';
import { loadCardStore } from '../../../tests/enemy-card-fixtures';
import { UNIT_SAMPLES } from '../../../src/core/cards/samples';
import { unitCardOps } from '../../../src/core/cards/renderer';
import { UNIT_EFFECT_DIVIDER, unitPsdLayerAssets } from '../../../src/core/cards/template';

const OUT = 'docs/00_冲压预览/2026-12-08_效果分割线';
fs.mkdirSync(OUT, { recursive: true });
const store = await loadCardStore(unitPsdLayerAssets());
const base = UNIT_SAMPLES[0];
const EFFECTS = [
  '移动力2。本回合中森林、丘陵和沼泽的移动费用降低1点，最低至0。',
  '格挡3。相邻的友方部队获得格挡+1，持续到本回合结束。',
  '攻击时若目标有护甲，改为造成火焰伤害。',
  '重整：弃置一张创伤卡牌，然后摸一张牌。',
];
const CASES = [1, 2, 3, 4];
const report = { date: '2026-12-08', cases: [] };

const cell = 310;
const gap = 16;
const header = 86;
const sheet = createCanvas(24 + 4 * cell + 3 * gap, header + cell + 70);
const sctx = sheet.getContext('2d');
sctx.fillStyle = '#14151a';
sctx.fillRect(0, 0, sheet.width, sheet.height);
sctx.fillStyle = '#f5d98b';
sctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
sctx.fillText('2026-12-08 部队效果分割线：1–4 条效果的自适应排版', 16, 32);
sctx.fillStyle = '#9aa0ae';
sctx.font = '14px "Microsoft YaHei", sans-serif';
sctx.fillText('分割线 x=264、宽 389 固定；正文区按效果数等分，文本在各区域居中；总高超框时字号/行高自动缩小', 16, 58);

for (const [index, count] of CASES.entries()) {
  const record = { ...base, bodyText: EFFECTS.slice(0, count).join('\n\n') };
  const { ops, warnings } = unitCardOps(record, (w, h) => createCanvas(w, h), store);
  const canvas = createCanvas(822, 1122);
  const ctx = canvas.getContext('2d');
  for (const op of ops) op.draw(ctx);
  const body = ops.find((op) => op.key === 'body');
  const dividers = ops.filter((op) => op.key.startsWith('effect-divider.'));
  const x = 12 + index * (cell + gap);
  const y = header;
  sctx.fillStyle = '#1e2027';
  sctx.fillRect(x, y, cell, cell + 44);
  sctx.drawImage(canvas, x, y + 4, cell, cell);
  sctx.fillStyle = '#f5d98b';
  sctx.font = 'bold 19px "Microsoft YaHei", sans-serif';
  sctx.fillText(`${count} 条效果 · ${dividers.length} 条分割线`, x + 8, y + cell + 28);
  fs.writeFileSync(path.join(OUT, `effects-${count}.png`), canvas.toBuffer('image/png'));
  report.cases.push({
    effects: count,
    warnings,
    bodyFontSize: body?.text?.fontSize,
    bodyLineHeight: body?.text?.lineHeight,
    dividers: dividers.map((op) => ({ x: op.box?.x, y: op.box?.y, width: op.box?.width, height: op.box?.height })),
  });
}
fs.writeFileSync(path.join(OUT, '01_效果分割线_1-4条预览.png'), sheet.toBuffer('image/png'));

const asset = await loadImage(path.join('public/assets', UNIT_EFFECT_DIVIDER.asset));
const assetSheet = createCanvas(460, 120);
const actx = assetSheet.getContext('2d');
actx.fillStyle = '#14151a';
actx.fillRect(0, 0, assetSheet.width, assetSheet.height);
actx.fillStyle = '#f5d98b';
actx.font = 'bold 16px "Microsoft YaHei", sans-serif';
actx.fillText('效果分割线素材 389×19（作者原图，1:1）', 12, 24);
actx.drawImage(asset, 12, 44);
fs.writeFileSync(path.join(OUT, '02_效果分割线_素材.png'), assetSheet.toBuffer('image/png'));

fs.writeFileSync(path.join(OUT, '00_验收报告.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(`写出 ${OUT}`);
for (const item of report.cases) {
  console.log(item.effects, 'effects', 'font', item.bodyFontSize, 'dividers', item.dividers.length, 'warnings', item.warnings.length, item.dividers);
}
