/**
 * 2026-11-29 宗派标记更新证据。
 *
 * - 旧图：元素/黑暗（无阴影）、议会位置实际是 ?；
 * - 新图：元素之力/黑暗远征军带阴影，虚空议会纠正，新增天启，？独立且最后；
 * - 五派系各渲染一张 461，底部走 renown+reputation+sect 伴生布局。
 *
 * 用法：npx vite-node scripts/archive/2026-11/render-sect-icons-2026-11-29.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { renderDesign } from '../../../src/core/render-canvas';
import { GHOST } from '../../../src/data/enemies';
import { ICONS, SECT_IDS } from '../../../src/core/icons';
import { allBakedAssets } from '../../../src/core/baked';
import { allRenownAssets } from '../../../src/core/renown';
import type { AssetStore } from '../../../src/core/renderer';
import type { EnemyRecord } from '../../../src/core/types';

const ROOT = path.resolve('.');
const OUT = path.join(ROOT, 'docs/00_冲压预览/2026-11-29_宗派标记更新');
const BACKUP = 'F:/dsh/MK/_analysis/card_generator/enemy-sects-before-update-2026-11-29';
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

function drawContained(ctx: CanvasRenderingContext2D, img: any, x: number, y: number, w: number, h: number) {
  const scale = Math.min(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

/* 新旧对照 */
{
  const oldItems = [
    { file: 'sect_element.png', label: '旧 · 元素' },
    { file: 'sect_dark.png', label: '旧 · 黑暗' },
    { file: 'sect_council.png', label: '旧 · 议会位置（实际是？）' },
  ];
  const newItems = [
    { id: 'sect.element', label: '新 · 元素之力' },
    { id: 'sect.dark', label: '新 · 黑暗远征军' },
    { id: 'sect.council', label: '新 · 虚空议会（纠正）' },
    { id: 'sect.apocalypse', label: '新 · 天启' },
    { id: 'sect.unknown', label: '新 · ？（最后）' },
  ];
  const cell = 280;
  const canvas = createCanvas(5 * cell + 40, 620);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#17181c'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#e9e7e2'; ctx.font = '700 24px "Microsoft YaHei"';
  ctx.fillText('宗派标记更新：元素 / 黑暗加阴影，议会与？纠正，新增天启', 24, 38);
  ctx.fillStyle = '#9aa0aa'; ctx.font = '14px "Microsoft YaHei"';
  ctx.fillText('旧图：议会选项里其实是？；新图：虚空议会纠正，？独立为最后一个选项。', 24, 62);

  ctx.fillStyle = '#f2e8cf'; ctx.font = '600 15px "Microsoft YaHei"';
  ctx.fillText('旧图（备份）', 24, 92);
  for (let i = 0; i < oldItems.length; i += 1) {
    const x = 24 + i * cell;
    ctx.fillStyle = '#22242a'; ctx.fillRect(x, 104, cell - 16, 190);
    drawContained(ctx, await loadImage(path.join(BACKUP, oldItems[i].file)), x + 8, 112, cell - 32, 160);
    ctx.fillStyle = '#f2e8cf'; ctx.font = '600 13px "Microsoft YaHei"';
    ctx.fillText(oldItems[i].label, x + 8, 286);
  }

  ctx.fillStyle = '#f2e8cf'; ctx.font = '600 15px "Microsoft YaHei"';
  ctx.fillText('新图（本次，保留旧可见占位）', 24, 340);
  for (let i = 0; i < newItems.length; i += 1) {
    const x = 24 + i * cell;
    ctx.fillStyle = '#22242a'; ctx.fillRect(x, 352, cell - 16, 190);
    drawContained(ctx, assets.get(ICONS[newItems[i].id].asset), x + 8, 360, cell - 32, 160);
    ctx.fillStyle = '#f2e8cf'; ctx.font = '600 13px "Microsoft YaHei"';
    ctx.fillText(newItems[i].label, x + 8, 534);
  }

  ctx.fillStyle = '#9aa0aa'; ctx.font = '12px "Microsoft YaHei"';
  ctx.fillText('选项顺序：元素之力 → 黑暗远征军 → 虚空议会 → 天启 → ？（最后）', 24, 590);
  fs.writeFileSync(path.join(OUT, '宗派标记_新旧对照.png'), canvas.toBuffer('image/png'));
}

/* 五派系实卡 */
{
  const sheet = createCanvas(5 * 300 + 40, 380);
  const ctx = sheet.getContext('2d');
  ctx.fillStyle = '#17181c'; ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.fillStyle = '#e9e7e2'; ctx.font = '700 22px "Microsoft YaHei"';
  ctx.fillText('五派系实卡：元素之力 / 黑暗远征军 / 虚空议会 / 天启 / ？', 24, 34);
  ctx.fillStyle = '#9aa0aa'; ctx.font = '13px "Microsoft YaHei"';
  ctx.fillText('每张底部为 sect 单槽（SECT_BOX 112×112）；？在最后一个选项卡。', 24, 56);

  for (let i = 0; i < SECT_IDS.length; i += 1) {
    const id = SECT_IDS[i];
    const record = {
      ...JSON.parse(JSON.stringify(GHOST)),
      id: `sect-${i}`,
      number: '—',
      name: ICONS[id].label,
      armour: { value: 1, variant: 'none' },
      attacks: [{ element: 'physical', value: 1, abilities: [] }],
      attackAbilities: [],
      defence: { resistances: ['ice'], abilities: [] },
      rewards: { sect: id },
      summons: [],
      overrides: undefined,
      art: undefined,
    } as EnemyRecord;
    const design = renderDesign(record, store, factory);
    const x = 24 + i * 300;
    ctx.drawImage(design.canvas, x + 25, 78, 250, 250);
    ctx.fillStyle = '#f2e8cf'; ctx.font = '600 14px "Microsoft YaHei"';
    ctx.fillText(`${i + 1}. ${ICONS[id].label}`, x + 20, 350);
    if (design.warnings.length) {
      ctx.fillStyle = '#e08070'; ctx.font = '11px "Microsoft YaHei"';
      ctx.fillText(design.warnings[0].slice(0, 40), x + 20, 368);
    }
  }
  fs.writeFileSync(path.join(OUT, '宗派标记_五派系实卡.png'), sheet.toBuffer('image/png'));
}

console.log(JSON.stringify({ out: OUT }, null, 2));
