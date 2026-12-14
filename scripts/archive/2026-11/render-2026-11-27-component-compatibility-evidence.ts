/** 跨组件避障：无／单／双召唤与多种攻击的实图验收矩阵。 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { renderDesign, renderPunch } from '../../../src/core/render-canvas';
import { buildEnemyViewModel } from '../../../src/types/enemy/adapter';
import { GHOST } from '../../../src/data/enemies';
import { ICONS } from '../../../src/core/icons';
import { allBakedAssets } from '../../../src/core/baked';
import { allRenownAssets } from '../../../src/core/renown';
import {
  CUT_RADIUS,
  DESIGN_CENTER,
  SAFE_RADIUS,
  circleGapOfBounds,
  isInsideSafeCircle,
  shapeOverlapRatio,
  visibleBoundsOf,
} from '../../../src/core/geometry';
import type { AttackElement, EnemyRecord } from '../../../src/core/types';
import type { AssetStore } from '../../../src/core/renderer';

const PROJECT = 'F:/dsh/MK/生成器/卡牌图片生成器';
const OUT = path.join(PROJECT, 'docs/00_冲压预览/2026-11-27_组件兼容返修');
const FONT_ZH = 'Microsoft YaHei';
GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', FONT_ZH);
GlobalFonts.registerFromPath('C:/Windows/Fonts/ariblk.ttf', 'Arial Black');
GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei');
GlobalFonts.registerFromPath(path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft/Windows/Fonts/Bangle-Normal.ttf'), 'Bangle Normal');
fs.mkdirSync(OUT, { recursive: true });

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const images = new Map<string, unknown>();
const assets = new Set<string>([
  ...Object.values(ICONS).map((icon) => icon.asset),
  ...allBakedAssets(),
  ...allRenownAssets(),
  'enemy/base/01_ghost.png',
]);
for (const asset of assets) {
  try { images.set(asset, await loadImage(path.join(PROJECT, 'public/assets', asset))); } catch { /* 渲染器报告缺图 */ }
}
const store: AssetStore = { get: (asset) => images.get(asset) as never };
const create = (width: number, height: number) => createCanvas(width, height);

function entries(elements: AttackElement[]) {
  return elements.map((element, i) => ({ element, value: [2, 1, 1][i], abilities: [] }));
}

function record(id: string, elements: AttackElement[], summons: 0 | 1 | 2): EnemyRecord {
  const result = clone(GHOST);
  delete result.overrides;
  delete result.slotIcons;
  delete result.decorations;
  result.id = id;
  result.number = id;
  result.name = id;
  result.attacks = entries(elements);
  result.attackAbilities = ['ability.fast'];
  result.defence = { resistances: ['ice', 'fire'], abilities: [] };
  result.rewards = { renown: 2 };
  result.summons = Array.from({ length: summons }, (_, i) => ({ color: 'green' as const, count: i as 0 | 1 }));
  return result;
}

function label(ctx: any, text: string, x: number, y: number, size = 17): void {
  ctx.save();
  ctx.font = `${size}px "${FONT_ZH}"`;
  ctx.fillStyle = '#f5ead2';
  ctx.textBaseline = 'top';
  ctx.fillText(text, x, y);
  ctx.restore();
}

function grid(items: { canvas: any; title: string }[], title: string, columns = 3): any {
  const gap = 12;
  const head = 44;
  const sub = 38;
  const cellW = Math.max(...items.map((item) => item.canvas.width));
  const cellH = Math.max(...items.map((item) => item.canvas.height));
  const rows = Math.ceil(items.length / columns);
  const canvas = createCanvas(columns * cellW + (columns - 1) * gap, head + rows * (sub + cellH + gap));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#191714';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  label(ctx, title, 12, 9, 21);
  items.forEach((item, index) => {
    const x = (index % columns) * (cellW + gap);
    const y = head + Math.floor(index / columns) * (sub + cellH + gap);
    ctx.fillStyle = '#2b2721';
    ctx.fillRect(x, y, cellW, sub);
    label(ctx, item.title, x + 8, y + 8, 15);
    ctx.drawImage(item.canvas, x, y + sub);
  });
  return canvas;
}

function polygon(ctx: any, points: { x: number; y: number }[]): void {
  ctx.beginPath();
  points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
  ctx.closePath();
  ctx.stroke();
}

