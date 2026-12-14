/**
 * 卡牌四页签验收图（2026-11-28）。
 *
 * 渲染行动卡（基础/高级）、法术卡（黑夜 4 色 / 双色 4 组 / 神圣无色）、
 * 神器卡、部队卡（基本/高级）的排版占位版，并生成汇总图。
 * 不加载实际卡牌素材；牌框/插画窗口/颜色徽章全部程序绘制。
 *
 * 用法：npx vite-node scripts/archive/2026-11/render-card-tabs-2026-11-28.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { ACTION_SAMPLES } from '../../../src/data/actions';
import { renderActionCard } from '../../../src/core/action/renderer';
import { ACTION_FRAME_ASSET, ACTION_ICON_ASSETS, ACTION_BADGE_ASSET } from '../../../src/core/action/template';
import { ARTIFACT_SAMPLES, SPELL_SAMPLES, UNIT_SAMPLES } from '../../../src/core/cards/samples';
import { CARD_LEVELS } from '../../../src/core/cards/template';
import { renderArtifactCard, renderSpellCard, renderUnitCard } from '../../../src/core/cards/renderer';

const ROOT = path.resolve('.');
const OUT = path.join(ROOT, 'docs/00_冲压预览/2026-11-28_卡牌四页签');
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
const warnings: string[] = [];
const manifest: { file: string; width: number; height: number; note: string }[] = [];

function save(canvas: ReturnType<typeof createCanvas>, file: string, note: string) {
  fs.writeFileSync(path.join(OUT, file), canvas.toBuffer('image/png'));
  manifest.push({ file, width: canvas.width, height: canvas.height, note });
}

function renderAction(record: (typeof ACTION_SAMPLES)[number]) {
  return renderActionCard(record, store, create).canvas;
}

const actionBasic = ACTION_SAMPLES.find((sample) => (sample.tier ?? 'basic') === 'basic')!;
const actionAdvanced = ACTION_SAMPLES.find((sample) => sample.tier === 'advanced')!;
save(renderAction(actionBasic), '行动卡_基础_行进.png', '行动卡：基础行动（现有 8 色牌框）');
save(renderAction(actionAdvanced), '行动卡_高级_决心.png', '行动卡：高级行动（金色占位框 + 全幅插画占位）');

for (const record of SPELL_SAMPLES) {
  const canvas = renderSpellCard(record, create).canvas;
  save(canvas, `法术卡_${record.number}_${record.title}.png`, `法术卡：${record.category} ${record.number}`);
}
for (const record of ARTIFACT_SAMPLES) {
  save(renderArtifactCard(record, create).canvas, `神器卡_${record.number}_${record.title}.png`, '神器卡：竖版双效果');
}
for (const record of UNIT_SAMPLES) {
  save(renderUnitCard(record, create, store).canvas, `部队卡_${record.number}_${record.title}.png`, `部队卡：${record.tier}`);
}

/* ---------- 汇总图 ---------- */

function labelCanvas(width: number, height: number, title: string, subtitle: string) {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#17181c';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#e9e7e2';
  ctx.font = '700 28px "Microsoft YaHei", "SimHei", sans-serif';
  ctx.fillText(title, 32, 46);
  ctx.fillStyle = '#9aa0aa';
  ctx.font = '16px "Microsoft YaHei", "SimHei", sans-serif';
  ctx.fillText(subtitle, 32, 72);
  return { canvas, ctx };
}

function paste(ctx: CanvasRenderingContext2D, source: any, x: number, y: number, w: number, h: number, caption: string) {
  ctx.drawImage(source, x, y, w, h);
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.62)';
  ctx.fillRect(x, y + h - 30, w, 30);
  ctx.fillStyle = '#f2e8cf';
  ctx.font = '600 15px "Microsoft YaHei", "SimHei", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(caption, x + 10, y + h - 15);
  ctx.restore();
}

