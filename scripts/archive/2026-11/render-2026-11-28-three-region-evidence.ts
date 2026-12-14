/** 2026-11-28 三区域对照返修：461／378 实图、几何矩阵与作者／官方对照。 */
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
import { REPUTATION_COMPANION_ANCHORS } from '../../../src/types/enemy/bottom-profiles';
import type { AttackElement, EnemyRecord, Placement } from '../../../src/core/types';
import type { AssetStore } from '../../../src/core/renderer';

const PROJECT = path.resolve('.');
const OUT = path.join(PROJECT, 'docs/00_冲压预览/2026-11-28_三区域对照返修');
fs.mkdirSync(OUT, { recursive: true });
GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', 'Microsoft YaHei');
GlobalFonts.registerFromPath('C:/Windows/Fonts/ariblk.ttf', 'Arial Black');
GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei');

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const images = new Map<string, unknown>();
const assets = new Set<string>([
  ...Object.values(ICONS).map((icon) => icon.asset),
  ...allBakedAssets(), ...allRenownAssets(), 'enemy/base/01_ghost.png',
]);
for (const asset of assets) {
  try { images.set(asset, await loadImage(path.join(PROJECT, 'public/assets', asset))); } catch { /* 渲染器报告 */ }
}
const store: AssetStore = { get: (asset) => images.get(asset) as never };
const factory = (width: number, height: number) => createCanvas(width, height);
const LEFT_ABILITIES = ['def.greed', 'def.selfDestruct', 'def.nightChild'];
const summons = (count: 0 | 1 | 2) => Array.from({ length: count }, (_, index) => ({
  color: index === 0 ? 'green' as const : 'blue' as const,
  count: index as 0 | 1,
}));

function base(id: string): EnemyRecord {
  const { overrides, slotIcons, decorations, ...rest } = clone(GHOST);
  return {
    ...rest,
    id: `three-region-${id}`,
    number: id,
    name: id,
    attacks: [{ element: 'physical', value: 2, abilities: [] }],
    attackAbilities: [],
    defence: { resistances: [], abilities: [] },
    rewards: { renown: 2 },
    summons: [],
  };
}

type Case = { id: string; label: string; group: string; record: EnemyRecord };
const cases: Case[] = [];
for (const [prefix, elements] of [
  ['三物理', ['physical', 'physical', 'physical']],
  ['混合', ['physical', 'fire', 'physical']],
] as [string, AttackElement[]][]) {
  for (const summonCount of [0, 1, 2] as const) {
    if (prefix === '混合' && summonCount !== 0) continue;
    for (let leftCount = 0; leftCount <= 3; leftCount += 1) {
      const record = base(`${prefix}_${summonsWord(summonCount)}_左${leftCount}`);
      record.attacks = elements.map((element, index) => ({ element, value: index === 0 ? 2 : 1, abilities: [] }));
      record.defence.abilities = LEFT_ABILITIES.slice(0, leftCount);
      record.summons = summons(summonCount);
      cases.push({
        id: record.id,
        label: `${prefix}｜${summonsWord(summonCount)}｜左防 ${leftCount}`,
        group: prefix === '三物理' ? `LEFT_${summonCount}` : 'MIXED',
        record,
      });
    }
  }
}
function summonsWord(count: number): string {
  return count === 0 ? '无召唤' : count === 1 ? '单召唤' : '双召唤';
}

for (const reputation of [1, -1] as const) {
  for (const companion of [{ sect: 'sect.element' }, { spiderWebs: 1 }] as const) {
    const record = base(`声誉${reputation}_${'sect' in companion ? '派系' : '蛛网'}`);
    record.rewards = { renown: 2, reputation, ...companion };
    record.summons = summons(2);
    cases.push({
      id: record.id,
      label: `${reputation > 0 ? '正' : '负'}声誉＋${'sect' in companion ? '派系' : '蛛网'}｜双召唤`,
      group: 'REPUTATION', record,
    });
  }
}

