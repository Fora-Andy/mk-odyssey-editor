/** 元素墙验收：12 个方向逐张对照 PSD，并生成三种元素的四边组合图。 */
import fs from 'node:fs';
import path from 'node:path';
import { readPsd, initializeCanvas } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData, loadImage } from '@napi-rs/canvas';
import { DESIGN, renderSummonPreview } from '../src/core/summon/renderer';
import { SUMMON_HEX } from '../src/core/summon/template';
import { ELEMENT_WALL_ASSETS, TERRAIN_ASSET, elementWallPlacement } from '../src/core/summon/elements';

initializeCanvas(createCanvas, undefined, (w, h) => new CanvasImageData(w, h));
const PSD_PATH = 'F:/dsh/MK/mk民间扩展/奥德赛/物料/召唤六角格基底/image_已置入地形与地点.psd';
const OUT = 'docs/00_冲压预览/2026-12-04_召唤板块元素墙';
const WALLS = ['ice', 'fire', 'wind'];
const WALL_LABEL = { ice: '冰墙', fire: '火墙', wind: '风墙' };
const EDGES = [0, 1, 2, 3];
const EDGE_LABEL = ['右', '右下', '左下', '左'];
const CUT = { width: SUMMON_HEX.cutHeight, height: SUMMON_HEX.cutWidth };
fs.mkdirSync(OUT, { recursive: true });

function cutToHex(source) {
  const out = createCanvas(CUT.width, CUT.height);
  const ctx = out.getContext('2d');
  const R = CUT.height / 2;
  const w = R * Math.sqrt(3) / 2;
  const cx = CUT.width / 2;
  const cy = CUT.height / 2;
  const points = [[cx, cy - R], [cx + w, cy - R / 2], [cx + w, cy + R / 2], [cx, cy + R], [cx - w, cy + R / 2], [cx - w, cy - R / 2]];
  ctx.beginPath();
  points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(source, -(DESIGN.width / 2 - CUT.width / 2), -(DESIGN.height / 2 - CUT.height / 2));
  return out;
}

function compare(a, b) {
  const A = a.getContext('2d').getImageData(0, 0, a.width, a.height).data;
  const B = b.getContext('2d').getImageData(0, 0, b.width, b.height).data;
  let sum = 0;
  let n = 0;
  let maxAlphaDiff = 0;
  for (let i = 0; i < A.length; i += 4) {
    if (Math.max(A[i + 3], B[i + 3]) < 8) continue;
    sum += Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]);
    maxAlphaDiff = Math.max(maxAlphaDiff, Math.abs(A[i + 3] - B[i + 3]));
    n += 3;
  }
  return { meanRgbDiff: n ? Number((sum / n).toFixed(3)) : 0, maxAlphaDiff };
}

function record(wall, edge) {
  const edges = [null, null, null, null, null, null];
  if (edge === undefined) for (const index of EDGES) edges[index] = { wall };
  else edges[edge] = { wall };
  return { schemaVersion: 1, id: `wall-${wall}-${edge ?? 'all'}`, number: '0', title: '', color: 'green', terrain: 'plain', edges, traits: {} };
}

const psd = readPsd(fs.readFileSync(PSD_PATH), { skipCompositeImageData: true, skipThumbnail: true });
const psdLayers = new Map();
for (const group of psd.children ?? []) {
  if (group.name !== '左右墙' && group.name !== '下侧墙') continue;
  for (const layer of group.children ?? []) psdLayers.set(`${group.name}/${layer.name}`, layer);
}
const terrain = await loadImage(`public/assets/${TERRAIN_ASSET.plain}`);
const transparent = createCanvas(1, 1);
const images = new Map();
for (const asset of ELEMENT_WALL_ASSETS) images.set(asset, await loadImage(`public/assets/${asset}`));
const store = (withTerrain) => ({ get: (id) => id === TERRAIN_ASSET.plain ? (withTerrain ? terrain : transparent) : images.get(id) });
const create = (w, h) => createCanvas(w, h);
const report = { source: PSD_PATH, cut: CUT, entries: [] };
const singles = new Map();