{
  const { canvas, ctx } = labelCanvas(1500, 720, '行动卡：基础 / 高级', '行动卡页签；高级行动为程序绘制的占位框，待真实高级牌框素材替换');
  paste(ctx, renderAction(actionBasic), 40, 100, 600, 819, `基础行动 · ${actionBasic.number} ${actionBasic.title}`);
  paste(ctx, renderAction(actionAdvanced), 700, 100, 600, 819, `高级行动 · ${actionAdvanced.number} ${actionAdvanced.title}`);
  save(canvas, '汇总_行动卡_基础与高级.png', '行动卡基础/高级对照');
}

{
  const cellW = 700;
  const cellH = 500;
  const { canvas, ctx } = labelCanvas(3 * cellW + 80, 3 * cellH + 130, '法术卡：三类颜色规则', '黑夜 4 色 · 双色 4 组 · 神圣无色；横版 1050×750');
  SPELL_SAMPLES.forEach((record, index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const source = renderSpellCard(record, create).canvas;
    paste(ctx, source, 24 + col * (cellW + 12), 100 + row * (cellH + 12), cellW, cellH, `${record.number} ${record.title} · ${record.category}`);
  });
  save(canvas, '汇总_法术卡_九宫格.png', '法术卡三类规则总览');
}

{
  const { canvas, ctx } = labelCanvas(1500, 900, '神器卡', '竖版 822×1122；插画占位 + 标题牌 + 两段效果 + 手/剑图标');
  ARTIFACT_SAMPLES.forEach((record, index) => {
    paste(ctx, renderArtifactCard(record, create).canvas, 40 + index * 740, 100, 600, 819, `${record.number} ${record.title}`);
  });
  save(canvas, '汇总_神器卡.png', '神器卡两款');
}

{
  const { canvas, ctx } = labelCanvas(1500, 900, '部队卡：基本 / 高级', '竖版 822×1122；基本银框、高级金框；右上角等级使用官方 I–V 素材');
  UNIT_SAMPLES.forEach((record, index) => {
    paste(ctx, renderUnitCard(record, create, store).canvas, 40 + index * 740, 100, 600, 819, `${record.number} ${record.title} · ${record.tier}`);
  });
  save(canvas, '汇总_部队卡_基本与高级.png', '部队卡基本/高级对照');
}

{
  const { canvas, ctx } = labelCanvas(1500, 900, '部队卡等级 1–5（同一套官方等级角标）', '等级 1–5 使用作者提供的 I–V.png；行动卡仍只有 2–5');
  CARD_LEVELS.forEach((level, index) => {
    const record = { ...UNIT_SAMPLES[0], level };
    paste(ctx, renderUnitCard(record, create, store).canvas, 18 + index * 295, 100, 280, 382, `${level} 级`);
  });
  save(canvas, '汇总_部队卡_等级1-5.png', '部队卡 1–5 级角标');
}

{
  const { canvas, ctx } = labelCanvas(1900, 760, '四类卡牌总览（排版占位）', '行动 / 法术 / 神器 / 部队；不加载实际素材，仅验收结构');
  const action = renderAction(actionBasic);
  const spell = renderSpellCard(SPELL_SAMPLES[0], create).canvas;
  const artifact = renderArtifactCard(ARTIFACT_SAMPLES[0], create).canvas;
  const unit = renderUnitCard(UNIT_SAMPLES[0], create, store).canvas;
  paste(ctx, action, 30, 100, 360, 491, `行动 · ${actionBasic.title}`);
  paste(ctx, spell, 410, 100, 560, 400, `法术 · ${SPELL_SAMPLES[0].title}`);
  paste(ctx, artifact, 990, 100, 360, 491, `神器 · ${ARTIFACT_SAMPLES[0].title}`);
  paste(ctx, unit, 1370, 100, 360, 491, `部队 · ${UNIT_SAMPLES[0].title}`);
  save(canvas, '汇总_四类卡牌.png', '四页签总览');
}

fs.writeFileSync(path.join(OUT, '渲染清单.json'), JSON.stringify({ warnings, files: manifest }, null, 2));
console.log(JSON.stringify({ out: OUT, files: manifest.length, warnings }, null, 2));
