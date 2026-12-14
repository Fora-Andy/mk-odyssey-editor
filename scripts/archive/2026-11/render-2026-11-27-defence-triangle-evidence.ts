/** 2026-11-27 防御三角簇、共享容量与遁逸数字保护实图验收。 */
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
  isInsideSafeCircle,
  numberBoundsOf,
  rectCoveredRatio,
  visibleBoundsOf,
} from '../../../src/core/geometry';
import type { Box } from '../../../src/core/geometry';
import type { EnemyRecord, Placement } from '../../../src/core/types';
import type { AssetStore } from '../../../src/core/renderer';

const PROJECT = 'F:/dsh/MK/生成器/卡牌图片生成器';
const OUT = path.join(PROJECT, 'docs/00_冲压预览/2026-11-27_防御三角与遁逸返修');
const FONT_ZH = 'Microsoft YaHei';
GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', FONT_ZH);
GlobalFonts.registerFromPath('C:/Windows/Fonts/ariblk.ttf', 'Arial Black');
GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei');
GlobalFonts.registerFromPath(
  path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft/Windows/Fonts/Bangle-Normal.ttf'),
  'Bangle Normal',
);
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
  try {
    images.set(asset, await loadImage(path.join(PROJECT, 'public/assets', asset)));
  } catch { /* 渲染器会报告缺图 */ }
}
const store: AssetStore = { get: (asset) => images.get(asset) as never };
const create = (width: number, height: number) => createCanvas(width, height);

function base(id: string): EnemyRecord {
  const result = clone(GHOST);
  delete result.overrides;
  delete result.slotIcons;
  delete result.decorations;
  result.id = `defence-triangle-${id}`;
  result.number = id;
  result.name = id;
  result.attacks = [{ element: 'physical', value: 2, abilities: [] }];
  result.attackAbilities = [];
  result.defence = { resistances: [], abilities: [] };
  result.rewards = { renown: 2 };
  result.summons = [];
  return result;
}

interface EvidenceCase {
  id: string;
  label: string;
  mutate: (record: EnemyRecord) => void;
  expectedIssue?: string;
}

const escapeRight = (resistances: EnemyRecord['defence']['resistances'], abilities: string[], guard?: number) =>
  (record: EnemyRecord) => {
    record.armour = { value: 5, variant: 'escape', second: 12 };
    record.defence = { resistances, abilities, guard };
  };

const CASES: EvidenceCase[] = [
  { id: 'L1', label: '左 1：贪婪', mutate: (r) => { r.defence.abilities = ['def.greed']; } },
  { id: 'L2', label: '左 2：贪婪＋自爆', mutate: (r) => { r.defence.abilities = ['def.greed', 'def.selfDestruct']; } },
  { id: 'L3', label: '左 3：贪婪＋自爆＋黑夜', mutate: (r) => { r.defence.abilities = ['def.greed', 'def.selfDestruct', 'def.nightChild']; } },
  { id: 'R1', label: '右 1：毅力', mutate: (r) => { r.defence.abilities = ['def.perseverance']; } },
  { id: 'R2', label: '右 2：毅力＋感知', mutate: (r) => { r.defence.abilities = ['def.perseverance', 'def.sense']; } },
  { id: 'R3', label: '右 3：毅力＋感知＋稀缺', mutate: (r) => { r.defence.abilities = ['def.perseverance', 'def.sense', 'def.scarcity']; } },
  { id: 'LR3', label: '左右各 3 项', mutate: (r) => { r.defence.abilities = ['def.greed', 'def.selfDestruct', 'def.nightChild', 'def.perseverance', 'def.sense', 'def.scarcity']; } },
  { id: 'MIXED', label: '火抗＋守卫＋感知', mutate: (r) => { r.defence = { resistances: ['fire'], guard: 2, abilities: ['def.sense'] }; } },
  { id: 'ESC_FIRE_GUARD', label: '遁逸＋火抗＋守卫', mutate: escapeRight(['fire'], [], 2) },
  { id: 'ESC_FIRE_RESISTANT', label: '遁逸＋火抗＋耐药性', mutate: escapeRight(['fire'], ['def.resistant']) },
  { id: 'ESC_ICE_SENSE', label: '遁逸＋冰抗＋感知', mutate: escapeRight(['ice'], ['def.sense']) },
  { id: 'ESC_LEFT3', label: '遁逸＋左侧 3 项', mutate: (r) => { r.armour = { value: 5, variant: 'escape', second: 12 }; r.defence.abilities = ['def.greed', 'def.selfDestruct', 'def.nightChild']; } },
  { id: 'ESC_CITY_LEFT', label: '遁逸＋无城防＋左 2＋右 2', mutate: (r) => { escapeRight(['fire'], ['def.sense'])(r); r.defence.fakeCityDefence = true; r.defence.abilities.push('def.greed', 'def.selfDestruct'); } },
  { id: 'ESC_OVERFLOW', label: '预期阻断：遁逸右侧 3 项', mutate: escapeRight(['fire'], ['def.sense'], 2), expectedIssue: 'defence.right' },
];

function label(ctx: any, text: string, x: number, y: number, size = 16): void {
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
  const sub = 40;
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
    label(ctx, item.title, x + 7, y + 10, 14);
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

function strokeRect(ctx: any, rect: Box | undefined): void {
  if (!rect) return;
  ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);
}

