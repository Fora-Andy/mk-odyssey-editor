/**
 * 2026-11-29 新守卫 + 无城防证据。
 *
 * 2026-12-10：错误的旧守卫烘焙图（黄边盾 + 灰渐变数字）已删除，守卫改回
 * `def_guard.png` + 代码数字；本脚本不再生成“18 个烘焙守卫”那张图。
 *
 * 用法：npx vite-node scripts/archive/2026-11/render-guard-no-city-evidence-2026-11-29.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { renderDesign } from '../../../src/core/render-canvas';
import { ICONS } from '../../../src/core/icons';
import { allBakedAssets } from '../../../src/core/baked';
import { allRenownAssets } from '../../../src/core/renown';
import { buildDefenceLayout } from '../../../src/types/enemy/defence-layout';
import { buildEnemyViewModel } from '../../../src/types/enemy/adapter';
import { GHOST, SKELETON_TWINS } from '../../../src/data/enemies';
import type { EnemyRecord } from '../../../src/core/types';
import type { AssetStore } from '../../../src/core/renderer';

const ROOT = path.resolve('.');
const OUT = path.join(ROOT, 'docs/00_冲压预览/2026-11-29_守卫与无城防');
fs.mkdirSync(OUT, { recursive: true });
GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', 'Microsoft YaHei');
GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei');
GlobalFonts.registerFromPath('C:/Windows/Fonts/ariblk.ttf', 'Arial Black');

const assets = new Map<string, unknown>();
const ids = new Set([
  ...Object.values(ICONS).map((icon) => icon.asset),
  ...allBakedAssets(),
  ...allRenownAssets(),
  ...(GHOST.art?.assetId ? [GHOST.art.assetId] : []),
  ...(SKELETON_TWINS.art?.assetId ? [SKELETON_TWINS.art.assetId] : []),
]);
for (const id of ids) {
  try { assets.set(id, await loadImage(path.join(ROOT, 'public/assets', id))); } catch { /* 渲染器报告 */ }
}
const store: AssetStore = { get: (id) => assets.get(id) as never };
const factory = (w: number, h: number) => createCanvas(w, h);

// 0 / 正 / 负 卡面对照（守卫数字为代码绘制；负数点燃红）
{
  const values = [0, 1, 2, 5, 9, -1, -2, -5, -9];
  const cell = 310;
  const canvas = createCanvas(3 * cell + 40, 3 * cell + 62);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#17181c'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#e9e7e2'; ctx.font = '700 22px "Microsoft YaHei"';
  ctx.fillText('守卫卡面：0 / 正数 / 负数（右下防御簇）', 24, 34);
  values.forEach((value, index) => {
    const record: EnemyRecord = {
      ...JSON.parse(JSON.stringify(GHOST)),
      id: `guard-${value}`,
      number: '—',
      name: `守卫 ${value}`,
      defence: { resistances: [], abilities: [], guard: value },
      rewards: {},
      summons: [],
      overrides: undefined,
    } as EnemyRecord;
    const design = renderDesign(record, store, factory);
    const x = 24 + (index % 3) * cell;
    const y = 54 + Math.floor(index / 3) * cell;
    ctx.drawImage(design.canvas, x + 10, y + 4, 280, 280);
    ctx.fillStyle = value === 0 ? '#9aa0aa' : (value < 0 ? '#ff6b5e' : '#f2e8cf');
    ctx.font = '600 14px "Microsoft YaHei"';
    ctx.fillText(value === 0 ? 'guard 0：无守卫图标/占位' : `guard ${value}`, x + 12, y + 304);
  });
  fs.writeFileSync(path.join(OUT, '守卫卡面_0与正负.png'), canvas.toBuffer('image/png'));
}

// 无城防：旧城墙+叉 vs 新单图
{
  const cellW = 320;
  const canvas = createCanvas(2 * cellW + 40, 210);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#17181c'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#e9e7e2'; ctx.font = '700 20px "Microsoft YaHei"';
  ctx.fillText('无城防：旧版（城墙+叉）→ 新版单图', 24, 32);
  const city = await loadImage(path.join(ROOT, 'public/assets/enemy/icons/def_city.png'));
  const cross = await loadImage(path.join(ROOT, 'public/assets/enemy/icons/def_cross.png'));
  const north = await loadImage(path.join(ROOT, 'public/assets/enemy/icons/def_no_city.png'));
  ctx.fillStyle = '#22242a'; ctx.fillRect(24, 52, 280, 140);
  ctx.drawImage(city, 34, 58, 112, 112);
  ctx.drawImage(cross, 74, 94, 42, 43);
  ctx.fillStyle = '#f2e8cf'; ctx.font = '600 13px "Microsoft YaHei"';
  ctx.fillText('旧：城墙 + 红叉两张', 34, 182);
  ctx.fillStyle = '#22242a'; ctx.fillRect(360, 52, 280, 140);
  ctx.drawImage(north, 360 + 140 - 52, 58, 52, 72);
  ctx.fillStyle = '#f2e8cf'; ctx.font = '600 13px "Microsoft YaHei"';
  ctx.fillText('新：无城防单图（替换）', 370, 182);
  fs.writeFileSync(path.join(OUT, '无城防_新旧对照.png'), canvas.toBuffer('image/png'));
}

// 13 双头骷髅兵新无城防实卡
{
  const design = renderDesign(SKELETON_TWINS, store, factory);
  fs.writeFileSync(path.join(OUT, '13_双头骷髅兵_新无城防_461.png'), design.canvas.toBuffer('image/png'));
}

const guard0 = buildDefenceLayout({ resistances: [], abilities: [], guard: 0 });
const guardNeg = buildDefenceLayout({ resistances: [], abilities: [], guard: -2 });
const fakeCity = buildDefenceLayout({ resistances: [], fakeCityDefence: true, abilities: [] });
const vm = buildEnemyViewModel({ ...SKELETON_TWINS }).vm;
fs.writeFileSync(
  path.join(OUT, '验证.json'),
  JSON.stringify(
    {
      bakedValues: [],
      bakedGuardRemoved: true,
      guard0: { placements: guard0.placements.length },
      guardNeg: { placements: guardNeg.placements.map((p) => ({ key: p.key, iconId: p.iconId, value: p.value })) },
      fakeCity: { placements: fakeCity.placements.map((p) => ({ key: p.key, iconId: p.iconId })) },
      thirteen: vm.placements.filter((p) => p.key.startsWith('fakeCity')).map((p) => ({ key: p.key, iconId: p.iconId })),
      warnings: { skeleton: vm.layoutIssues ?? [] },
    },
    null,
    2,
  ),
);
console.log(JSON.stringify({ out: OUT }, null, 2));
