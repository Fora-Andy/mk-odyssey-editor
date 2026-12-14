/** 2026-11-27 区域规则修订：左右防御、屏障、奖励复合布局实图矩阵。 */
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
  shapeOverlapRatio,
  visibleBoundsOf,
} from '../../../src/core/geometry';
import type { EnemyRecord } from '../../../src/core/types';
import type { AssetStore } from '../../../src/core/renderer';

const PROJECT = 'F:/dsh/MK/生成器/卡牌图片生成器';
const OUT = path.join(PROJECT, 'docs/00_冲压预览/2026-11-27_区域规则修订');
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

function base(id: string): EnemyRecord {
  const result = clone(GHOST);
  delete result.overrides;
  delete result.slotIcons;
  delete result.decorations;
  result.id = `region-${id}`;
  result.number = id;
  result.name = id;
  result.attacks = [{ element: 'physical', value: 2, abilities: [] }];
  result.attackAbilities = [];
  result.defence = { resistances: [], abilities: [] };
  result.rewards = { renown: 2 };
  result.summons = [];
  return result;
}

const CASES: { id: string; label: string; mutate: (r: EnemyRecord) => void }[] = [
  { id: 'L1', label: '左侧 1：贪婪', mutate: (r) => { r.defence.abilities = ['def.greed']; } },
  { id: 'L2', label: '左侧 2：贪婪＋自爆', mutate: (r) => { r.defence.abilities = ['def.greed', 'def.selfDestruct']; } },
  { id: 'L3', label: '左侧 3：贪婪＋自爆＋黑夜', mutate: (r) => { r.defence.abilities = ['def.greed', 'def.selfDestruct', 'def.nightChild']; } },
  { id: 'R1', label: '右侧 1：毅力', mutate: (r) => { r.defence.abilities = ['def.perseverance']; } },
  { id: 'R2', label: '右侧 2：毅力＋感知', mutate: (r) => { r.defence.abilities = ['def.perseverance', 'def.sense']; } },
  { id: 'R3', label: '右侧 3：毅力＋感知＋稀缺', mutate: (r) => { r.defence.abilities = ['def.perseverance', 'def.sense', 'def.scarcity']; } },
  { id: 'LR3', label: '左右各 3：固定槽兼容', mutate: (r) => { r.defence.abilities = ['def.greed', 'def.selfDestruct', 'def.nightChild', 'def.perseverance', 'def.sense', 'def.scarcity']; } },
  { id: 'CITY_GUARD', label: '无城防＋左 2／守卫＋右 2', mutate: (r) => { r.defence = { resistances: [], fakeCityDefence: true, guard: 2, abilities: ['def.greed', 'def.selfDestruct', 'def.sense', 'def.resistant'] }; } },
  { id: 'BARRIER', label: '屏障＝攻击能力：中／下／上', mutate: (r) => { r.attackAbilities = ['ability.steal', 'def.barrier', 'ability.fast']; } },
  { id: 'SECT_WEB', label: '派系＋蛛网＋双召唤：派系在上', mutate: (r) => { r.rewards = { renown: 2, sect: 'sect.element', spiderWebs: 1 }; r.summons = [{ color: 'green', count: 0 }, { color: 'blue', count: 1 }]; } },
  { id: 'REP_POS_SECT', label: '正声誉＋派系：拇指上左侧', mutate: (r) => { r.rewards = { renown: 2, reputation: 1, sect: 'sect.element' }; } },
  { id: 'REP_NEG_SECT', label: '负声誉＋派系：手腕下左侧', mutate: (r) => { r.rewards = { renown: 2, reputation: -1, sect: 'sect.element' }; } },
  { id: 'REP_POS_DARK', label: '正声誉＋黑暗派系', mutate: (r) => { r.rewards = { renown: 2, reputation: 1, sect: 'sect.dark' }; } },
  { id: 'REP_NEG_COUNCIL', label: '负声誉＋议会派系', mutate: (r) => { r.rewards = { renown: 2, reputation: -1, sect: 'sect.council' }; } },
  { id: 'REP_POS_WEB', label: '正声誉＋蛛网：拇指上左侧', mutate: (r) => { r.rewards = { renown: 2, reputation: 1, spiderWebs: 1 }; } },
  { id: 'REP_NEG_WEB', label: '负声誉＋蛛网：手腕下左侧', mutate: (r) => { r.rewards = { renown: 2, reputation: -1, spiderWebs: 1 }; } },
  { id: 'GUARD_SET', label: '守卫填写 2', mutate: (r) => { r.defence.guard = 2; } },
  { id: 'GUARD_CLEARED', label: '守卫清空：旧 def.0 不复活', mutate: (r) => { r.overrides = [{ key: 'def.0', x: 271, y: 101, width: 34, height: 44 }]; } },
];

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
  const sub = 42;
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
    label(ctx, item.title, x + 8, y + 10, 15);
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
    const relevant = /^(def\.|fakeCity\.|attackAbility\.|reputation|sect|web)/.test(placement.key);
    if (!relevant) continue;
    const shape = visibleBoundsOf(placement.iconId, placement);
    if (!shape) continue;
    ctx.save();
    ctx.strokeStyle = /^attackAbility/.test(placement.key) ? '#fff200' : '#00f6ff';
    ctx.lineWidth = 1.5;
    polygon(ctx, shape.hull);
    ctx.restore();
  }
  return out;
}

