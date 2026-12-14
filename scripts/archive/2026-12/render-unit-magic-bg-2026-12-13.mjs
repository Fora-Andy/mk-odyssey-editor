/**
 * 2026-12-13 部队「效果魔力底色」证据图。
 *
 * 输出：docs/00_冲压预览/2026-12-13_部队魔力底色/
 *  - 01_四色_单一效果.png      每条只有一条效果时，整块对话框被该色铺满
 *  - 02_多效果切割_1到4条.png  色带以效果分割线为界
 *  - 03_基础与高级_对照.png     基础(银)/高级(金) 各自的装饰覆盖 + 无魔力对照
 *  - 00_验收报告.json           每条用例的图层数 / 色带位置 / warning
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/render-unit-magic-bg-2026-12-13.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import '../../../tests/setup-fonts';
import { loadCardStore } from '../../../tests/enemy-card-fixtures';
import { unitCardOps } from '../../../src/core/cards/renderer';
import { UNIT_MAGIC_BG, UNIT_MAGIC_LABEL, unitPsdLayerAssets } from '../../../src/core/cards/template';

const OUT = path.join('docs', '00_冲压预览', '2026-12-13_部队魔力底色');
fs.mkdirSync(OUT, { recursive: true });

const store = await loadCardStore([
  ...unitPsdLayerAssets(),
  ...Array.from({ length: 29 }, (_, index) => `enemy/baked/armour/${index + 1}.png`),
]);

const report = { date: '2026-12-13', box: UNIT_MAGIC_BG.box, cases: [] };

function render(record) {
  const { ops, warnings } = unitCardOps(record, (w, h) => createCanvas(w, h), store);
  const canvas = createCanvas(822, 1122);
  const ctx = canvas.getContext('2d');
  for (const op of ops) op.draw(ctx);
  const bands = ops.filter((op) => op.key.startsWith('magic-bg.'));
  return {
    canvas,
    warnings,
    bands: bands.map((op) => ({ key: op.key, y: op.box?.y, height: op.box?.height })),
    ornaments: ops.some((op) => op.key === 'magic-bg-ornaments'),
  };
}

function base(overrides) {
  return {
    schemaVersion: 1,
    id: 'case',
    number: 'U01',
    title: '勇者',
    tier: 'basic',
    cost: 5,
    level: 1,
    armour: 4,
    effects: ['效果文字。'],
    effectMagic: [null],
    ...overrides,
  };
}

function sheet(file, title, subtitle, items, cols) {
  const cellW = 300;
  const cellH = 436;
  const gap = 14;
  const header = 74;
  const rows = Math.ceil(items.length / cols);
  const sheetCanvas = createCanvas(24 + cols * cellW + (cols - 1) * gap, header + rows * (cellH + 30));
  const ctx = sheetCanvas.getContext('2d');
  ctx.fillStyle = '#14151a';
  ctx.fillRect(0, 0, sheetCanvas.width, sheetCanvas.height);
  ctx.fillStyle = '#f5d98b';
  ctx.font = 'bold 21px "Microsoft YaHei", sans-serif';
  ctx.fillText(title, 16, 30);
  ctx.fillStyle = '#9aa0ae';
  ctx.font = '13px "Microsoft YaHei", sans-serif';
  ctx.fillText(subtitle, 16, 54);
  items.forEach((item, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = 12 + col * (cellW + gap);
    const y = header + row * (cellH + 30);
    ctx.drawImage(item.canvas, x, y, cellW, cellH);
    ctx.fillStyle = '#f5d98b';
    ctx.font = 'bold 15px "Microsoft YaHei", sans-serif';
    ctx.fillText(item.label, x + 4, y + cellH + 20);
  });
  fs.writeFileSync(path.join(OUT, file), sheetCanvas.toBuffer('image/png'));
  console.log('写出', path.join(OUT, file));
}

/* ---------- 01 四色 · 单一效果 ---------- */
const four = ['red', 'white', 'green', 'blue'].map((color) => {
  const result = render(
    base({
      effects: ['在任何突袭或攻击其他玩家时，你必须支付2点影响力才能激活这支部队。'],
      effectMagic: [color],
    }),
  );
  report.cases.push({ case: `single-${color}`, ...purge(result), label: UNIT_MAGIC_LABEL[color].zh });
  return { canvas: result.canvas, label: `${UNIT_MAGIC_LABEL[color].zh} · 单一效果铺满整块对话框` };
});
sheet(
  '01_四色_单一效果.png',
  '2026-12-13 部队效果魔力底色：四色（单一效果 = 整块对话框）',
  `色带盒 y ${UNIT_MAGIC_BG.box.top}..${UNIT_MAGIC_BG.box.bottom}；只有一条效果时整块铺满，和作者样张一致`,
  four,
  4,
);