const abilityCases: [string, string, string[], ((record: EnemyRecord) => void)?][] = [
  ['单项', '迅捷', ['ability.fast']],
  ['两项', '迅捷＋残暴', ['ability.fast', 'ability.brutal']],
  ['三项', '迅捷＋刺杀＋残暴', ['ability.fast', 'ability.assassinate', 'ability.brutal']],
  ['作者59', '偷窃＋进化＋刺杀', ['ability.steal', 'ability.evolve', 'ability.assassinate'], (record) => {
    record.attacks = [{ element: 'fire', value: 2, abilities: [] }, { element: 'ice', value: 2, abilities: [] }];
  }],
  ['作者62', '残暴＋笨重＋煽动', ['ability.brutal', 'ability.heavy', 'ability.incite'], (record) => {
    record.attacks = [{ element: 'fire', value: 1, abilities: [] }];
    record.rewards = { renown: 4, reputation: -1 };
  }],
  ['高瘦组合', '迅捷＋剧毒＋吸血', ['ability.fast', 'ability.poison', 'ability.vampire']],
  ['跨区组合', '三能力＋右防御＋正声誉派系', ['ability.fast', 'ability.assassinate', 'ability.brutal'], (record) => {
    record.defence = { resistances: ['fire', 'ice'], guard: 2, abilities: [] };
    record.rewards = { renown: 1, reputation: 1, sect: 'sect.element' };
  }],
];
for (const [id, label, attackAbilities, mutate] of abilityCases) {
  const record = base(`能力_${id}`);
  record.attackAbilities = attackAbilities;
  mutate?.(record);
  cases.push({ id: record.id, label, group: 'ABILITY', record });
}

function polygon(ctx: any, points: { x: number; y: number }[]): void {
  ctx.beginPath();
  points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
  ctx.closePath();
  ctx.stroke();
}

function guides(design: any, placements: Placement[]): any {
  const canvas = createCanvas(461, 461);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(design, 0, 0);
  ctx.strokeStyle = '#ed1c24';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(DESIGN_CENTER, DESIGN_CENTER, CUT_RADIUS, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#ff40dd';
  ctx.beginPath(); ctx.arc(DESIGN_CENTER, DESIGN_CENTER, SAFE_RADIUS, 0, Math.PI * 2); ctx.stroke();
  for (const placement of placements) {
    if (!/^(attack\.\d+|attackAbility\.|def\.|fakeCity\.|reputation|sect|web|summon\.)/.test(placement.key)) continue;
    const shape = visibleBoundsOf(placement.iconId, placement);
    if (!shape) continue;
    ctx.strokeStyle = /^attackAbility/.test(placement.key)
      ? '#fff200'
      : /^(reputation|sect|web)/.test(placement.key) ? '#00f6ff' : '#ffffff';
    ctx.lineWidth = 1;
    polygon(ctx, shape.hull);
  }
  return canvas;
}

function panel(source: any, title: string, width = 300): any {
  const height = Math.round(source.height * width / source.width);
  const canvas = createCanvas(width, height + 42);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1b1b19';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#f5ead2';
  ctx.font = '15px "Microsoft YaHei"';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 8, 21, width - 16);
  ctx.drawImage(source, 0, 42, width, height);
  return canvas;
}

function grid(items: { canvas: any; title: string }[], title: string, columns: number, width = 300): any {
  const cells = items.map((item) => panel(item.canvas, item.title, width));
  const rows = Math.ceil(cells.length / columns);
  const cellH = Math.max(...cells.map((cell) => cell.height));
  const gap = 10;
  const canvas = createCanvas(columns * width + (columns - 1) * gap, 48 + rows * (cellH + gap));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#101210';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#fff5df';
  ctx.font = '21px "Microsoft YaHei"';
  ctx.fillText(title, 10, 32);
  cells.forEach((cell, index) => {
    ctx.drawImage(cell, (index % columns) * (width + gap), 48 + Math.floor(index / columns) * (cellH + gap));
  });
  return canvas;
}

const report: Record<string, unknown> = {};
const grouped = new Map<string, { canvas: any; title: string }[]>();
const cutGrouped = new Map<string, { canvas: any; title: string }[]>();
let failures = 0;
const leftBaselines = new Map<string, string>();

