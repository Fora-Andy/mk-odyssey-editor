/** 双段共线／圆界返修：461、378 与诊断对照图。 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { importFactTable } from '../../../src/core/import/factTable';
import { renderDesign, renderPunch } from '../../../src/core/render-canvas';
import { buildEnemyViewModel } from '../../../src/types/enemy/adapter';
import { GHOST } from '../../../src/data/enemies';
import { ICONS } from '../../../src/core/icons';
import { allBakedAssets } from '../../../src/core/baked';
import { allRenownAssets } from '../../../src/core/renown';
import {
  boxForVisibleCenter,
  circleGapOfBounds,
  CUT_RADIUS,
  DESIGN_CENTER,
  isInsideSafeCircle,
  SAFE_RADIUS,
  shapeOverlapRatio,
  visibleBoundsOf,
} from '../../../src/core/geometry';
import { ATTACK_ICON, ATTACK_REFERENCE } from '../../../src/types/enemy/attack-geometry';
import type { AttackElement, EnemyRecord } from '../../../src/core/types';
import type { AssetStore } from '../../../src/core/renderer';

const PROJECT = 'F:/dsh/MK/生成器/卡牌图片生成器';
const OUT = path.join(PROJECT, 'docs/00_冲压预览/2026-11-27_双段共线与圆界返修');
const AUTHOR = path.join(PROJECT, 'docs/00_冲压预览/2026-11-27_三区域返修');
const CSV = 'F:/dsh/MK/奥德赛/MK敌人数据_事实列_2026-11-17.csv';
const FONT_ZH = 'Microsoft YaHei';
GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', FONT_ZH);
GlobalFonts.registerFromPath('C:/Windows/Fonts/ariblk.ttf', 'Arial Black');
GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei');
GlobalFonts.registerFromPath(
  path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft/Windows/Fonts/Bangle-Normal.ttf'),
  'Bangle Normal',
);
fs.mkdirSync(OUT, { recursive: true });

const images = new Map<string, unknown>();
const assetPaths = new Set<string>([
  ...Object.values(ICONS).map((i) => i.asset),
  ...allBakedAssets(),
  ...allRenownAssets(),
  'enemy/base/01_ghost.png',
]);
for (let n = 1; n <= 110; n += 1) assetPaths.add(`enemy/base/imported/${String(n).padStart(2, '0')}.png`);
for (const asset of assetPaths) {
  try { images.set(asset, await loadImage(path.join(PROJECT, 'public/assets', asset))); } catch { /* 缺图由渲染器报告 */ }
}
const store: AssetStore = { get: (p) => images.get(p) as never };
const imported = importFactTable(fs.readFileSync(CSV, 'utf8'));
const importedByNumber = new Map(imported.records.map((r) => [r.number, r]));
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function baseRecord(): EnemyRecord {
  const r = clone(GHOST);
  delete r.overrides;
  delete r.slotIcons;
  delete r.decorations;
  r.attacks = [];
  r.attackAbilities = [];
  r.defence = { resistances: [], abilities: [] };
  r.rewards = {};
  r.summons = [];
  return r;
}

function attacks(elements: AttackElement[]) {
  return elements.map((element, i) => ({ element, value: [2, 1, 4][i], abilities: [] }));
}

function render(record: EnemyRecord) {
  const { vm, warnings } = buildEnemyViewModel(record);
  const design = renderDesign(record, store, (w, h) => createCanvas(w, h));
  const cut = renderPunch(record, store, { mode: 'cut', dpi: 300 }, (w, h) => createCanvas(w, h));
  return { vm, warnings: [...warnings, ...design.warnings], design: design.canvas, cut: cut.canvas };
}

function write(canvas: any, name: string): void {
  fs.writeFileSync(path.join(OUT, `${name}.png`), canvas.toBuffer('image/png'));
}

function label(ctx: any, text: string, x: number, y: number, size = 18): void {
  ctx.save();
  ctx.font = `${size}px "${FONT_ZH}"`;
  ctx.fillStyle = '#f2e6c8';
  ctx.textBaseline = 'top';
  ctx.fillText(text, x, y);
  ctx.restore();
}

