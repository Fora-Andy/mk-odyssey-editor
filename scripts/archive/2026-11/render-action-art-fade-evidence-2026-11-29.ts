/**
 * 2026-11-29 行动卡大图渐隐（牌框拆层版）证据图。
 *
 * 覆盖：
 *   1. 出血 822×1122 成品图（底色 → 大图 → 文本框 → 文字，渐隐以标题牌中线对称）；
 *   2. 与旧「546 硬切」版的对照长条；
 *   3. 300 DPI 校验。
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/archive/2026-11/render-action-art-fade-evidence-2026-11-29.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { renderActionExport } from '../../../src/core/action/renderer';
import {
  ACTION_ART_FADE,
  ACTION_ART_FADE_CENTER,
  ACTION_FRAME_BACK_ASSET,
  ACTION_FRAME_PANEL_ASSET,
  ACTION_PANEL_OFFSET,
  ACTION_SIZE,
} from '../../../src/core/action/template';
import { TIMING_ASSET } from '../../../src/core/cards/template';
import { ACTION_SAMPLES } from '../../../src/data/actions';
import { readPngDpiBytes, withPngDpiBytes } from '../../../src/core/png-dpi';
import type { ActionAssetStore } from '../../../src/core/action/renderer';
import type { ActionRecord } from '../../../src/core/action/types';

const ROOT = path.resolve('.');
const OUT = path.join(ROOT, 'docs/00_冲压预览/2026-11-29_行动大图羽化与出血线');
fs.mkdirSync(OUT, { recursive: true });

GlobalFonts.registerFromPath('public/assets/fonts/Bangle-Normal.ttf', 'Bangle Normal');
try { GlobalFonts.registerFromPath('C:/Windows/Fonts/simsun.ttc', 'SimSun'); } catch { /* 可选 */ }
try { GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei'); } catch { /* 可选 */ }

const ART_FILE = path.join(OUT, '素材示例_蘑菇.png');
const assets = new Map<string, unknown>();
for (const url of [
  'action/frames/green.png',
  ACTION_FRAME_BACK_ASSET.green,
  ACTION_FRAME_PANEL_ASSET.green,
  'action/badges/character/AAA.png',
  ...Object.values(TIMING_ASSET),
]) {
  try { assets.set(url, await loadImage(path.join(ROOT, 'public/assets', url))); } catch { /* 渲染器报缺资产 */ }
}
const art = await loadImage(ART_FILE);
const artId = 'evidence-art';
assets.set(artId, art);

const store: ActionAssetStore = { get: (p) => assets.get(p) as never };
const factory = (w: number, h: number) => createCanvas(w, h);

const record: ActionRecord = {
  ...ACTION_SAMPLES[0],
  art: { assetId: artId, offsetX: 0, offsetY: 0, scale: 1 },
};

const bleed = renderActionExport(record, store, 'bleed', factory);
const bleedFile = path.join(OUT, '行动_大图_牌框拆层_822.png');
fs.writeFileSync(bleedFile, withPngDpiBytes(bleed.canvas.toBuffer('image/png'), 300));

// 对照：旧版「546 硬切」= 合并牌框 + 按渐隐起点直切，大图到文本框中线以上就断。
const old = createCanvas(ACTION_SIZE.width, ACTION_SIZE.height);
const octx = old.getContext('2d');
const frame = await loadImage(path.join(ROOT, 'public/assets/action/frames/green.png'));
octx.drawImage(frame, 0, 0, ACTION_SIZE.width, ACTION_SIZE.height);
const layer = createCanvas(ACTION_SIZE.width, ACTION_SIZE.height);
const lctx = layer.getContext('2d');
const cover = Math.max(ACTION_SIZE.width / art.width, ACTION_SIZE.height / art.height);
lctx.drawImage(art, 0, 0, art.width * cover, art.height * cover);
const mask = createCanvas(ACTION_SIZE.width, ACTION_SIZE.height);
const mctx = mask.getContext('2d');
mctx.fillStyle = '#000';
mctx.fillRect(0, 0, ACTION_SIZE.width, 546);
lctx.globalCompositeOperation = 'destination-in';
lctx.drawImage(mask, 0, 0);
lctx.globalCompositeOperation = 'source-over';
octx.drawImage(layer, 0, 0);
const cropOld = createCanvas(ACTION_SIZE.width, 340);
cropOld.getContext('2d').drawImage(old, 0, 420, ACTION_SIZE.width, 340, 0, 0, ACTION_SIZE.width, 340);
const cropNew = createCanvas(ACTION_SIZE.width, 340);
cropNew.getContext('2d').drawImage(bleed.canvas, 0, 420, ACTION_SIZE.width, 340, 0, 0, ACTION_SIZE.width, 340);
const compare = createCanvas(ACTION_SIZE.width, 340 * 2 + 40);
const cctx = compare.getContext('2d');
cctx.fillStyle = '#111';
cctx.fillRect(0, 0, compare.width, compare.height);
cctx.drawImage(cropOld, 0, 0);
cctx.drawImage(cropNew, 0, 380);
cctx.fillStyle = '#ffd640';
cctx.font = '22px SimHei, sans-serif';
cctx.textAlign = 'left';
cctx.textBaseline = 'top';
cctx.fillText('旧：合并牌框 + 546 直切（大图被直边截断）', 16, 344);
cctx.fillText(`新：底色 → 大图 → 文本框，中线 ${ACTION_ART_FADE_CENTER}（${ACTION_ART_FADE.start}→${ACTION_ART_FADE.end} 对称）`, 16, 344 + 360);
const compareFile = path.join(OUT, '对比_硬切_vs_牌框拆层.png');
fs.writeFileSync(compareFile, compare.toBuffer('image/png'));

// 8 套拆层素材的对位检查图
const check = createCanvas(ACTION_SIZE.width / 2, 8 * 44 + 8);
const ck = check.getContext('2d');
ck.fillStyle = '#111';
ck.fillRect(0, 0, check.width, check.height);
for (const [index, color] of (Object.keys(ACTION_FRAME_BACK_ASSET) as (keyof typeof ACTION_FRAME_BACK_ASSET)[]).entries()) {
  const back = await loadImage(path.join(ROOT, 'public/assets', ACTION_FRAME_BACK_ASSET[color]));
  const panel = await loadImage(path.join(ROOT, 'public/assets', ACTION_FRAME_PANEL_ASSET[color]));
  const one = createCanvas(ACTION_SIZE.width, ACTION_SIZE.height);
  const octx2 = one.getContext('2d');
  octx2.drawImage(back, 0, 0, ACTION_SIZE.width, ACTION_SIZE.height);
  const offset = ACTION_PANEL_OFFSET[color];
  octx2.drawImage(panel, offset.x, offset.y, panel.width, panel.height);
  ck.drawImage(one, 0, 470, ACTION_SIZE.width, 120, 0, index * 44 + 4, check.width, 44);
}
fs.writeFileSync(path.join(OUT, '八套拆层对位.jpg.png'), check.toBuffer('image/png'));

const dpi = readPngDpiBytes(fs.readFileSync(bleedFile));
console.log(
  JSON.stringify(
    {
      out: OUT,
      bleed: { file: bleedFile, size: bleed.size, dpi, warnings: bleed.warnings },
      fade: { ...ACTION_ART_FADE, center: ACTION_ART_FADE_CENTER },
      compare: compareFile,
    },
    null,
    2,
  ),
);
