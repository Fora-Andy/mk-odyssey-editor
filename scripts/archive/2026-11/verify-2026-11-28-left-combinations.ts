/** 258 种攻击 × 三种召唤场景穷举；--render 输出全部双召唤实图矩阵。 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { auditLayout, makeObstacles, makeRecord, sequences, SUMMON_COUNTS } from '../../attack-audit-helpers';
import { ATTACK_ICON } from '../../../src/types/enemy/attack-geometry';
import { attackNumberBoundsOf } from '../../../src/types/enemy/attack-collision';
import { ICONS } from '../../../src/core/icons';
import { allBakedAssets } from '../../../src/core/baked';
import { allRenownAssets } from '../../../src/core/renown';
import { renderDesign, renderPunch } from '../../../src/core/render-canvas';
import { DESIGN_CENTER, CUT_RADIUS, SAFE_RADIUS } from '../../../src/core/geometry';
import type { AttackElement, EnemyRecord } from '../../../src/core/types';
import type { AssetStore } from '../../../src/core/renderer';

const ROOT = path.resolve('.');
const OUT = path.join(ROOT, 'docs/00_冲压预览/2026-11-28_左侧攻击全组合治理');
fs.mkdirSync(OUT, { recursive: true });
GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', 'Microsoft YaHei');
GlobalFonts.registerFromPath('C:/Windows/Fonts/ariblk.ttf', 'Arial Black');
GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei');
const LABELS: Record<AttackElement, string> = { physical: '物', fire: '火', ice: '冰', coldfire: '冰火', poison: '瘴', mental: '精' };

const report: Record<string, unknown> = {};
const obstacles = new Map(SUMMON_COUNTS.map((count) => [count, makeObstacles(count)]));
let failures = 0;
let minimum = 1;
let fullSize = 0;
let smallest = '';
let scaleSum = 0;
let maximumCoverage = 0;
let minimumCircleGap = Infinity;
for (const summons of SUMMON_COUNTS) for (const count of [1, 2, 3]) for (const elements of sequences(count)) {
  const current = obstacles.get(summons)!;
  const inputs = elements.map((element, index) => ({ element, value: [2, 1, 1][index] }));
  const { genericAttackLayout } = await import('../../../src/types/enemy/attack-geometry');
  const solved = genericAttackLayout(inputs, { obstacles: current });
  const result = auditLayout(elements, solved, current);
  const key = `${summons}召唤/${elements.join('+')}`;
  if (result.errors.length) failures++;
  if (result.scale < minimum) { minimum = result.scale; smallest = key; }
  if (result.scale === 1) fullSize++;
  scaleSum += result.scale;
  maximumCoverage = Math.max(maximumCoverage, result.maxNumberCoverage);
  minimumCircleGap = Math.min(minimumCircleGap, result.minCircleGap);
  report[key] = { summons, count, elements, ...result, boxes: solved.boxes };
}
const layoutScenarios = Object.keys(report).length;
const digitAssignmentsPerScene = 6 * 10 + 36 * 100 + 216 * 1000;
const summary = {
  elementCombinations: 258,
  summonScenarios: 3,
  layoutScenarios,
  fullSize,
  fullSizeRatio: fullSize / layoutScenarios,
  minimumScale: minimum,
  smallest,
  meanScale: scaleSum / layoutScenarios,
  maximumNumberCoverage: maximumCoverage,
  minimumCircleGap,
  failures,
  digitAssignmentsPerScene,
  coveredDigitAssignments: digitAssignmentsPerScene * 3,
  digitCheckMethod: '每个元素组合按每对数字的 10×10 真实字形关系穷举，覆盖完整笛卡尔赋值空间；每组布局只求解一次，未重复渲染全部数字赋值。',
};
fs.writeFileSync(path.join(OUT, '修复后_组合审计.json'), JSON.stringify({ summary, report }, null, 2));
console.log(JSON.stringify(summary, null, 2));
if (failures) throw new Error(`${failures} 个布局场景未通过`);

if (!process.argv.includes('--render')) process.exit(0);
const assetPaths = new Set<string>([
  ...Object.values(ICONS).map((icon) => icon.asset),
  ...allBakedAssets(), ...allRenownAssets(), 'enemy/base/01_ghost.png',
]);
const images = new Map<string, unknown>();
for (const asset of assetPaths) {
  try { images.set(asset, await loadImage(path.join(ROOT, 'public/assets', asset))); } catch { /* 渲染器报告缺图 */ }
}
const store: AssetStore = { get: (asset) => images.get(asset) as never };
const factory = (w: number, h: number) => createCanvas(w, h);
const dualObstacles = obstacles.get(2)!;
const { genericAttackLayout } = await import('../../../src/types/enemy/attack-geometry');

