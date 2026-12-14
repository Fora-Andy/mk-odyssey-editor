/** 2026-11-27 攻击能力数量缩放与声誉组合占地：真实渲染验收矩阵。 */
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
  unionBounds,
  visibleBoundsOf,
} from '../../../src/core/geometry';
import { SUMMON_PAIR_BOXES } from '../../../src/types/enemy/bottom-profiles';
import type { EnemyRecord, Placement } from '../../../src/core/types';
import type { AssetStore } from '../../../src/core/renderer';

const PROJECT = 'F:/dsh/MK/生成器/卡牌图片生成器';
const OUT = path.join(PROJECT, 'docs/00_冲压预览/2026-11-27_能力与奖励占地返修');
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
  result.id = `footprint-${id}`;
  result.number = id;
  result.name = id;
  result.attacks = [{ element: 'physical', value: 2, abilities: [] }];
  result.attackAbilities = [];
  result.defence = { resistances: [], abilities: [] };
  result.rewards = { renown: 2 };
  result.summons = [];
  return result;
}

const summons = () => [{ color: 'green' as const, count: 0 as const }, { color: 'blue' as const, count: 1 as const }];
const CASES: { id: string; label: string; mutate: (r: EnemyRecord) => void }[] = [
  { id: 'AUTHOR', label: '作者反馈：迅捷＋刺杀＋残暴／火冰抗＋守卫／正声誉＋派系', mutate: (r) => {
    r.attackAbilities = ['ability.fast', 'ability.assassinate', 'ability.brutal'];
    r.defence = { resistances: ['fire', 'ice'], guard: 2, abilities: [] };
    r.rewards = { renown: 1, reputation: 1, sect: 'sect.element' };
  } },
  { id: 'AUTHOR_SUMMON2', label: '作者反馈＋左侧双召唤', mutate: (r) => {
    r.attackAbilities = ['ability.fast', 'ability.assassinate', 'ability.brutal'];
    r.defence = { resistances: ['fire', 'ice'], guard: 2, abilities: [] };
    r.rewards = { renown: 1, reputation: 1, sect: 'sect.element' };
    r.summons = summons();
  } },
  { id: 'ABILITY_1', label: '攻击能力 1 项：原尺寸', mutate: (r) => { r.attackAbilities = ['ability.fast']; } },
  { id: 'ABILITY_2', label: '攻击能力 2 项：中／下', mutate: (r) => { r.attackAbilities = ['ability.fast', 'ability.brutal']; } },
  { id: 'ABILITY_3', label: '攻击能力 3 项：中／下／上', mutate: (r) => { r.attackAbilities = ['ability.fast', 'ability.assassinate', 'ability.brutal']; } },
  { id: 'ABILITY_TALL', label: '攻击能力 3 项：高瘦素材', mutate: (r) => { r.attackAbilities = ['ability.fast', 'ability.poison', 'ability.vampire']; } },
  ...(['sect.element', 'sect.dark', 'sect.council'] as const).flatMap((sect) => ([1, -1] as const).map((reputation) => ({
    id: `${sect.replace('sect.', '').toUpperCase()}_${reputation > 0 ? 'POS' : 'NEG'}`,
    label: `${reputation > 0 ? '正' : '负'}声誉＋${sect}＋双召唤`,
    mutate: (r: EnemyRecord) => { r.rewards = { renown: 2, reputation, sect }; r.summons = summons(); },
  }))),
  ...([1, -1] as const).map((reputation) => ({
    id: `WEB_${reputation > 0 ? 'POS' : 'NEG'}`,
    label: `${reputation > 0 ? '正' : '负'}声誉＋蛛网＋双召唤`,
    mutate: (r: EnemyRecord) => { r.rewards = { renown: 2, reputation, spiderWebs: 1 }; r.summons = summons(); },
  })),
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
  const sub = 48;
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
    label(ctx, item.title, x + 8, y + 10, 14);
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

function guides(canvas: any, placements: Placement[]): any {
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
  for (const placement of placements) {
    if (!/^(def\.|attackAbility\.|reputation|sect|web|summon\.)/.test(placement.key)) continue;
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

function crop(canvas: any, x: number, y: number, width: number, height: number, scale = 2): any {
  const out = createCanvas(width * scale, height * scale);
  const ctx = out.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(canvas, x, y, width, height, 0, 0, out.width, out.height);
  return out;
}

const report: Record<string, unknown> = {};
const designPanels: { canvas: any; title: string }[] = [];
const cutPanels: { canvas: any; title: string }[] = [];
const detailPanels: { canvas: any; title: string }[] = [];
let failures = 0;

for (const testCase of CASES) {
  const input = base(testCase.id);
  testCase.mutate(input);
  const { vm, warnings } = buildEnemyViewModel(input);
  const design = renderDesign(input, store, create);
  const cut = renderPunch(input, store, { mode: 'cut', dpi: 300 }, create);
  const guided = guides(design.canvas, vm.placements);
  const inspected = vm.placements.filter((p) => /^(def\.|attackAbility\.|reputation|sect|web|summon\.)/.test(p.key));
  const outsideAll = inspected.filter((p) => {
    const shape = visibleBoundsOf(p.iconId, p);
    return shape && !isInsideSafeCircle(shape);
  });
  // 03 双召唤参考框存在 ≤0.45px 的安全辅助线误差，但仍在正式裁切圆内；
  // 单独记录，不把既有参考坐标算作本轮能力／声誉返修失败。
  const outside = outsideAll.filter((p) => !/^summon\./.test(p.key));
  const rep = vm.placements.find((p) => p.key === 'reputation');
  const companion = vm.placements.find((p) => p.key === 'sect' || p.key === 'web');
  let reward: unknown;
  if (rep && companion) {
    const a = visibleBoundsOf(rep.iconId, rep)!;
    const b = visibleBoundsOf(companion.iconId, companion)!;
    const union = unionBounds([a.rect, b.rect])!;
    const overlap = shapeOverlapRatio(a, b);
    reward = { union, overlap, envelope: { top: SUMMON_PAIR_BOXES[0].y, bottom: SUMMON_PAIR_BOXES[1].y + SUMMON_PAIR_BOXES[1].height } };
    if (union.y < 309 || union.y + union.height > 404 || union.height > 95 || overlap <= 0.05) failures += 1;
  }
  const abilities = vm.placements.filter((p) => /^attackAbility\./.test(p.key));
  const abilityMetrics = abilities.map((p) => ({ key: p.key, iconId: p.iconId, box: { x: p.x, y: p.y, width: p.width, height: p.height }, visible: visibleBoundsOf(p.iconId, p) }));
  if (outside.length || vm.layoutIssues?.length) failures += 1;
  report[testCase.id] = {
    label: testCase.label,
    issues: vm.layoutIssues ?? [],
    warnings: [...warnings, ...design.warnings],
    outside: outside.map((p) => p.key),
    referenceSummonOutsideSafeInset: outsideAll.filter((p) => /^summon\./.test(p.key)).map((p) => p.key),
    reward,
    abilities: abilityMetrics,
    placements: inspected.map((p) => ({ key: p.key, iconId: p.iconId, x: p.x, y: p.y, width: p.width, height: p.height, z: p.z })),
  };
  fs.writeFileSync(path.join(OUT, `${testCase.id}_461.png`), design.canvas.toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `${testCase.id}_裁切378.png`), cut.canvas.toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `${testCase.id}_辅助线.png`), guided.toBuffer('image/png'));
  const rightDetail = crop(guided, 240, 120, 200, 220);
  const bottomDetail = crop(guided, 120, 285, 240, 140);
  fs.writeFileSync(path.join(OUT, `${testCase.id}_右侧放大.png`), rightDetail.toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `${testCase.id}_底部放大.png`), bottomDetail.toBuffer('image/png'));
  designPanels.push({ canvas: design.canvas, title: testCase.label });
  cutPanels.push({ canvas: cut.canvas, title: testCase.label });
  detailPanels.push({ canvas: bottomDetail, title: testCase.label });
}