for (const wall of WALLS) {
  for (const edge of EDGES) {
    const placement = elementWallPlacement(wall, edge);
    const result = renderSummonPreview(record(wall, edge), store(false), create);
    if (result.warnings.length) throw new Error(`${wall}/${edge}: ${result.warnings.join('；')}`);
    const rendered = cutToHex(result.canvas);
    const layer = psdLayers.get(placement.sourceLayer);
    const full = createCanvas(psd.width, psd.height);
    full.getContext('2d').drawImage(layer.canvas, layer.left, layer.top);
    const expected = cutToHex(full);
    const diff = compare(rendered, expected);
    report.entries.push({ wall, edge, sourceLayer: placement.sourceLayer, placement, ...diff });

    const preview = cutToHex(renderSummonPreview(record(wall, edge), store(true), create).canvas);
    singles.set(`${wall}-${edge}`, preview);
    fs.writeFileSync(path.join(OUT, `单项_${WALL_LABEL[wall]}_${EDGE_LABEL[edge]}.png`), preview.toBuffer('image/png'));
    const pair = createCanvas(CUT.width * 2 + 24, CUT.height + 30);
    const pctx = pair.getContext('2d');
    pctx.fillStyle = '#fff';
    pctx.fillRect(0, 0, pair.width, pair.height);
    pctx.font = '18px "Microsoft YaHei", sans-serif';
    pctx.fillStyle = '#111';
    pctx.fillText(`PSD：${placement.sourceLayer}`, 8, 22);
    pctx.fillText(`编辑器：平均差 ${diff.meanRgbDiff}`, CUT.width + 32, 22);
    pctx.drawImage(expected, 0, 30);
    pctx.drawImage(rendered, CUT.width + 24, 30);
    fs.writeFileSync(path.join(OUT, `对照_${WALL_LABEL[wall]}_${EDGE_LABEL[edge]}.png`), pair.toBuffer('image/png'));
  }
}

const thumb = 232;
const labelH = 26;
const sheet = createCanvas(4 * thumb, 3 * (thumb + labelH));
const sctx = sheet.getContext('2d');
sctx.fillStyle = '#f4f4f6';
sctx.fillRect(0, 0, sheet.width, sheet.height);
sctx.font = '16px "Microsoft YaHei", sans-serif';
sctx.textAlign = 'center';
for (let row = 0; row < WALLS.length; row++) {
  for (let col = 0; col < EDGES.length; col++) {
    const wall = WALLS[row];
    const edge = EDGES[col];
    const x = col * thumb;
    const y = row * (thumb + labelH);
    sctx.fillStyle = '#1d1f24';
    sctx.fillText(`${WALL_LABEL[wall]} · ${EDGE_LABEL[edge]}`, x + thumb / 2, y + 19);
    const image = singles.get(`${wall}-${edge}`);
    const scale = Math.min((thumb - 10) / image.width, (thumb - labelH - 8) / image.height);
    sctx.drawImage(image, x + (thumb - image.width * scale) / 2, y + labelH + (thumb - labelH - image.height * scale) / 2, image.width * scale, image.height * scale);
  }
}
fs.writeFileSync(path.join(OUT, '00_元素墙_四边十二项总览.png'), sheet.toBuffer('image/png'));

const combo = createCanvas(3 * 542, 655);
const cctx = combo.getContext('2d');
cctx.fillStyle = '#f4f4f6';
cctx.fillRect(0, 0, combo.width, combo.height);
cctx.font = '20px "Microsoft YaHei", sans-serif';
cctx.textAlign = 'center';
for (let index = 0; index < WALLS.length; index++) {
  const wall = WALLS[index];
  cctx.fillStyle = '#1d1f24';
  cctx.fillText(`${WALL_LABEL[wall]} · 四边组合`, index * 542 + 271, 28);
  const result = renderSummonPreview(record(wall), store(true), create);
  if (result.warnings.length) throw new Error(`${wall}/all: ${result.warnings.join('；')}`);
  const image = cutToHex(result.canvas);
  cctx.drawImage(image, index * 542 + (542 - image.width) / 2, 42);
  fs.writeFileSync(path.join(OUT, `组合_${WALL_LABEL[wall]}_四边.png`), image.toBuffer('image/png'));
}
fs.writeFileSync(path.join(OUT, '01_冰火风_四边组合总览.png'), combo.toBuffer('image/png'));
fs.writeFileSync(path.join(OUT, '02_像素比对报告.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(`输出 ${OUT}`);
for (const entry of report.entries) console.log(`${entry.sourceLayer.padEnd(12)} 平均差=${entry.meanRgbDiff} alpha最大差=${entry.maxAlphaDiff}`);