function grid(items: { canvas: any; title: string }[], title: string, columns = 2): any {
  const gap = 12;
  const head = 42;
  const sub = 34;
  const cellW = Math.max(...items.map((item) => item.canvas.width));
  const cellH = Math.max(...items.map((item) => item.canvas.height));
  const rows = Math.ceil(items.length / columns);
  const canvas = createCanvas(columns * cellW + (columns - 1) * gap, head + rows * (sub + cellH + gap));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1c1a17';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  label(ctx, title, 12, 9, 21);
  items.forEach((item, index) => {
    const x = (index % columns) * (cellW + gap);
    const y = head + Math.floor(index / columns) * (sub + cellH + gap);
    ctx.fillStyle = '#2a2620';
    ctx.fillRect(x, y, cellW, sub);
    label(ctx, item.title, x + 9, y + 6, 16);
    ctx.drawImage(item.canvas, x, y + sub);
  });
  return canvas;
}

function polygon(ctx: any, points: { x: number; y: number }[]): void {
  ctx.beginPath();
  points.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
  ctx.closePath();
  ctx.stroke();
}

function circles(ctx: any): void {
  ctx.save();
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,55,55,.95)';
  ctx.beginPath(); ctx.arc(DESIGN_CENTER, DESIGN_CENTER, CUT_RADIUS, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,60,220,.9)';
  ctx.beginPath(); ctx.arc(DESIGN_CENTER, DESIGN_CENTER, SAFE_RADIUS, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function guides(canvas: any, record: EnemyRecord): any {
  const out = createCanvas(canvas.width, canvas.height);
  const ctx = out.getContext('2d');
  ctx.drawImage(canvas, 0, 0);
  circles(ctx);
  const { vm } = buildEnemyViewModel(record);
  const attacks = vm.placements.filter((p) => /^attack\.\d+$/.test(p.key));
  const bounds = attacks.map((p) => visibleBoundsOf(p.iconId, p)!);
  if (bounds.length === 2) {
    ctx.save();
    ctx.strokeStyle = 'rgba(0,255,245,.95)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath(); ctx.moveTo(bounds[0].center.x, 80); ctx.lineTo(bounds[0].center.x, 390); ctx.stroke();
    ctx.restore();
  }
  bounds.forEach((b, i) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,225,0,.9)';
    ctx.lineWidth = 1.5;
    polygon(ctx, b.hull);
    ctx.strokeStyle = 'rgba(0,255,245,1)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(b.center.x - 7, b.center.y); ctx.lineTo(b.center.x + 7, b.center.y);
    ctx.moveTo(b.center.x, b.center.y - 7); ctx.lineTo(b.center.x, b.center.y + 7);
    ctx.stroke();
    ctx.font = `12px "${FONT_ZH}"`;
    ctx.fillStyle = '#fff';
    ctx.fillText(`${i + 1}: (${b.center.x.toFixed(1)},${b.center.y.toFixed(1)}) gap=${circleGapOfBounds(b).toFixed(1)}`, 8, 8 + i * 16);
    ctx.restore();
  });
  return out;
}

function metrics(record: EnemyRecord) {
  const { vm, warnings } = buildEnemyViewModel(record);
  const placements = vm.placements.filter((p) => /^attack\.\d+$/.test(p.key));
  const bounds = placements.map((p) => visibleBoundsOf(p.iconId, p)!);
  let maxOverlap = 0;
  for (let i = 0; i < bounds.length; i += 1) for (let j = i + 1; j < bounds.length; j += 1) {
    maxOverlap = Math.max(maxOverlap, shapeOverlapRatio(bounds[i], bounds[j]));
  }
  return {
    centers: bounds.map((b) => b.center),
    centerXDelta: bounds.length === 2 ? Math.abs(bounds[0].center.x - bounds[1].center.x) : undefined,
    gaps: bounds.map(circleGapOfBounds),
    allInsideSafeCircle: bounds.every(isInsideSafeCircle),
    maxOverlap,
    issues: vm.layoutIssues ?? [],
    warnings,
  };
}

const DOUBLE: AttackElement[][] = [
  ['fire', 'ice'], ['ice', 'fire'],
  ['physical', 'fire'], ['fire', 'physical'],
  ['physical', 'ice'], ['ice', 'physical'],
  ['coldfire', 'ice'], ['ice', 'ice'],
];
const TRIPLE: AttackElement[][] = [
  ['physical', 'fire', 'ice'], ['fire', 'coldfire', 'ice'],
  ['fire', 'ice', 'physical'], ['physical', 'physical', 'physical'],
];
const report: Record<string, unknown> = { double: {}, triple: {}, regression: {} };

function genericRecord(elements: AttackElement[], prefix: string): EnemyRecord {
  return { ...baseRecord(), id: `${prefix}-${elements.join('-')}`, number: prefix, name: elements.join('＋'), attacks: attacks(elements) };
}