function genericRecord(elements: AttackElement[], summons: 0 | 1 | 2): EnemyRecord {
  const record = makeRecord(elements, summons);
  const solved = genericAttackLayout(elements.map((element, index) => ({ element, value: [2, 1, 1][index] })), {
    obstacles: obstacles.get(summons)!,
  });
  // 仅验收脚本固定刚求出的通用解，隔离作者签名；不写入事实表或原始记录。
  record.overrides = solved.boxes.map((box, index) => ({ key: `attack.${index}`, ...box! }));
  return record;
}

function crop(elements: AttackElement[], scale: number): any {
  const design = renderDesign(genericRecord(elements, 2), store, factory);
  const canvas = createCanvas(230, 358);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#171a18';
  ctx.fillRect(0, 0, 230, 358);
  ctx.fillStyle = '#f4f0dd';
  ctx.font = '14px "Microsoft YaHei"';
  ctx.fillText(`${elements.map((element) => LABELS[element]).join('·')}　${Math.round(scale * 100)}%`, 7, 19);
  ctx.drawImage(design.canvas, 0, 80, 230, 330, 0, 28, 230, 330);
  return canvas;
}

for (const count of [1, 2, 3]) {
  const combos = sequences(count);
  for (let page = 0; page < Math.ceil(combos.length / 36); page++) {
    const batch = combos.slice(page * 36, (page + 1) * 36);
    const rows = Math.ceil(batch.length / 6);
    const sheet = createCanvas(6 * 230, 48 + rows * 358);
    const ctx = sheet.getContext('2d');
    ctx.fillStyle = '#101311';
    ctx.fillRect(0, 0, sheet.width, sheet.height);
    ctx.fillStyle = '#fff5df';
    ctx.font = '20px "Microsoft YaHei"';
    ctx.fillText(`左侧${count}段｜双召唤压力场景｜第 ${page + 1} 页`, 10, 31);
    batch.forEach((elements, index) => {
      const scale = (report[`2召唤/${elements.join('+')}`] as { scale: number }).scale;
      ctx.drawImage(crop(elements, scale), (index % 6) * 230, 48 + Math.floor(index / 6) * 358);
    });
    const filename = `矩阵_${count}段_双召唤_${String(page + 1).padStart(2, '0')}.png`;
    fs.writeFileSync(path.join(OUT, filename), sheet.toBuffer('image/png'));
    console.log(`rendered ${filename}`);
  }
}

function drawGuides(design: any, record: EnemyRecord): any {
  const canvas = createCanvas(461, 461);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(design, 0, 0);
  ctx.strokeStyle = '#ed1c24';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(DESIGN_CENTER, DESIGN_CENTER, CUT_RADIUS, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#ff40dd';
  ctx.beginPath(); ctx.arc(DESIGN_CENTER, DESIGN_CENTER, SAFE_RADIUS, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#fff000';
  ctx.setLineDash([4, 3]);
  for (const [index, attack] of record.attacks.entries()) {
    const box = record.overrides?.find((override) => override.key === `attack.${index}`);
    if (!box) continue;
    const digit = attackNumberBoundsOf(ATTACK_ICON[attack.element]!, box as any, attack.value);
    if (digit) ctx.strokeRect(digit.x, digit.y, digit.width, digit.height);
  }
  return canvas;
}

const smallestElements = smallest.split('/')[1].split('+') as AttackElement[];
for (const [name, elements] of [['反馈组合_火冰冰', ['fire', 'ice', 'ice']], ['最小缩放组合', smallestElements]] as const) {
  for (const summons of SUMMON_COUNTS) {
    const record = genericRecord([...elements], summons);
    const design = renderDesign(record, store, factory);
    fs.writeFileSync(path.join(OUT, `${name}_${summons}召唤_461.png`), design.canvas.toBuffer('image/png'));
    fs.writeFileSync(path.join(OUT, `${name}_${summons}召唤_数字辅助线.png`), drawGuides(design.canvas, record).toBuffer('image/png'));
    if (summons === 2) {
      const punch = renderPunch(record, store, { mode: 'cut', dpi: 300 }, factory);
      fs.writeFileSync(path.join(OUT, `${name}_裁切378.png`), punch.canvas.toBuffer('image/png'));
    }
  }
}
console.log('全部双召唤矩阵与完整压力样例已输出。');
