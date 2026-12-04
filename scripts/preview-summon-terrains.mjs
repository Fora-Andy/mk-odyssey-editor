/**
 * 2026-12-04 召唤板块地形：作者 `image_已置入地形.psd`「地形」组离屏验收。
 *
 * 逐种地形比较：
 *  - 期望：把 PSD 图层按 left/top 合成到 604×690 画布；
 *  - 实际：编辑器 renderSummonPreview 只画该地形；
 *  - 两者都按裁切六边形裁切后逐像素比较（地形是最底层，不会被其它元素遮挡）。
 *
 * 另外输出「平原」的修改前后对照：旧规则（681×785 素材 cover 贴合）vs 新规则（PSD 图层 1:1）。
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/preview-summon-terrains.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { readPsd, initializeCanvas } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData, loadImage } from '@napi-rs/canvas';
import { DESIGN, renderSummonPreview } from '../src/core/summon/renderer';
import { SUMMON_HEX } from '../src/core/summon/template';
import { TERRAIN_ASSET, TERRAIN_LABEL, terrainPlacement } from '../src/core/summon/elements';

initializeCanvas(createCanvas, undefined, (w, h) => new CanvasImageData(w, h));

const PSD_PATH = 'F:/dsh/MK/mk民间扩展/奥德赛/物料/召唤六角格基底/image_已置入地形.psd';
const OLD_PLAIN = 'public/assets/summon/terrain/plain.png';
const OUT = 'docs/00_冲压预览/2026-12-04_召唤板块地形PSD1比1';
const create = (w, h) => createCanvas(w, h);
const CUT = { width: SUMMON_HEX.cutHeight, height: SUMMON_HEX.cutWidth };
const TERRAIN_IDS = Object.keys(TERRAIN_LABEL);
fs.mkdirSync(OUT, { recursive: true });

function cutToHex(source) {
  const out = create(CUT.width, CUT.height);
  const ctx = out.getContext('2d');
  const radius = CUT.height / 2;
  const halfWidth = (radius * Math.sqrt(3)) / 2;
  const cx = CUT.width / 2;
  const cy = CUT.height / 2;
  const points = [
    [cx, cy - radius], [cx + halfWidth, cy - radius / 2], [cx + halfWidth, cy + radius / 2],
    [cx, cy + radius], [cx - halfWidth, cy + radius / 2], [cx - halfWidth, cy - radius / 2],
  ];
  ctx.beginPath();
  points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(source, -(DESIGN.width / 2 - CUT.width / 2), -(DESIGN.height / 2 - CUT.height / 2));
  return out;
}

function compare(a, b) {
  const A = a.getContext('2d').getImageData(0, 0, a.width, a.height).data;
  const B = b.getContext('2d').getImageData(0, 0, b.width, b.height).data;
  let sum = 0;
  let count = 0;
  let maxAlphaDiff = 0;
  for (let i = 0; i < A.length; i += 4) {
    if (Math.max(A[i + 3], B[i + 3]) < 8) continue;
    sum += Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]);
    maxAlphaDiff = Math.max(maxAlphaDiff, Math.abs(A[i + 3] - B[i + 3]));
    count += 3;
  }
  return { meanRgbDiff: count ? Number((sum / count).toFixed(3)) : 0, maxAlphaDiff };
}

const psd = readPsd(fs.readFileSync(PSD_PATH), { skipCompositeImageData: true, skipThumbnail: true });
const group = psd.children?.find((node) => node.name?.includes('地形') && Array.isArray(node.children));
if (!group) throw new Error('PSD 缺少地形组');

const report = { source: PSD_PATH, entries: [] };
const ROW_HEIGHT = 270;
const sheet = create(1080, 70 + TERRAIN_IDS.length * ROW_HEIGHT);
const sctx = sheet.getContext('2d');
sctx.fillStyle = '#f2f2f4';
sctx.fillRect(0, 0, sheet.width, sheet.height);
sctx.fillStyle = '#1b1d22';
sctx.font = '20px "Microsoft YaHei", sans-serif';
sctx.textAlign = 'center';
sctx.fillText('召唤板块地形：作者 PSD「地形」组（左）vs 编辑器渲染（右），按裁切线裁切', sheet.width / 2, 34);

for (const [index, id] of TERRAIN_IDS.entries()) {
  const placement = terrainPlacement(id);
  if (!placement) throw new Error(`缺少地形摆放数据：${id}`);
  const layer = group.children.find((node) => node.name === TERRAIN_LABEL[id].zh);
  if (!layer?.canvas) throw new Error(`PSD 缺少地形图层 ${TERRAIN_LABEL[id].zh}`);
  const expectedFull = create(psd.width, psd.height);
  expectedFull.getContext('2d').drawImage(layer.canvas, layer.left, layer.top);
  const expected = cutToHex(expectedFull);

  const image = await loadImage(`public/assets/${placement.asset}`);
  const actualFull = renderSummonPreview(
    { schemaVersion: 1, id: `terrain-${id}`, number: '0', title: '', color: 'green', terrain: id, edges: [] },
    { get: (asset) => (asset === placement.asset ? image : undefined) },
    create,
  );
  if (actualFull.warnings.length) throw new Error(`${id}: ${actualFull.warnings.join('；')}`);
  const actual = cutToHex(actualFull.canvas);
  const diff = compare(actual, expected);
  report.entries.push({ id, placement, ...diff });

  fs.writeFileSync(path.join(OUT, `地形_${TERRAIN_LABEL[id].zh}.png`), actual.toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `PSD图层_${TERRAIN_LABEL[id].zh}.png`), expected.toBuffer('image/png'));

  const y = 60 + index * ROW_HEIGHT;
  sctx.fillStyle = '#1b1d22';
  sctx.font = '17px "Microsoft YaHei", sans-serif';
  sctx.fillText(`${TERRAIN_LABEL[id].zh}（${id}） ${placement.width}×${placement.height} @ (${placement.x}, ${placement.y})  平均差 ${diff.meanRgbDiff}`, sheet.width / 2, y);
  const scale = Math.min((sheet.width / 2 - 60) / CUT.width, (ROW_HEIGHT - 30) / CUT.height);
  sctx.drawImage(expected, 20, y + 10, CUT.width * scale, CUT.height * scale);
  sctx.drawImage(actual, sheet.width / 2 + 20, y + 10, CUT.width * scale, CUT.height * scale);
}
fs.writeFileSync(path.join(OUT, '00_地形_八种_PSD对照.png'), sheet.toBuffer('image/png'));

// 平原：修改前后（旧素材 cover 贴合 vs PSD 图层 1:1）
const oldPlain = await loadImage(OLD_PLAIN);
const beforeFull = create(DESIGN.width, DESIGN.height);
const bctx = beforeFull.getContext('2d');
const cx = DESIGN.width / 2;
const cy = DESIGN.height / 2;
const radius = SUMMON_HEX.bleedWidth / 2;
const halfWidth = (radius * Math.sqrt(3)) / 2;
bctx.beginPath();
[[cx, cy - radius], [cx + halfWidth, cy - radius / 2], [cx + halfWidth, cy + radius / 2], [cx, cy + radius], [cx - halfWidth, cy + radius / 2], [cx - halfWidth, cy - radius / 2]]
  .forEach(([x, y], i) => (i ? bctx.lineTo(x, y) : bctx.moveTo(x, y)));
bctx.closePath();
bctx.clip();
const oldScale = Math.max(SUMMON_HEX.bleedHeight / oldPlain.width, SUMMON_HEX.bleedWidth / oldPlain.height);
bctx.drawImage(oldPlain, cx - (oldPlain.width * oldScale) / 2, cy - (oldPlain.height * oldScale) / 2, oldPlain.width * oldScale, oldPlain.height * oldScale);
const before = cutToHex(beforeFull);
const newPlain = await loadImage(`public/assets/${TERRAIN_ASSET.plain}`);
const after = cutToHex(
  renderSummonPreview(
    { schemaVersion: 1, id: 'terrain-plain', number: '0', title: '', color: 'green', terrain: 'plain', edges: [] },
    { get: (asset) => (asset === TERRAIN_ASSET.plain ? newPlain : undefined) },
    create,
  ).canvas,
);
const beforeAfter = create(CUT.width * 3, CUT.height + 60);
const bac = beforeAfter.getContext('2d');
bac.fillStyle = '#fff';
bac.fillRect(0, 0, beforeAfter.width, beforeAfter.height);
bac.fillStyle = '#111';
bac.font = '18px "Microsoft YaHei"';
bac.fillText('修改前：681×785 素材 cover 贴合', 10, 26);
bac.fillText('修改后：PSD 图层 601×692 @ (2,-1)', CUT.width + 10, 26);
bac.fillText('差异 ×2', CUT.width * 2 + 10, 26);
bac.drawImage(before, 0, 50);
bac.drawImage(after, CUT.width, 50);
const A = before.getContext('2d').getImageData(0, 0, CUT.width, CUT.height).data;
const B = after.getContext('2d').getImageData(0, 0, CUT.width, CUT.height).data;
const diffCanvas = create(CUT.width, CUT.height);
const dctx = diffCanvas.getContext('2d');
const outDiff = dctx.createImageData(CUT.width, CUT.height);
for (let i = 0; i < A.length; i += 4) {
  const d = Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]);
  const v = Math.min(255, d * 4);
  outDiff.data[i] = v; outDiff.data[i + 1] = v; outDiff.data[i + 2] = v; outDiff.data[i + 3] = 255;
}
dctx.putImageData(outDiff, 0, 0);
bac.drawImage(diffCanvas, CUT.width * 2, 50);
fs.writeFileSync(path.join(OUT, '01_地形_平原_修改前后.png'), beforeAfter.toBuffer('image/png'));

fs.writeFileSync(path.join(OUT, '02_像素比对报告.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
for (const entry of report.entries) {
  console.log(`${entry.id.padEnd(8)} ${entry.placement.width}×${entry.placement.height} @ (${entry.placement.x}, ${entry.placement.y}) 平均差=${entry.meanRgbDiff} alpha最大差=${entry.maxAlphaDiff}`);
}
