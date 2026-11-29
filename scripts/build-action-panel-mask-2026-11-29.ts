/**
 * 导出「下半部 UI 面板」的 alpha 遮罩，给行动卡大图做“在面板下层”的裁切。
 *
 * 作者 PSD 的分层是：底色（`Green - Back (Full)`）→ 大图 → UI 面板（`基础行动绿`）→ 文字。
 * 编辑器里的 8 套牌框是「底色 + 面板」合并后的整张 PNG，所以面板镂空处看不到大图。
 * 这里把面板层的 alpha 单独导成一张白底遮罩：渲染时用 `destination-out` 把面板不透明的
 * 区域从大图里挖掉，等于把大图夹回「底色」和「面板」之间，和作者原卡一致。
 *
 * 8 套牌框是同一套雕花版式换色，共用这一张遮罩（已逐套对位检查过没有露边）。
 *
 * 用法：npx vite-node scripts/build-action-panel-mask-2026-11-29.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { readPsd, initializeCanvas } from 'ag-psd';
import { createCanvas } from '@napi-rs/canvas';

initializeCanvas(createCanvas, (w, h) => createCanvas(w, h).getContext('2d').createImageData(w, h));

const ROOT = path.resolve('.');
const SOURCE = 'F:/dsh/MK/mk民间扩展/奥德赛/卡牌/基础行动/绿I.psd';
const LAYER = '基础行动绿';
const OUT = path.join(ROOT, 'public/assets/action/panel-mask.png');

if (!fs.existsSync(SOURCE)) throw new Error(`missing PSD: ${SOURCE}`);

const psd = readPsd(fs.readFileSync(SOURCE), { skipCompositeImageData: true, skipThumbnail: true });

function flatten(roots: unknown): any[] {
  const out: any[] = [];
  const list = Array.isArray(roots) ? roots : [];
  for (const layer of list) {
    if (layer && Array.isArray(layer.children)) out.push(...flatten(layer.children));
    else out.push(layer);
  }
  return out;
}

const panel = flatten(psd.children).find((layer) => layer && layer.name === LAYER);

if (!panel) throw new Error(`layer "${LAYER}" not found in ${SOURCE}`);
if (!panel.canvas) throw new Error(`layer "${LAYER}" has no canvas (linked smart object?)`);

const canvas = createCanvas(psd.width, psd.height);
const ctx = canvas.getContext('2d');
// 只保留 alpha：白底 + 面板 alpha，destination-out 直接按 alpha 挖洞。
ctx.fillStyle = '#fff';
ctx.fillRect(0, 0, psd.width, psd.height);
ctx.globalCompositeOperation = 'destination-in';
ctx.drawImage(panel.canvas, panel.left ?? 0, panel.top ?? 0);
ctx.globalCompositeOperation = 'source-over';

const data = ctx.getImageData(0, 0, psd.width, psd.height).data;
let opaque = 0;
let partial = 0;
for (let i = 3; i < data.length; i += 4) {
  if (data[i] === 255) opaque += 1;
  else if (data[i] > 0) partial += 1;
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, canvas.toBuffer('image/png'));
console.log(
  JSON.stringify(
    {
      out: OUT,
      size: { width: psd.width, height: psd.height },
      layer: { name: LAYER, left: panel.left, top: panel.top, width: panel.canvas.width, height: panel.canvas.height },
      opaque,
      partial,
      coverage: Number(((opaque + partial) / (psd.width * psd.height)).toFixed(3)),
    },
    null,
    2,
  ),
);