function defencePlacements(placements: Placement[]): Placement[] {
  return placements.filter((placement) => /^(def\.|fakeCity\.|resist\.)/.test(placement.key));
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
  for (const placement of defencePlacements(vm.placements)) {
    const shape = visibleBoundsOf(placement.iconId, placement);
    if (!shape) continue;
    ctx.save();
    ctx.strokeStyle = '#00f6ff';
    ctx.lineWidth = 1.5;
    polygon(ctx, shape.hull);
    ctx.restore();
  }
  ctx.save();
  ctx.strokeStyle = '#fff200';
  ctx.lineWidth = 1.5;
  for (const placement of vm.placements.filter((item) => item.key.startsWith('armour'))) {
    strokeRect(ctx, numberBoundsOf(placement.iconId, placement, placement.value));
  }
  ctx.restore();
  return out;
}

function topCrop(canvas: any): any {
  const out = createCanvas(390, 180);
  out.getContext('2d').drawImage(canvas, 35, 20, 390, 180, 0, 0, 390, 180);
  return out;
}

const report: Record<string, unknown> = {};
const cropPanels: { canvas: any; title: string }[] = [];
const designPanels: { canvas: any; title: string }[] = [];
const cutPanels: { canvas: any; title: string }[] = [];
let failures = 0;

for (const testCase of CASES) {
  const input = base(testCase.id);
  testCase.mutate(input);
  const { vm, warnings } = buildEnemyViewModel(input);
  const design = renderDesign(input, store, create);
  const cut = renderPunch(input, store, { mode: 'cut', dpi: 300 }, create);
  const guided = guides(design.canvas, vm);
  const inspected = defencePlacements(vm.placements);
  const outside = inspected.filter((placement) => {
    if (placement.key === 'fakeCity.cross') return false;
    const shape = visibleBoundsOf(placement.iconId, placement);
    return shape && !isInsideSafeCircle(shape);
  });
  const numberOverlaps: { icon: string; armour: string; ratio: number }[] = [];
  for (const placement of inspected) {
    const shape = visibleBoundsOf(placement.iconId, placement);
    if (!shape || placement.key === 'fakeCity.cross') continue;
    for (const armour of vm.placements.filter((item) => item.key.startsWith('armour'))) {
      const number = numberBoundsOf(armour.iconId, armour, armour.value);
      if (!number) continue;
      const ratio = rectCoveredRatio(shape, number);
      if (ratio > 0.0001) numberOverlaps.push({ icon: placement.key, armour: armour.key, ratio });
    }
  }
  const badNumbers = numberOverlaps.filter((item) => item.ratio > 0.01);
  const issues = vm.layoutIssues ?? [];
  const caseFailures: string[] = [];
  if (testCase.expectedIssue) {
    if (!issues.some((issue) => issue.key === testCase.expectedIssue)) caseFailures.push('缺少预期布局阻断');
  } else {
    if (issues.length) caseFailures.push('出现非预期布局阻断');
    if (outside.length) caseFailures.push('图标超出安全圆');
    if (badNumbers.length) caseFailures.push('遮挡护甲数字超过 1%');
  }
  failures += caseFailures.length;
  report[testCase.id] = {
    label: testCase.label,
    expectedIssue: testCase.expectedIssue,
    failures: caseFailures,
    issues,
    warnings: [...warnings, ...design.warnings],
    outside: outside.map((placement) => placement.key),
    numberOverlaps,
    placements: inspected.map((placement) => ({
      key: placement.key,
      iconId: placement.iconId,
      x: placement.x,
      y: placement.y,
      width: placement.width,
      height: placement.height,
      z: placement.z,
    })),
  };
  fs.writeFileSync(path.join(OUT, `${testCase.id}_461.png`), design.canvas.toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `${testCase.id}_裁切378.png`), cut.canvas.toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `${testCase.id}_辅助线.png`), guided.toBuffer('image/png'));
  cropPanels.push({ canvas: topCrop(guided), title: testCase.label });
  designPanels.push({ canvas: design.canvas, title: testCase.label });
  cutPanels.push({ canvas: cut.canvas, title: testCase.label });
}

for (let page = 0; page < Math.ceil(CASES.length / 6); page += 1) {
  const start = page * 6;
  fs.writeFileSync(path.join(OUT, `三角遁逸矩阵_顶部_${page + 1}.png`), grid(cropPanels.slice(start, start + 6), '青=防御凸包，黄=护甲数字；红=裁切圆，紫=安全圆').toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `三角遁逸矩阵_设计_${page + 1}.png`), grid(designPanels.slice(start, start + 6), `防御三角簇：第 ${page + 1} 页`).toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `三角遁逸矩阵_裁切_${page + 1}.png`), grid(cutPanels.slice(start, start + 6), `正式裁切：第 ${page + 1} 页`).toBuffer('image/png'));
}

fs.writeFileSync(path.join(OUT, '防御三角与遁逸验收.json'), JSON.stringify({ failures, cases: report }, null, 2));
console.log(JSON.stringify({ cases: CASES.length, failures, output: OUT }, null, 2));
for (const [id, data] of Object.entries(report)) {
  const item = data as { failures: string[]; issues: unknown[]; outside: string[]; numberOverlaps: unknown[] };
  console.log(id, JSON.stringify({ failures: item.failures, issues: item.issues, outside: item.outside, numberOverlaps: item.numberOverlaps }));
}
process.exitCode = failures ? 1 : 0;
