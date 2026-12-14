/** 跨组件避障：复现作者反馈的三段攻击 × 双召唤冲突。 */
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
  shapeOverlapRatio,
  visibleBoundsOf,
} from '../../../src/core/geometry';
import type { EnemyRecord } from '../../../src/core/types';
import type { AssetStore } from '../../../src/core/renderer';

const PROJECT = 'F:/dsh/MK/生成器/卡牌图片生成器';
const OUT = path.join(PROJECT, 'docs/00_冲压预览/2026-11-27_组件兼容返修');
const phase = process.argv.includes('--before') ? '修复前' : '修复后';
GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', 'Microsoft YaHei');
GlobalFonts.registerFromPath('C:/Windows/Fonts/ariblk.ttf', 'Arial Black');
GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei');
GlobalFonts.registerFromPath(
  path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft/Windows/Fonts/Bangle-Normal.ttf'),
  'Bangle Normal',
);
fs.mkdirSync(OUT, { recursive: true });

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
export function feedbackRecord(): EnemyRecord {
  const record = clone(GHOST);
  delete record.overrides;
  delete record.slotIcons;
  delete record.decorations;
  record.id = 'component-feedback-physical-fire-physical-summon2';
  record.number = 'CF';
  record.name = '三段攻击×双召唤';
  record.attacks = [
    { element: 'physical', value: 2, abilities: [] },
    { element: 'fire', value: 1, abilities: [] },
    { element: 'physical', value: 1, abilities: [] },
  ];
  record.attackAbilities = ['ability.fast'];
  record.defence = { resistances: ['ice', 'fire'], abilities: [] };
  record.rewards = { renown: 2 };
  record.summons = [
    { color: 'green', count: 0 },
    { color: 'green', count: 1 },
  ];
  return record;
}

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

function drawPolygon(ctx: any, points: { x: number; y: number }[]): void {
  ctx.beginPath();
  points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
  ctx.closePath();
  ctx.stroke();
}

async function main(): Promise<void> {
  const record = feedbackRecord();
  const { vm, warnings } = buildEnemyViewModel(record);
  const create = (width: number, height: number) => createCanvas(width, height);
  const design = renderDesign(record, store, create);
  const cut = renderPunch(record, store, { mode: 'cut', dpi: 300 }, create);
  fs.writeFileSync(path.join(OUT, `${phase}_作者反馈同类_461.png`), design.canvas.toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `${phase}_作者反馈同类_裁切378.png`), cut.canvas.toBuffer('image/png'));

  const attacks = vm.placements.filter((placement) => /^attack\.\d+$/.test(placement.key));
  const obstacles = vm.placements.filter((placement) =>
    !/^attack\.\d+$/.test(placement.key) &&
    !/^attack\.\d+\.ability\./.test(placement.key) &&
    !/^attackAbility\.\d+$/.test(placement.key)
  );
  const conflicts: unknown[] = [];
  for (const attack of attacks) {
    const a = visibleBoundsOf(attack.iconId, attack)!;
    for (const obstacle of obstacles) {
      const b = visibleBoundsOf(obstacle.iconId, obstacle);
      if (!b) continue;
      const overlap = shapeOverlapRatio(a, b);
      if (overlap > 0.001) conflicts.push({ attack: attack.key, obstacle: obstacle.key, overlap });
    }
  }

  const guided = createCanvas(design.canvas.width, design.canvas.height);
  const ctx = guided.getContext('2d');
  ctx.drawImage(design.canvas, 0, 0);
  ctx.save();
  ctx.setLineDash([7, 5]);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,50,50,.9)';
  ctx.beginPath(); ctx.arc(DESIGN_CENTER, DESIGN_CENTER, CUT_RADIUS, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,60,220,.9)';
  ctx.beginPath(); ctx.arc(DESIGN_CENTER, DESIGN_CENTER, SAFE_RADIUS, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  for (const attack of attacks) {
    const bounds = visibleBoundsOf(attack.iconId, attack)!;
    ctx.save();
    ctx.strokeStyle = '#fff200';
    ctx.lineWidth = 2;
    drawPolygon(ctx, bounds.hull);
    ctx.fillStyle = '#fff';
    ctx.font = '13px "Microsoft YaHei"';
    ctx.fillText(`${attack.key} (${bounds.center.x.toFixed(1)},${bounds.center.y.toFixed(1)})`, 8, 16 + Number(attack.key.split('.')[1]) * 18);
    ctx.restore();
  }
  for (const obstacle of obstacles.filter((placement) => /^(summon|renown|infamy|reputation|sect|web)/.test(placement.key))) {
    const bounds = visibleBoundsOf(obstacle.iconId, obstacle);
    if (!bounds) continue;
    ctx.save();
    ctx.strokeStyle = '#00f6ff';
    ctx.lineWidth = 2;
    drawPolygon(ctx, bounds.hull);
    ctx.restore();
  }
  fs.writeFileSync(path.join(OUT, `${phase}_作者反馈同类_辅助线.png`), guided.toBuffer('image/png'));
  const report = {
    phase,
    record,
    attacks: attacks.map((placement) => ({ key: placement.key, box: placement, bounds: visibleBoundsOf(placement.iconId, placement) })),
    conflicts,
    issues: vm.layoutIssues ?? [],
    warnings: [...warnings, ...design.warnings],
  };
  fs.writeFileSync(path.join(OUT, `${phase}_布局数据.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ phase, conflicts, issues: report.issues, output: OUT }, null, 2));
}

await main();