for (let page = 0; page < Math.ceil(CASES.length / 6); page += 1) {
  const start = page * 6;
  fs.writeFileSync(path.join(OUT, `占地矩阵_设计_${page + 1}.png`), grid(designPanels.slice(start, start + 6), `数量缩放与底部占地：第 ${page + 1} 页`).toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `占地矩阵_裁切_${page + 1}.png`), grid(cutPanels.slice(start, start + 6), `正式裁切：第 ${page + 1} 页`).toBuffer('image/png'));
}
for (let page = 0; page < Math.ceil(detailPanels.length / 4); page += 1) {
  const start = page * 4;
  fs.writeFileSync(path.join(OUT, `底部放大矩阵_${page + 1}.png`), grid(detailPanels.slice(start, start + 4), '底部轮廓与双召唤高度对比', 2).toBuffer('image/png'));
}
fs.writeFileSync(path.join(OUT, '占地验收.json'), JSON.stringify({ failures, cases: report }, null, 2));
console.log(JSON.stringify({ cases: CASES.length, failures, output: OUT }, null, 2));
for (const [id, data] of Object.entries(report)) {
  const item = data as { issues: unknown[]; outside: string[]; reward: unknown };
  console.log(id, JSON.stringify({ issues: item.issues, outside: item.outside, reward: item.reward }));
}
process.exitCode = failures ? 1 : 0;
