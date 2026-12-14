/**
 * 2026-11-29 自毁 / 控偶 / 召唤攻击证据。
 *
 * 用法：npx vite-node scripts/archive/2026-11/render-selfdestruct-summon-attack-evidence-2026-11-29.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { renderDesign } from '../../../src/core/render-canvas';
import { ICONS } from '../../../src/core/icons';
import { allBakedAssets } from '../../../src/core/baked';
import { allRenownAssets } from '../../../src/core/renown';
import { importFactTable } from '../../../src/core/import/factTable';
import { GHOST, HOLY_WATER_SPIDER } from '../../../src/data/enemies';
import type { EnemyRecord } from '../../../src/core/types';
import type { AssetStore } from '../../../src/core/renderer';

const ROOT = path.resolve('.');
const OUT = path.join(ROOT, 'docs/00_冲压预览/2026-11-29_自毁与召唤攻击');
fs.mkdirSync(OUT, { recursive: true });
GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', 'Microsoft YaHei');
GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei');

const assets = new Map<string, unknown>();
const ids = new Set([
  ...Object.values(ICONS).map((icon) => icon.asset),
  ...allBakedAssets(),
  ...allRenownAssets(),
  ...(GHOST.art?.assetId ? [GHOST.art.assetId] : []),
  ...(HOLY_WATER_SPIDER.art?.assetId ? [HOLY_WATER_SPIDER.art.assetId] : []),
  'enemy/base/imported/03.png',
]);
for (const id of ids) {
  try { assets.set(id, await loadImage(path.join(ROOT, 'public/assets', id))); } catch { /* 渲染器报告 */ }
}
const store: AssetStore = { get: (id) => assets.get(id) as never };
const factory = (w: number, h: number) => createCanvas(w, h);

/* 新图标：自毁 / 控偶 同一张 */
{
  const icon = await loadImage(path.join(ROOT, 'public/assets/enemy/icons/def_selfdestruct.png'));
  const canvas = createCanvas(620, 330);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#17181c'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#e9e7e2'; ctx.font = '700 24px "Microsoft YaHei"';
  ctx.fillText('新图标：自毁 / 控偶（同一张）', 24, 38);
  ctx.drawImage(icon, 60, 70, 184, 188);
  ctx.drawImage(icon, 360, 70, 184, 188);
  ctx.fillStyle = '#f2e8cf'; ctx.font = '600 16px "Microsoft YaHei"';
  ctx.fillText('自毁（左防）', 74, 286);
  ctx.fillText('控偶（召唤攻击）', 362, 286);
  ctx.fillStyle = '#9aa0aa'; ctx.font = '13px "Microsoft YaHei"';
  ctx.fillText('旧版“自爆”名称与图标已删除；不再有自爆。', 24, 314);
  fs.writeFileSync(path.join(OUT, '自毁_控偶_新图标.png'), canvas.toBuffer('image/png'));
}

/* 03 寒冰蜘蛛：控偶作为召唤攻击 */
const HEADER =
  '编号,名称,颜色,数量,护甲,双甲类型,双甲高值,攻击段,名望,有效名望,声誉,防御能力列表,攻击能力列表,召唤类型,召唤敌人,派系,蜘蛛网,备注,源PSD';
const ROW = '03,寒冰蜘蛛,绿,2,2,,,控偶,2,3,0,冰抗、守卫2,—,绿0+绿1,—,元素,是,控偶攻击,03寒冰蜘蛛.psd';
const imported = importFactTable([HEADER, ROW].join('\n'));
const iceSpider = imported.records[0] as EnemyRecord | undefined;
if (iceSpider) {
  const design = renderDesign(iceSpider, store, factory);
  fs.writeFileSync(path.join(OUT, '03_寒冰蜘蛛_控偶召唤攻击_461.png'), design.canvas.toBuffer('image/png'));
}

/* 自毁卡面 */
{
  const record: EnemyRecord = {
    ...JSON.parse(JSON.stringify(GHOST)),
    id: 'self-destruct-demo',
    number: '—',
    name: '自毁',
    defence: { resistances: [], abilities: ['def.selfDestruct'] },
    rewards: {},
    summons: [],
    overrides: undefined,
  } as EnemyRecord;
  const design = renderDesign(record, store, factory);
  fs.writeFileSync(path.join(OUT, '自毁_卡面_461.png'), design.canvas.toBuffer('image/png'));
}

/* 50 的新控偶齿轮（装饰/旧卡） */
{
  const design = renderDesign(HOLY_WATER_SPIDER, store, factory);
  fs.writeFileSync(path.join(OUT, '50_新控偶图标_461.png'), design.canvas.toBuffer('image/png'));
}

fs.writeFileSync(
  path.join(OUT, '验证.json'),
  JSON.stringify(
    {
      icons: {
        selfDestruct: ICONS['def.selfDestruct'].label,
        contraption: ICONS['def.contraption'].label,
        size: [ICONS['def.selfDestruct'].width, ICONS['def.selfDestruct'].height],
        noSelfBomb: Object.values(ICONS).every((i) => i.label !== '自爆'),
      },
      imported03: iceSpider ? {
        attacks: iceSpider.attacks,
        warnings: imported.warnings,
        issues: imported.issues,
      } : null,
      types: ['contraption', 'green', 'brown', 'purple', 'gray', 'red', 'white'],
    },
    null,
    2,
  ),
);
console.log(JSON.stringify({ out: OUT, imported: !!iceSpider, issues: imported.issues.length }, null, 2));