for (const testCase of cases) {
  const { vm, warnings } = buildEnemyViewModel(testCase.record);
  const design = renderDesign(testCase.record, store, factory);
  const cut = renderPunch(testCase.record, store, { mode: 'cut', dpi: 300 }, factory);
  const guided = guides(design.canvas, vm.placements);
  const inspected = vm.placements.filter((p) =>
    /^(attack\.\d+|attackAbility\.|def\.|fakeCity\.|reputation|sect|web)/.test(p.key));
  const outside = inspected.filter((p) => {
    const shape = visibleBoundsOf(p.iconId, p);
    return shape && !isInsideSafeCircle(shape);
  });
  const abilities = inspected.filter((p) => /^attackAbility\./.test(p.key));
  const attacks = inspected.filter((p) => /^attack\.\d+$/.test(p.key));
  const rep = vm.placements.find((p) => p.key === 'reputation');
  const companion = vm.placements.find((p) => p.key === 'sect' || p.key === 'web');
  let companionMetric: unknown;
  if (rep && companion) {
    const shape = visibleBoundsOf(companion.iconId, companion)!;
    const positive = Number(rep.value) > 0;
    const anchor = positive ? REPUTATION_COMPANION_ANCHORS.positive : REPUTATION_COMPANION_ANCHORS.negative;
    companionMetric = {
      center: shape.center, anchor, z: { reputation: rep.z, companion: companion.z },
      overlap: shapeOverlapRatio(shape, visibleBoundsOf(rep.iconId, rep)!),
    };
    if (Math.abs(shape.center.x - anchor.x) > 4 || Math.abs(shape.center.y - anchor.y) > 4 || rep.z <= companion.z) failures += 1;
  }
  if (/^三物理/.test(testCase.id)) {
    const summonKey = testCase.group;
    const signature = JSON.stringify(attacks.map((p) => [p.x, p.y, p.width, p.height]));
    if (!leftBaselines.has(summonKey)) leftBaselines.set(summonKey, signature);
    else if (leftBaselines.get(summonKey) !== signature) failures += 1;
  }
  if (outside.length || vm.layoutIssues?.length) failures += 1;
  report[testCase.id] = {
    label: testCase.label,
    issues: vm.layoutIssues ?? [],
    warnings: [...warnings, ...design.warnings],
    outside: outside.map((p) => p.key),
    abilities: abilities.map((p) => ({
      key: p.key, iconId: p.iconId, box: { x: p.x, y: p.y, width: p.width, height: p.height },
      visible: visibleBoundsOf(p.iconId, p),
    })),
    companion: companionMetric,
  };
  if (testCase.group.startsWith('LEFT') || testCase.group === 'MIXED') {
    fs.writeFileSync(path.join(OUT, `${testCase.id}_461.png`), design.canvas.toBuffer('image/png'));
  } else {
    fs.writeFileSync(path.join(OUT, `${testCase.id}_461.png`), design.canvas.toBuffer('image/png'));
    fs.writeFileSync(path.join(OUT, `${testCase.id}_裁切378.png`), cut.canvas.toBuffer('image/png'));
    fs.writeFileSync(path.join(OUT, `${testCase.id}_辅助线.png`), guided.toBuffer('image/png'));
  }
  if (!grouped.has(testCase.group)) grouped.set(testCase.group, []);
  if (!cutGrouped.has(testCase.group)) cutGrouped.set(testCase.group, []);
  grouped.get(testCase.group)!.push({ canvas: design.canvas, title: testCase.label });
  cutGrouped.get(testCase.group)!.push({ canvas: cut.canvas, title: testCase.label });
}

for (const [group, items] of grouped) {
  const columns = group.startsWith('LEFT') || group === 'MIXED' ? 4 : group === 'REPUTATION' ? 2 : 3;
  fs.writeFileSync(path.join(OUT, `矩阵_${group}_461.png`), grid(items, `${group}｜461 设计图`, columns).toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `矩阵_${group}_裁切378.png`), grid(cutGrouped.get(group)!, `${group}｜378 正式裁切`, columns).toBuffer('image/png'));
}

const references: { canvas: any; title: string }[] = [];
for (const [file, title] of [
  ['official_64.jpg', '官方 64｜城防不推动攻击'],
  ['author_59护法.png', '作者 59｜原尺寸三能力'],
  ['../2026-11-27_三区域返修/通用能力3项_迅捷残暴笨重_461.png', '上一轮较好版本｜放射槽'],
] as const) {
  references.push({ canvas: await loadImage(path.join(OUT, file)), title });
}
for (const id of ['能力_作者59', '能力_三项', '能力_两项']) {
  references.push({ canvas: await loadImage(path.join(OUT, `three-region-${id}_461.png`)), title: `修复后｜${id}` });
}
fs.writeFileSync(path.join(OUT, '对照_官方作者与修复后.png'), grid(references, '官方／作者／较好旧版／修复后对照', 3).toBuffer('image/png'));
fs.writeFileSync(path.join(OUT, '三区域验收.json'), JSON.stringify({ failures, cases: report }, null, 2));
console.log(JSON.stringify({ cases: cases.length, failures, output: OUT }, null, 2));
for (const [id, data] of Object.entries(report)) {
  const item = data as { issues: unknown[]; outside: string[]; abilities: { box: { width: number } }[] };
  if (item.issues.length || item.outside.length || item.abilities.length) {
    console.log(id, JSON.stringify({ issues: item.issues, outside: item.outside, widths: item.abilities.map((p) => p.box.width) }));
  }
}
process.exitCode = failures ? 1 : 0;