function guides(canvas: any, vm: ReturnType<typeof buildEnemyViewModel>['vm']): any {
  const out = createCanvas(canvas.width, canvas.height);
  const ctx = out.getContext('2d');
  ctx.drawImage(canvas, 0, 0);
  ctx.save();
  ctx.setLineDash([7, 5]);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,50,50,.9)';
  ctx.beginPath(); ctx.arc(DESIGN_CENTER, DESIGN_CENTER, CUT_RADIUS, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,60,220,.9)';
  ctx.beginPath(); ctx.arc(DESIGN_CENTER, DESIGN_CENTER, SAFE_RADIUS, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  for (const placement of vm.placements) {
    const isAttack = /^attack\.\d+$/.test(placement.key);
    const isBottom = /^(summon\.\d+|renown|infamy|reputation|sect|web)$/.test(placement.key);
    if (!isAttack && !isBottom) continue;
    const bounds = visibleBoundsOf(placement.iconId, placement);
    if (!bounds) continue;
    ctx.save();
    ctx.strokeStyle = isAttack ? '#fff200' : '#00f6ff';
    ctx.lineWidth = 2;
    polygon(ctx, bounds.hull);
    if (isAttack) {
      const index = Number(placement.key.split('.')[1]);
      ctx.fillStyle = '#fff';
      ctx.font = `12px "${FONT_ZH}"`;
      ctx.fillText(`${placement.key} (${bounds.center.x.toFixed(1)},${bounds.center.y.toFixed(1)})`, 7, 15 + index * 17);
    }
    ctx.restore();
  }
  return out;
}

const CASES: { id: string; label: string; elements: AttackElement[]; summons: 0 | 1 | 2 }[] = [
  { id: 'T0_物火物_无召唤', label: '物理＋火焰＋物理｜无召唤', elements: ['physical', 'fire', 'physical'], summons: 0 },
  { id: 'T1_物火物_单召唤', label: '物理＋火焰＋物理｜单召唤', elements: ['physical', 'fire', 'physical'], summons: 1 },
  { id: 'T2_物火物_双召唤', label: '物理＋火焰＋物理｜双召唤（作者反馈）', elements: ['physical', 'fire', 'physical'], summons: 2 },
  { id: 'M0_物火冰_无召唤', label: '物理＋火焰＋寒冰｜无召唤', elements: ['physical', 'fire', 'ice'], summons: 0 },
  { id: 'M1_物火冰_单召唤', label: '物理＋火焰＋寒冰｜单召唤', elements: ['physical', 'fire', 'ice'], summons: 1 },
  { id: 'M2_物火冰_双召唤', label: '物理＋火焰＋寒冰｜双召唤', elements: ['physical', 'fire', 'ice'], summons: 2 },
  { id: 'D0_火物_无召唤', label: '火焰＋物理｜无召唤', elements: ['fire', 'physical'], summons: 0 },
  { id: 'D1_火物_单召唤', label: '火焰＋物理｜单召唤', elements: ['fire', 'physical'], summons: 1 },
  { id: 'D2_火物_双召唤', label: '火焰＋物理｜双召唤', elements: ['fire', 'physical'], summons: 2 },
  { id: 'D3_物火_双召唤', label: '物理＋火焰｜双召唤', elements: ['physical', 'fire'], summons: 2 },
  { id: 'S_单物理_双召唤', label: '单物理｜双召唤', elements: ['physical'], summons: 2 },
  { id: 'R13_火冰_单召唤', label: '13 签名火冰｜单召唤', elements: ['fire', 'ice'], summons: 1 },
  { id: 'R18_三物理_无召唤', label: '18 签名三物理｜无召唤', elements: ['physical', 'physical', 'physical'], summons: 0 },
];

const report: Record<string, unknown> = {};
const cutPanels: { canvas: any; title: string }[] = [];
const guidePanels: { canvas: any; title: string }[] = [];
let feedbackDesign: any;

