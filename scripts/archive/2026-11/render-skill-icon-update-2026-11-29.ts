/**
 * 敌人技能图标更新证据（2026-11-29）。
 *
 * - 偷窃 / 煽动 / 进化：用作者 `技能标记新` 替换；
 * - 治疗 / 追击：误录入，已从攻击能力列表与图标库删除；
 * - 生成新旧对照、删除标记和一张 59 类右侧能力实卡。
 *
 * 用法：npx vite-node scripts/archive/2026-11/render-skill-icon-update-2026-11-29.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { renderDesign } from '../../../src/core/render-canvas';
import { buildEnemyViewModel } from '../../../src/types/enemy/adapter';
import { GHOST } from '../../../src/data/enemies';
import { ICONS } from '../../../src/core/icons';
import { allBakedAssets } from '../../../src/core/baked';
import { allRenownAssets } from '../../../src/core/renown';
import type { AssetStore } from '../../../src/core/renderer';

const ROOT = path.resolve('.');
const OUT = path.join(ROOT, 'docs/00_冲压预览/2026-11-29_技能图标更新');
const BACKUP = 'F:/dsh/MK/_analysis/card_generator/enemy-icons-before-skill-update-2026-11-29';
fs.mkdirSync(OUT, { recursive: true });
GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', 'Microsoft YaHei');
GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei');

const assets = new Map<string, unknown>();
for (const asset of new Set([
  ...Object.values(ICONS).map((icon) => icon.asset),
  ...allBakedAssets(),
  ...allRenownAssets(),
])) {
  try { assets.set(asset, await loadImage(path.join(ROOT, 'public/assets', asset))); } catch { /* 渲染器报告 */ }
}
const store: AssetStore = { get: (asset) => assets.get(asset) as never };
const factory = (w: number, h: number) => createCanvas(w, h);

const CLONES = [
  { id: 'ability.steal', label: '偷窃', old: 'ability_steal.png', newAsset: 'enemy/icons/ability_steal.png' },
  { id: 'ability.incite', label: '煽动', old: 'ability_incite.png', newAsset: 'enemy/icons/ability_incite.png' },
  { id: 'ability.evolve', label: '进化', old: 'ability_evolve.png', newAsset: 'enemy/icons/ability_evolve.png' },
];

function drawContained(ctx: CanvasRenderingContext2D, img: any, x: number, y: number, w: number, h: number) {
  const scale = Math.min(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

/* 新旧对照 + 删除标记 */
{
  const cellW = 240;
  const cellH = 250;
  const canvas = createCanvas(3 * cellW + 40, 620);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#17181c'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#e9e7e2'; ctx.font = '700 24px "Microsoft YaHei"';
  ctx.fillText('敌人技能图标更新：偷窃 / 煽动 / 进化', 24, 38);
  ctx.fillStyle = '#9aa0aa'; ctx.font = '14px "Microsoft YaHei"';
  ctx.fillText('旧图（带透明留白）→ 作者技能标记新（紧裁切）；治疗 / 追击作为误录入删除。', 24, 62);
  for (let i = 0; i < CLONES.length; i += 1) {
    const item = CLONES[i];
    const old = await loadImage(path.join(BACKUP, item.old));
    const now = await loadImage(path.join(ROOT, 'public/assets', item.newAsset));
    const x = 24 + i * cellW;
    ctx.fillStyle = '#22242a'; ctx.fillRect(x, 90, cellW - 16, cellH);
    drawContained(ctx, old, x + 8, 100, cellW - 32, 110);
    drawContained(ctx, now, x + 8, 218, cellW - 32, 110);
    ctx.fillStyle = '#f2e8cf'; ctx.font = '600 15px "Microsoft YaHei"';
    ctx.textAlign = 'left';
    ctx.fillText(`${item.label} · 旧`, x + 8, 100);
    ctx.fillText(`${item.label} · 新`, x + 8, 218);
  }

  const removed = [
    { old: 'ability_heal.png', label: '治疗' },
    { old: 'ability_chase.png', label: '追击' },
  ];
  const y0 = 90 + cellH + 10;
  ctx.fillStyle = '#e9e7e2'; ctx.font = '700 18px "Microsoft YaHei"';
  ctx.fillText('已删除（误录入，不再出现在攻击能力）', 24, y0 + 18);
  for (let index = 0; index < removed.length; index += 1) {
    const item = removed[index];
    const old = await loadImage(path.join(BACKUP, item.old));
    const x = 24 + index * 200;
    ctx.fillStyle = '#22242a'; ctx.fillRect(x, y0 + 30, 160, 160);
    drawContained(ctx, old, x + 8, y0 + 38, 144, 144);
    ctx.strokeStyle = 'rgba(220,70,60,0.95)'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(x + 20, y0 + 48); ctx.lineTo(x + 140, y0 + 178); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 140, y0 + 48); ctx.lineTo(x + 20, y0 + 178); ctx.stroke();
    ctx.fillStyle = '#f2e8cf'; ctx.font = '600 14px "Microsoft YaHei"';
    ctx.fillText(item.label, x + 6, y0 + 208);
  }

  fs.writeFileSync(path.join(OUT, '技能图标_新旧对照_删除.png'), canvas.toBuffer('image/png'));
}

/* 59 类右侧能力实卡（偷窃/进化/煽动） */
{
  const record = {
    ...JSON.parse(JSON.stringify(GHOST)),
    id: 'skill-icon-update',
    number: '—',
    name: '技能图标更新',
    armour: { value: 1, variant: 'none' },
    attacks: [{ element: 'physical', value: 2, abilities: [] }],
    attackAbilities: ['ability.steal', 'ability.evolve', 'ability.incite'],
    defence: { resistances: ['ice', 'physical'], abilities: [] },
    rewards: {},
    summons: [],
    overrides: undefined,
    art: undefined,
  };
  const design = renderDesign(record, store, factory);
  fs.writeFileSync(path.join(OUT, '技能图标_实卡461.png'), design.canvas.toBuffer('image/png'));
  const { vm } = buildEnemyViewModel(record);
  const abilities = vm.placements
    .filter((p) => /^attackAbility\.\d+$/.test(p.key))
    .map((p) => ({ key: p.key, icon: p.iconId, box: [Math.round(p.x), Math.round(p.y), Math.round(p.width), Math.round(p.height)], z: p.z }));
  fs.writeFileSync(path.join(OUT, '技能图标_实卡说明.json'), JSON.stringify({ warnings: design.warnings, abilities }, null, 2));
}

console.log(JSON.stringify({ out: OUT }, null, 2));
