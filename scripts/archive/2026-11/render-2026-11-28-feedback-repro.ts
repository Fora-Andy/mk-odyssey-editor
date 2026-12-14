/** 按作者 2026-11-28 实际反馈状态出图：负声誉／派系／蛛网与逐级追加的右侧能力。 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { renderDesign } from '../../../src/core/render-canvas';
import { buildEnemyViewModel } from '../../../src/types/enemy/adapter';
import { GHOST } from '../../../src/data/enemies';
import { ICONS } from '../../../src/core/icons';
import { allBakedAssets } from '../../../src/core/baked';
import { allRenownAssets } from '../../../src/core/renown';
import { visibleBoundsOf } from '../../../src/core/geometry';
import type { EnemyRecord } from '../../../src/core/types';
import type { AssetStore } from '../../../src/core/renderer';

const PROJECT = path.resolve('.');
const OUT = path.join(PROJECT, 'docs/00_冲压预览/2026-11-28_实际反馈复核');
fs.mkdirSync(OUT, { recursive: true });
GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', 'Microsoft YaHei');
GlobalFonts.registerFromPath('C:/Windows/Fonts/ariblk.ttf', 'Arial Black');
GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei');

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
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function record(id: string, reputation: number, companion: { sect?: string; spiderWebs?: number }, abilities: string[]): EnemyRecord {
  const { overrides, slotIcons, decorations, ...rest } = clone(GHOST);
  return {
    ...rest,
    id: `feedback-${id}`,
    number: '902',
    name: id,
    armour: { value: 2, variant: 'none' },
    attacks: [{ element: 'physical', value: 1, abilities: [] }],
    attackAbilities: abilities,
    defence: { resistances: [], abilities: [] },
    rewards: { renown: 1, reputation, ...companion },
    summons: [],
  };
}

const cases: { id: string; label: string; record: EnemyRecord }[] = [];
for (const [id, reputation, companion, abilities] of [
  ['反馈同状态_负声誉_残暴迅捷刺杀', -1, {}, ['ability.fast', 'ability.assassinate', 'ability.brutal']],
  ['负声誉元素_残暴迅捷刺杀', -1, { sect: 'sect.element' }, ['ability.fast', 'ability.assassinate', 'ability.brutal']],
  ['正声誉_残暴迅捷刺杀', 1, {}, ['ability.fast', 'ability.assassinate', 'ability.brutal']],
  ['负声誉_迅捷刺杀', -1, {}, ['ability.fast', 'ability.assassinate']],
] as [string, number, { sect?: string }, string[]][]) {
  cases.push({ id, label: id.replaceAll('_', '｜'), record: record(id, reputation, companion, abilities) });
}
for (const sect of ['sect.element', 'sect.dark', 'sect.council']) {
  for (const reputation of [1, -1]) {
    for (const abilities of [[], ['ability.fast', 'ability.assassinate']]) {
      const short = sect.replace('sect.', '');
      const id = `${reputation > 0 ? '正' : '负'}声誉_${short}_${abilities.length ? '迅捷刺杀' : '无能力'}`;
      cases.push({
        id,
        label: `${reputation > 0 ? '正' : '负'}声誉｜${short}｜${abilities.length ? '迅捷＋刺杀' : '无能力'}`,
        record: record(id, reputation, { sect }, abilities),
      });
    }
  }
}
for (const reputation of [1, -1]) {
  const id = `${reputation > 0 ? '正' : '负'}声誉_web_迅捷刺杀`;
  cases.push({ id, label: `${reputation > 0 ? '正' : '负'}声誉｜web｜迅捷＋刺杀`, record: record(id, reputation, { spiderWebs: 1 }, ['ability.fast', 'ability.assassinate']) });
}

const cells: { canvas: ReturnType<typeof createCanvas>; label: string }[] = [];
const report: Record<string, unknown> = {};
for (const item of cases) {
  const { vm, warnings } = buildEnemyViewModel(item.record);
  const design = renderDesign(item.record, store, factory);
  fs.writeFileSync(path.join(OUT, `${item.id}_461.png`), design.canvas.toBuffer('image/png'));
  cells.push({ canvas: design.canvas, label: item.label });
  report[item.id] = {
    issues: vm.layoutIssues,
    warnings: [...warnings, ...design.warnings],
    placements: vm.placements.filter((p) => /^(reputation|sect|web|attackAbility\.)/.test(p.key)).map((p) => ({
      key: p.key,
      iconId: p.iconId,
      z: p.z,
      box: { x: p.x, y: p.y, width: p.width, height: p.height },
      visible: visibleBoundsOf(p.iconId, p),
    })),
  };
}

const width = 300;
const header = 42;
const gap = 10;
const columns = 2;
const rows = Math.ceil(cells.length / columns);
const sheet = createCanvas(columns * width + gap, 48 + rows * (width + header + gap));
const ctx = sheet.getContext('2d');
ctx.fillStyle = '#111412';
ctx.fillRect(0, 0, sheet.width, sheet.height);
ctx.fillStyle = '#fff4df';
ctx.font = '20px "Microsoft YaHei"';
ctx.fillText('实际反馈同状态复核｜当前逐级布局', 10, 31);
cells.forEach((cell, index) => {
  const x = (index % columns) * (width + gap);
  const y = 48 + Math.floor(index / columns) * (width + header + gap);
  ctx.fillStyle = '#f5ead2';
  ctx.font = '15px "Microsoft YaHei"';
  ctx.fillText(cell.label, x + 6, y + 20, width - 12);
  ctx.drawImage(cell.canvas, x, y + header, width, width);
});
fs.writeFileSync(path.join(OUT, '矩阵_当前复核.png'), sheet.toBuffer('image/png'));
fs.writeFileSync(path.join(OUT, '当前复核.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ cases: cases.length, output: OUT }, null, 2));