for (const testCase of CASES) {
  const input = record(testCase.id, testCase.elements, testCase.summons);
  const { vm, warnings } = buildEnemyViewModel(input);
  const design = renderDesign(input, store, create);
  const cut = renderPunch(input, store, { mode: 'cut', dpi: 300 }, create);
  const attacks = vm.placements.filter((p) => /^attack\.\d+$/.test(p.key));
  const bottom = vm.placements.filter((p) => /^(summon\.\d+|renown|infamy|reputation|sect|web)$/.test(p.key));
  const conflicts: unknown[] = [];
  for (const attack of attacks) {
    const a = visibleBoundsOf(attack.iconId, attack)!;
    if (!isInsideSafeCircle(a)) throw new Error(`${testCase.id} ${attack.key} 越圆`);
    for (const item of bottom) {
      const b = visibleBoundsOf(item.iconId, item);
      if (!b) continue;
      const overlap = shapeOverlapRatio(a, b);
      if (overlap > 0.01) conflicts.push({ attack: attack.key, bottom: item.key, overlap });
    }
  }
  const issues = vm.layoutIssues?.filter((issue) => issue.key === 'attack') ?? [];
  if (conflicts.length || issues.length) throw new Error(`${testCase.id}: ${JSON.stringify({ conflicts, issues })}`);
  const centers = attacks.map((p) => visibleBoundsOf(p.iconId, p)!.center);
  if (centers.length === 2 && Math.abs(centers[0].x - centers[1].x) > 0.5) throw new Error(`${testCase.id} 双段不共线`);
  report[testCase.id] = {
    centers,
    gaps: attacks.map((p) => circleGapOfBounds(visibleBoundsOf(p.iconId, p)!)),
    conflicts,
    issues,
    warnings: [...warnings, ...design.warnings],
  };
  fs.writeFileSync(path.join(OUT, `${testCase.id}_461.png`), design.canvas.toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `${testCase.id}_裁切378.png`), cut.canvas.toBuffer('image/png'));
  const guided = guides(design.canvas, vm);
  fs.writeFileSync(path.join(OUT, `${testCase.id}_辅助线.png`), guided.toBuffer('image/png'));
  cutPanels.push({ canvas: cut.canvas, title: testCase.label });
  guidePanels.push({ canvas: guided, title: testCase.label });
  if (testCase.id.startsWith('T2_')) feedbackDesign = design.canvas;
}

for (let page = 0; page < Math.ceil(CASES.length / 6); page += 1) {
  const start = page * 6;
  fs.writeFileSync(path.join(OUT, `组合矩阵_裁切_${page + 1}.png`), grid(cutPanels.slice(start, start + 6), `跨组件正式裁切：第 ${page + 1} 页`).toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `组合矩阵_辅助线_${page + 1}.png`), grid(guidePanels.slice(start, start + 6), '黄=攻击凸包，青=底部组件凸包；红=裁切圆').toBuffer('image/png'));
}

const before = await loadImage(path.join(OUT, '修复前_作者反馈同类_461.png'));
fs.writeFileSync(path.join(OUT, '作者反馈同类_修复前后对照.png'), grid([
  { canvas: before, title: '修复前：第三段压住双召唤' },
  { canvas: feedbackDesign, title: '修复后：整组自适应避让，数字完整' },
], '作者反馈同类组合：修复前后', 2).toBuffer('image/png'));

const large = record('X75_三大型_单召唤', ['fire', 'coldfire', 'ice'], 1);
const largeVm = buildEnemyViewModel(large).vm;
const largeAttacks = largeVm.placements.filter((p) => /^attack\.\d+$/.test(p.key));
if (largeVm.layoutIssues?.some((issue) => issue.key === 'attack')) throw new Error('75 单召唤应有自动可行解');
for (const attack of largeAttacks) {
  if (!isInsideSafeCircle(visibleBoundsOf(attack.iconId, attack)!)) throw new Error('75 自动解越圆');
}
const largeDesign = renderDesign(large, store, create);
fs.writeFileSync(path.join(OUT, 'X75_三大型_单召唤_辅助线.png'), guides(largeDesign.canvas, largeVm).toBuffer('image/png'));
fs.writeFileSync(path.join(OUT, 'X75_三大型_单召唤_461.png'), largeDesign.canvas.toBuffer('image/png'));
report.X75_三大型_单召唤 = {
  centers: largeAttacks.map((p) => visibleBoundsOf(p.iconId, p)!.center),
  issues: [],
  allInsideSafeCircle: true,
};

fs.writeFileSync(path.join(OUT, '组件兼容验收.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ cases: CASES.length + 1, unsolvable: 0, output: OUT }, null, 2));
for (const [id, data] of Object.entries(report)) console.log(id, JSON.stringify(data));
