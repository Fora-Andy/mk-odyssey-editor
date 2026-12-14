/**
 * 2026-12-08 声誉图标 -3..+3：渲染证据 + 素材对照。
 *
 * 输出：docs/00_冲压预览/2026-12-08_声誉图标/
 *  - 01_声誉图标_素材总览.png（六个新图标）
 *  - 02_声誉_-3至+3_敌人预览.png（同一敌人六个取值）
 *  - 00_验收报告.json
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/render-reputation-2026-12-08.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import '../../../tests/setup-fonts';
import { loadEnemyStore } from '../../../tests/enemy-card-fixtures';
import { GHOST } from '../../../src/data/enemies';
import { REPUTATION_VALUES } from '../../../src/core/reputation';
import { renderDesign } from '../../../src/core/render-canvas';
import { buildEnemyViewModel } from '../../../src/types/enemy/adapter';

const OUT = 'docs/00_冲压预览/2026-12-08_声誉图标';
const VALUES = [...REPUTATION_VALUES];
fs.mkdirSync(OUT, { recursive: true });

const store = await loadEnemyStore([GHOST]);
const record = {
  ...GHOST,
  rewards: { ...GHOST.rewards },
};

const report = {
  date: '2026-12-08',
  values: VALUES,
  samples: [],
};

// 1) 素材总览
function label(ctx, text, x, y, size = 18, color = '#f5d98b') {
  ctx.fillStyle = color;
  ctx.font = `bold ${size}px "Microsoft YaHei", sans-serif`;
  ctx.fillText(text, x, y);
}

const iconW = 75;
const iconH = 82;
const cols = 6;
const sheet = createCanvas(24 + cols * 120, 170);
const sctx = sheet.getContext('2d');
sctx.fillStyle = '#14151a';
sctx.fillRect(0, 0, sheet.width, sheet.height);
label(sctx, '2026-12-08 新声誉图标（-3 ~ +3，无 0；素材原始像素 75×77 / 75×82）', 16, 32, 18);
for (const [index, value] of VALUES.entries()) {
  const asset = `enemy/icons/reputation_${value > 0 ? 'plus' : 'minus'}${Math.abs(value)}.png`;
  const img = await loadImage(path.join('public/assets', asset));
  const x = 18 + index * 120;
  const y = 52;
  sctx.fillStyle = '#1e2027';
  sctx.fillRect(x - 6, y, 108, 104);
  sctx.drawImage(img, x + (108 - img.width) / 2, y + 8, img.width, img.height);
  label(sctx, value > 0 ? `+${value}` : String(value), x + 42, 152, 20);
}
fs.writeFileSync(path.join(OUT, '01_声誉图标_素材总览.png'), sheet.toBuffer('image/png'));

// 2) 同一敌人六个取值的预览
const cell = 300;
const gap = 18;
const header = 84;
const preview = createCanvas(24 + 3 * cell + 2 * gap, header + 2 * (cell + 46) + 18);
const pctx = preview.getContext('2d');
pctx.fillStyle = '#14151a';
pctx.fillRect(0, 0, preview.width, preview.height);
label(pctx, '01 鬼魂：声誉 -3 ~ +3（无 0）在 461 设计稿中的实际位置', 16, 32, 20);
label(pctx, '声誉在名望右侧；旧卡 0 视为「无」，不再生成图标', 16, 58, 14, '#9aa0ae');

for (const [index, value] of VALUES.entries()) {
  const current = { ...record, rewards: { ...record.rewards, reputation: value } };
  const result = renderDesign(current, store, (w, h) => createCanvas(w, h));
  const { vm } = buildEnemyViewModel(current);
  const x = 12 + (index % 3) * (cell + gap);
  const y = header + Math.floor(index / 3) * (cell + 46);
  pctx.fillStyle = '#1e2027';
  pctx.fillRect(x, y, cell, cell + 38);
  pctx.drawImage(result.canvas, x, y + 4, cell, cell);
  label(pctx, `声誉 ${value > 0 ? `+${value}` : value}`, x + 10, y + cell + 26, 18);
  report.samples.push({
    value,
    asset: `enemy/icons/reputation_${value > 0 ? 'plus' : 'minus'}${Math.abs(value)}.png`,
    warnings: result.warnings,
    placement: vm.placements.find((p) => p.key === 'reputation'),
  });
}
fs.writeFileSync(path.join(OUT, '02_声誉_-3至+3_敌人预览.png'), preview.toBuffer('image/png'));

fs.writeFileSync(path.join(OUT, '00_验收报告.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(`写出 ${OUT}`);
for (const sample of report.samples) {
  console.log(sample.value, sample.asset, sample.placement ? `${sample.placement.iconId} ${sample.placement.x},${sample.placement.y} ${sample.placement.width}x${sample.placement.height}` : 'NO PLACEMENT', sample.warnings);
}