const report: Record<string, unknown> = {};
const designPanels: { canvas: any; title: string }[] = [];
const cutPanels: { canvas: any; title: string }[] = [];
const guidePanels: { canvas: any; title: string }[] = [];
let failures = 0;

for (const testCase of CASES) {
  const input = base(testCase.id);
  testCase.mutate(input);
  const { vm, warnings } = buildEnemyViewModel(input);
  const design = renderDesign(input, store, create);
  const cut = renderPunch(input, store, { mode: 'cut', dpi: 300 }, create);
  const guided = guides(design.canvas, vm);
  const inspected = vm.placements.filter((p) =>
    /^(def\.|fakeCity\.|attackAbility\.|reputation|sect|web)/.test(p.key),
  );
  const outside = inspected.filter((p) => {
    if (p.key === 'fakeCity.cross') return false;
    const shape = visibleBoundsOf(p.iconId, p);
    return shape && !isInsideSafeCircle(shape);
  });
  const overlaps: unknown[] = [];
  for (const key of ['sect', 'web'] as const) {
    const companion = vm.placements.find((p) => p.key === key);
    const rep = vm.placements.find((p) => p.key === 'reputation');
    if (!companion || !rep) continue;
    const ratio = shapeOverlapRatio(visibleBoundsOf(companion.iconId, companion)!, visibleBoundsOf(rep.iconId, rep)!);
    overlaps.push({ pair: `reputation+${key}`, ratio });
    if (ratio > 0.2) failures += 1;
  }
  if (outside.length || vm.layoutIssues?.length) failures += 1;
  report[testCase.id] = {
    label: testCase.label,
    issues: vm.layoutIssues ?? [],
    warnings: [...warnings, ...design.warnings],
    outside: outside.map((p) => p.key),
    overlaps,
    placements: inspected.map((p) => ({ key: p.key, iconId: p.iconId, x: p.x, y: p.y, width: p.width, height: p.height, z: p.z })),
  };
  fs.writeFileSync(path.join(OUT, `${testCase.id}_461.png`), design.canvas.toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `${testCase.id}_裁切378.png`), cut.canvas.toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `${testCase.id}_辅助线.png`), guided.toBuffer('image/png'));
  designPanels.push({ canvas: design.canvas, title: testCase.label });
  cutPanels.push({ canvas: cut.canvas, title: testCase.label });
  guidePanels.push({ canvas: guided, title: testCase.label });
}

for (let page = 0; page < Math.ceil(CASES.length / 6); page += 1) {
  const start = page * 6;
  fs.writeFileSync(path.join(OUT, `区域矩阵_设计_${page + 1}.png`), grid(designPanels.slice(start, start + 6), `区域规则实图：第 ${page + 1} 页`).toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `区域矩阵_裁切_${page + 1}.png`), grid(cutPanels.slice(start, start + 6), `区域规则正式裁切：第 ${page + 1} 页`).toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `区域矩阵_辅助线_${page + 1}.png`), grid(guidePanels.slice(start, start + 6), '青=防御／底部凸包，黄=攻击能力；红=裁切圆').toBuffer('image/png'));
}

fs.writeFileSync(path.join(OUT, '区域规则验收.json'), JSON.stringify({ failures, cases: report }, null, 2));
console.log(JSON.stringify({ cases: CASES.length, failures, output: OUT }, null, 2));
for (const [id, data] of Object.entries(report)) {
  const item = data as { issues: unknown[]; outside: string[]; overlaps: unknown[] };
  console.log(id, JSON.stringify({ issues: item.issues, outside: item.outside, overlaps: item.overlaps }));
}
process.exitCode = failures ? 1 : 0;