/* ---------- 02 多效果切割 ---------- */
const cuts = [];
for (const count of [1, 2, 3, 4]) {
  const effects = [
    '在任何突袭或攻击其他玩家时，你必须支付2点影响力才能激活这支部队。',
    '攻击或格挡5。',
    '冰火攻击6。',
    '影响力5。如果用于交涉，声誉+1。',
  ].slice(0, count);
  const colors = [null, 'red', 'blue', 'white'].slice(0, count);
  const result = render(base({ effects, effectMagic: colors }));
  report.cases.push({ case: `count-${count}`, ...purge(result), label: `${count} 条` });
  cuts.push({
    canvas: result.canvas,
    label: `${count} 条效果 · ${result.bands.length} 条色带`,
  });
}
sheet(
  '02_多效果切割_1到4条.png',
  '2026-12-13 部队效果魔力底色：多效果按分割线切割',
  '色带边界 = 效果分割线中心；第一条到对话框顶、最后一条到底；没选魔力的效果保持羊皮纸',
  cuts,
  4,
);

/* ---------- 03 基础 / 高级 / 无魔力 ---------- */
const tiers = [
  render(base({ tier: 'basic', effects: ['攻击或格挡5。', '冰火攻击6。'], effectMagic: ['red', 'blue'] })),
  render(base({ tier: 'advanced', level: 2, effects: ['攻击或格挡5。', '冰火攻击6。'], effectMagic: ['red', 'blue'] })),
  render(base({ effects: ['攻击或格挡5。', '冰火攻击6。'], effectMagic: [null, null] })),
];
report.cases.push({ case: 'basic', ...purge(tiers[0]) });
report.cases.push({ case: 'advanced', ...purge(tiers[1]) });
report.cases.push({ case: 'no-magic', ...purge(tiers[2]) });
sheet(
  '03_基础与高级_对照.png',
  '2026-12-13 部队效果魔力底色：基础(银) / 高级(金) / 无魔力对照',
  '装饰覆盖用的是本 tier 自己的牌框，所以高级卡是金藤蔓、基础卡是银藤蔓；无魔力时逐层与旧版一致',
  [
    { canvas: tiers[0].canvas, label: '基础部队（银框）' },
    { canvas: tiers[1].canvas, label: '高级部队（金框）' },
    { canvas: tiers[2].canvas, label: '无魔力（对照）' },
  ],
  3,
);

function purge(result) {
  return { warnings: result.warnings, bands: result.bands, ornaments: result.ornaments };
}

/* ---------- 04 分界线渐隐放大 ---------- */
// 2 条效果：分割线 (660+1040)/2 = 850；渐隐 40 → 810..850
const fadeUp = render(base({ effects: ['上面一条效果。', '下面一条效果。'], effectMagic: ['red', 'blue'] }));
const fadeToPlain = render(base({ effects: ['上面一条效果。', '下面一条效果。'], effectMagic: ['red', null] }));
report.cases.push({ case: 'fade-both-magic', ...purge(fadeUp) });
report.cases.push({ case: 'fade-to-plain', ...purge(fadeToPlain) });

const ZOOM = { x: 60, y: 760, w: 740, h: 200 };
const zoomScale = 1.4;
const zoomRows = [
  { canvas: fadeUp.canvas, label: '两侧都有魔力：颜色在分割线上交叉溶解，中间不露羊皮纸' },
  { canvas: fadeToPlain.canvas, label: '下一条没有魔力：自然淡回羊皮纸' },
];
const zoomSheet = createCanvas(
  24 + zoomRows.length * (ZOOM.w * zoomScale + 16),
  96 + ZOOM.h * zoomScale + 30,
);
const zctx = zoomSheet.getContext('2d');
zctx.fillStyle = '#14151a';
zctx.fillRect(0, 0, zoomSheet.width, zoomSheet.height);
zctx.fillStyle = '#f5d98b';
zctx.font = 'bold 21px "Microsoft YaHei", sans-serif';
zctx.fillText('2026-12-13 分界线渐隐（放大 1.4×）', 16, 30);
zctx.fillStyle = '#9aa0ae';
zctx.font = '13px "Microsoft YaHei", sans-serif';
zctx.fillText('上一条的渐隐以分割线为中点（上下各 20px，共 40px）；下一条向上多铺半条渐隐区当不透明底，两色之间合成 alpha 恒为 1', 16, 54);
zoomRows.forEach((row, index) => {
  const x = 12 + index * (ZOOM.w * zoomScale + 16);
  const y = 96;
  zctx.drawImage(row.canvas, ZOOM.x, ZOOM.y, ZOOM.w, ZOOM.h, x, y, ZOOM.w * zoomScale, ZOOM.h * zoomScale);
  zctx.fillStyle = '#f5d98b';
  zctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
  zctx.fillText(row.label, x, y - 12);
});
fs.writeFileSync(path.join(OUT, '08_分线渐隐_放大.png'), zoomSheet.toBuffer('image/png'));
console.log('写出', path.join(OUT, '08_分线渐隐_放大.png'));

fs.writeFileSync(path.join(OUT, '00_验收报告.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log('写出', path.join(OUT, '00_验收报告.json'));
