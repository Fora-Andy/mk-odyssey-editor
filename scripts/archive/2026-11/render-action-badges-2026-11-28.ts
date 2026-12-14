/**
 * 基础行动右上角标验收图（2026-11-28）。
 *
 * 用同一张基础行动卡（行进）分别套 4 个角色角标（AAA–DDD）和 4 个等级角标（2–5），
 * 输出单卡、角标条和 4×2 对照图。角色纹章从白I.psd 智能对象临时提取；
 * 等级角标为程序绘制的临时占位，作者官方 PNG 到位后按同名替换。
 *
 * 用法：npx vite-node scripts/archive/2026-11/render-action-badges-2026-11-28.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { ACTION_SAMPLES } from '../../../src/data/actions';
import { renderActionCard } from '../../../src/core/action/renderer';
import {
  ACTION_BADGE_ASSET,
  ACTION_BADGE_BOX,
  ACTION_CHARACTERS,
  ACTION_CHARACTER_LABEL,
  ACTION_FRAME_ASSET,
  ACTION_ICON_ASSETS,
  ACTION_LEVELS,
  ACTION_LEVEL_LABEL,
} from '../../../src/core/action/template';
import { CARD_LEVELS, UNIT_LEVEL_LABEL } from '../../../src/core/cards/template';
import type { ActionBadge } from '../../../src/core/action/types';

const ROOT = path.resolve('.');
const OUT = path.join(ROOT, 'docs/00_冲压预览/2026-11-28_行动角标');
fs.mkdirSync(OUT, { recursive: true });
GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', 'Microsoft YaHei');
try { GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei'); } catch { /* 可选 */ }
try { GlobalFonts.registerFromPath('C:/Windows/Fonts/simsun.ttc', 'SimSun'); } catch { /* 可选 */ }
GlobalFonts.registerFromPath(path.join(ROOT, 'public/assets/fonts/Bangle-Normal.ttf'), 'Bangle Normal');

const create = (w: number, h: number) => createCanvas(w, h);
const assets = new Map<string, unknown>();
for (const asset of [
  ...Object.values(ACTION_FRAME_ASSET),
  ...ACTION_ICON_ASSETS,
  ...Object.values(ACTION_BADGE_ASSET.character),
  ...Object.values(ACTION_BADGE_ASSET.level),
]) {
  assets.set(asset, await loadImage(path.join(ROOT, 'public/assets', asset)));
}
const store = { get: (key: string) => assets.get(key) };
const base = ACTION_SAMPLES.find((sample) => (sample.tier ?? 'basic') === 'basic')!;
const manifest: { file: string; note: string }[] = [];
const warnings: string[] = [];

function save(canvas: ReturnType<typeof createCanvas>, file: string, note: string) {
  fs.writeFileSync(path.join(OUT, file), canvas.toBuffer('image/png'));
  manifest.push({ file, note });
}

function renderBadge(badge: ActionBadge) {
  const result = renderActionCard({ ...base, badge }, store, create);
  warnings.push(...result.warnings);
  return result.canvas;
}

for (const character of ACTION_CHARACTERS) {
  save(
    renderBadge({ kind: 'character', character }),
    `角色_${character}_${base.title}.png`,
    `角色角标 ${character}（${ACTION_CHARACTER_LABEL[character].hint}）`,
  );
}
for (const level of ACTION_LEVELS) {
  save(
    renderBadge({ kind: 'level', level }),
    `等级_${level}_${base.title}.png`,
    `等级角标 ${ACTION_LEVEL_LABEL[level].zh}`,
  );
}