for (const [kind, cases] of [['D', DOUBLE], ['T', TRIPLE]] as const) {
  const cutPanels: { canvas: any; title: string }[] = [];
  const guidePanels: { canvas: any; title: string }[] = [];
  cases.forEach((elements, index) => {
    const record = genericRecord(elements, `${kind}${index + 1}`);
    const result = render(record);
    const name = `${kind}${index + 1}_${elements.join('+')}`;
    const data = metrics(record);
    if (data.issues.length) throw new Error(`${name}: ${JSON.stringify(data.issues)}`);
    if (!data.allInsideSafeCircle) throw new Error(`${name}: 越过安全圆`);
    if (elements.length === 2 && (data.centerXDelta ?? 99) > 0.5) throw new Error(`${name}: 双段不共线`);
    (report[kind === 'D' ? 'double' : 'triple'] as Record<string, unknown>)[name] = data;
    write(result.design, `${name}_461`);
    write(result.cut, `${name}_裁切378`);
    write(guides(result.design, record), `${name}_辅助线`);
    cutPanels.push({ canvas: result.cut, title: name });
    guidePanels.push({ canvas: guides(result.design, record), title: name });
  });
  for (let page = 0; page < Math.ceil(cases.length / 4); page += 1) {
    const start = page * 4;
    write(grid(cutPanels.slice(start, start + 4), `${kind === 'D' ? '双段' : '三段'}正式裁切 378：第 ${page + 1} 页`), `${kind}_裁切总览_${page + 1}`);
    write(grid(guidePanels.slice(start, start + 4), `${kind === 'D' ? '双段' : '三段'}诊断：红=裁切圆，青=实际中心，黄=凸包`), `${kind}_辅助线总览_${page + 1}`);
  }
}

// 与用户截图同类的双冰：复现旧 x=102/91，对照当前共线结果。
{
  const current = genericRecord(['ice', 'ice'], 'compare');
  const old = clone(current);
  old.overrides = [102, 91].map((x, i) => {
    const box = boxForVisibleCenter(ATTACK_ICON.ice!, ATTACK_REFERENCE.ice[2], { x, y: [182, 287][i] })!;
    return { key: `attack.${i}`, ...box };
  });
  write(grid([
    { canvas: guides(render(old).design, old), title: '修复前：可见中心 x=102／91，第二段越圆' },
    { canvas: guides(render(current).design, current), title: '修复后：实际可见中心同 x，凸包在安全圆内' },
  ], '双寒冰：用户反馈问题修复前后'), '双寒冰_修复前后对照');
}

for (const number of ['13', '18', '45', '59', '62', '65', '68', '75']) {
  const source = importedByNumber.get(number);
  if (!source) throw new Error(`事实表缺少 ${number}`);
  const record = clone(source);
  delete record.overrides;
  const result = render(record);
  (report.regression as Record<string, unknown>)[number] = metrics(record);
  write(result.design, `R_${number}_461`);
  write(result.cut, `R_${number}_裁切378`);
  write(guides(result.design, record), `R_${number}_辅助线`);
  const authorPath = path.join(AUTHOR, `作者PSD_${number}.png`);
  if (fs.existsSync(authorPath)) {
    const author = await loadImage(authorPath);
    write(grid([
      { canvas: author, title: `${number} 作者 PSD（历史参考）` },
      { canvas: result.design, title: `${number} 当前无覆盖自动` },
    ], `${number} 作者参考 vs 当前自动（尺寸不缩，位置满足新规则）`), `R_${number}_作者对照`);
  }
}

const regressionNumbers = ['13', '18', '45', '59', '62', '65', '68', '75'];
for (let page = 0; page < 2; page += 1) {
  const items = regressionNumbers.slice(page * 4, page * 4 + 4).map((number) => {
    const record = clone(importedByNumber.get(number)!);
    delete record.overrides;
    const result = render(record);
    return { canvas: guides(result.design, record), title: `${number} ${record.name}` };
  });
  write(grid(items, `签名回归诊断 ${page + 1}：45 为四段特例，65 的右侧跨区警告不属于左攻击`), `R_辅助线总览_${page + 1}`);
}

fs.writeFileSync(path.join(OUT, '几何验收数据.json'), JSON.stringify(report, null, 2));
console.log('output:', OUT);
console.log('png files:', fs.readdirSync(OUT).filter((name) => name.endsWith('.png')).length);
for (const [name, data] of Object.entries(report.double)) {
  const m = data as ReturnType<typeof metrics>;
  console.log(name, `dx=${m.centerXDelta?.toFixed(3)}`, `gaps=${m.gaps.map((g) => g.toFixed(2)).join('/')}`, `overlap=${(m.maxOverlap * 100).toFixed(2)}%`);
}