/* 角标条：4 角色 + 4 等级 */
{
  const canvas = createCanvas(9 * 120 + 40, 190);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#17181c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#e9e7e2';
  ctx.font = '700 22px "Microsoft YaHei", "SimHei", sans-serif';
  ctx.fillText('右上角标素材（角色 96×96；等级 I–V 原生 93 高）', 24, 34);
  ctx.fillStyle = '#9aa0aa';
  ctx.font = '14px "Microsoft YaHei", "SimHei", sans-serif';
  ctx.fillText('角色 AAA–DDD 从白I.psd 提取；等级 I–V 为作者官方素材（行动卡只用 2–5，部队卡 1–5）', 24, 56);
  const items: { image: any; label: string; sub: string }[] = [];
  for (const character of ACTION_CHARACTERS) {
    items.push({
      image: assets.get(ACTION_BADGE_ASSET.character[character]),
      label: character,
      sub: ACTION_CHARACTER_LABEL[character].hint,
    });
  }
  for (const level of CARD_LEVELS) {
    items.push({
      image: assets.get(ACTION_BADGE_ASSET.level[level]),
      label: String(level),
      sub: UNIT_LEVEL_LABEL[level].zh,
    });
  }
  items.forEach((item, index) => {
    const x = 24 + index * 120;
    const image = item.image as { width: number; height: number };
    const h = 80;
    const w = image.width * (h / image.height);
    ctx.drawImage(image, x + 48 - w / 2, 76 + (96 - h) / 2, w, h);
    ctx.fillStyle = '#f2e8cf';
    ctx.font = '600 14px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(item.label, x + 48, 190 - 18);
    ctx.fillStyle = '#9aa0aa';
    ctx.font = '11px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.fillText(item.sub, x + 48, 190 - 2);
  });
  save(canvas, '角标素材条.png', '9 个角标素材一览：角色 4 + 等级 1–5');
}

/* 4×2 卡片对照 */
{
  const cellW = 300;
  const cellH = 410;
  const canvas = createCanvas(4 * (cellW + 14) + 24, 2 * (cellH + 48) + 90);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#17181c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#e9e7e2';
  ctx.font = '700 24px "Microsoft YaHei", "SimHei", sans-serif';
  ctx.fillText('基础行动右上角标：角色 / 等级', 24, 38);
  ctx.fillStyle = '#9aa0aa';
  ctx.font = '14px "Microsoft YaHei", "SimHei", sans-serif';
  ctx.fillText('角色＝1级角色卡；等级＝2–5级共用卡。角标均为 PNG 素材，不在渲染器里画字符。', 24, 62);
  const cards: { canvas: any; title: string; sub: string }[] = [];
  for (const character of ACTION_CHARACTERS) {
    cards.push({
      canvas: renderBadge({ kind: 'character', character }),
      title: `角色 · ${character}`,
      sub: ACTION_CHARACTER_LABEL[character].hint,
    });
  }
  for (const level of ACTION_LEVELS) {
    cards.push({
      canvas: renderBadge({ kind: 'level', level }),
      title: `等级 · ${level}`,
      sub: ACTION_LEVEL_LABEL[level].zh,
    });
  }
  cards.forEach((card, index) => {
    const col = index % 4;
    const row = Math.floor(index / 4);
    const x = 24 + col * (cellW + 14);
    const y = 90 + row * (cellH + 48);
    ctx.drawImage(card.canvas, x, y, cellW, cellH);
    ctx.fillStyle = '#f2e8cf';
    ctx.font = '600 16px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(card.title, x, y + cellH + 22);
    ctx.fillStyle = '#9aa0aa';
    ctx.font = '12px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.fillText(card.sub, x, y + cellH + 40);
  });
  save(canvas, '对照_角色与等级角标.png', '4×2 角标对照');
}

/* 卡面角标局部放大 */
{
  const canvas = createCanvas(4 * 220 + 40, 260);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#17181c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#e9e7e2';
  ctx.font = '700 20px "Microsoft YaHei", "SimHei", sans-serif';
  ctx.fillText('白I.psd 位置局部（96×96，x=674 y=58）', 24, 32);
  ACTION_CHARACTERS.slice(0, 4).forEach((character, index) => {
    const card = renderBadge({ kind: 'character', character });
    const x = 24 + index * 220;
    ctx.fillStyle = '#0f1012';
    ctx.fillRect(x, 60, 192, 192);
    ctx.drawImage(
      card,
      ACTION_BADGE_BOX.x - 48,
      ACTION_BADGE_BOX.y - 48,
      192,
      192,
      x,
      60,
      192,
      192,
    );
    ctx.fillStyle = '#f2e8cf';
    ctx.font = '600 14px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(character, x + 96, 248);
  });
  save(canvas, '角标_卡面局部放大.png', '角标在卡面上的局部放大');
}

fs.writeFileSync(path.join(OUT, '角标验收清单.json'), JSON.stringify({ warnings, files: manifest }, null, 2));
console.log(JSON.stringify({ out: OUT, files: manifest.length, warnings }, null, 2));
