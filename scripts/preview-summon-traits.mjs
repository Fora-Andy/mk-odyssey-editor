/** 地点特性验收：作者 PSD「能力」组逐像素对照与双参考线预览。 */
import fs from 'node:fs';
import path from 'node:path';
import { readPsd, initializeCanvas } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData, loadImage } from '@napi-rs/canvas';
import { DESIGN, renderSummonPreview } from '../src/core/summon/renderer';
import { SUMMON_HEX } from '../src/core/summon/template';
import { TERRAIN_ASSET, TRAIT_ASSET, traitPlacement } from '../src/core/summon/elements';

initializeCanvas(createCanvas, undefined, (w, h) => new CanvasImageData(w, h));
const PSD_PATH = 'F:/dsh/MK/mk民间扩展/奥德赛/物料/召唤六角格基底/image_已置入地形与地点.psd';
const OUT = 'docs/00_冲压预览/2026-12-04_召唤板块特性PSD摆放';
const CASES = [{ id: 'ambush', label: '伏击' }, { id: 'pursuit', label: '追击' }];
const CUT = { width: SUMMON_HEX.cutHeight, height: SUMMON_HEX.cutWidth };
const create = (w, h) => createCanvas(w, h);
fs.mkdirSync(OUT, { recursive: true });

function record(trait) {
  return {
    schemaVersion: 1,
    id: `trait-${trait}`,
    number: '0',
    title: '',
    color: 'green',
    terrain: 'plain',
    edges: [null, null, null, null, null, null],
    traits: { [trait]: true },
  };
}

function cutToHex(source) {
  const out = create(CUT.width, CUT.height);
  const ctx = out.getContext('2d');
  const radius = CUT.height / 2;
  const halfWidth = radius * Math.sqrt(3) / 2;
  const cx = CUT.width / 2;
  const cy = CUT.height / 2;
  const points = [
    [cx, cy - radius], [cx + halfWidth, cy - radius / 2], [cx + halfWidth, cy + radius / 2],
    [cx, cy + radius], [cx - halfWidth, cy + radius / 2], [cx - halfWidth, cy - radius / 2],
  ];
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
const ability = psd.children?.find((node) => node.name === '能力');
if (!ability?.children) throw new Error('PSD 缺少能力组');
const psdLayers = new Map(ability.children.map((layer) => [`能力/${layer.name}`, layer]));
const terrain = await loadImage(`public/assets/${TERRAIN_ASSET.plain}`);
const transparent = createCanvas(1, 1);
const traitImages = new Map();
for (const asset of Object.values(TRAIT_ASSET)) traitImages.set(asset, await loadImage(`public/assets/${asset}`));
const store = (withTerrain) => ({ get: (id) => id === TERRAIN_ASSET.plain ? (withTerrain ? terrain : transparent) : traitImages.get(id) });
const report = { source: PSD_PATH, entries: [] };
const sheet = create(1080, 880);
const sctx = sheet.getContext('2d');
sctx.fillStyle = '#f4f4f6';
sctx.fillRect(0, 0, sheet.width, sheet.height);
sctx.font = '18px "Microsoft YaHei", sans-serif';
sctx.textAlign = 'center';

for (let row = 0; row < CASES.length; row++) {
  const item = CASES[row];
  const placement = traitPlacement(item.id);
  const renderedResult = renderSummonPreview(record(item.id), store(false), create);
  if (renderedResult.warnings.length) throw new Error(renderedResult.warnings.join('；'));
  const rendered = cutToHex(renderedResult.canvas);
  const layer = psdLayers.get(placement.sourceLayer);
  if (!layer?.canvas) throw new Error(`PSD 缺少 ${placement.sourceLayer} 像素`);
  const full = createCanvas(psd.width, psd.height);
  full.getContext('2d').drawImage(layer.canvas, layer.left, layer.top);
  const expected = cutToHex(full);
  const diff = compare(rendered, expected);
  report.entries.push({ trait: item.id, placement, ...diff });

  const withTerrain = renderSummonPreview(record(item.id), store(true), create);
  fs.writeFileSync(path.join(OUT, `单项_${item.label}.png`), cutToHex(withTerrain.canvas).toBuffer('image/png'));
  const guided = renderSummonPreview(record(item.id), store(true), create, { drawGuides: true });
  fs.writeFileSync(path.join(OUT, `参考线_${item.label}.png`), guided.canvas.toBuffer('image/png'));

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
  fs.writeFileSync(path.join(OUT, `对照_${item.label}.png`), pair.toBuffer('image/png'));

  const panels = [{ label: `${item.label} · PSD 原图层`, image: expected }, { label: `${item.label} · 编辑器`, image: rendered }];
  for (let col = 0; col < panels.length; col++) {
    const panel = panels[col];
    const x = col * 540;
    const y = row * 440;
    sctx.fillStyle = '#1d1f24';
    sctx.fillText(panel.label, x + 270, y + 26);
    const scale = Math.min(520 / panel.image.width, 390 / panel.image.height);
    sctx.drawImage(panel.image, x + (540 - panel.image.width * scale) / 2, y + 38 + (390 - panel.image.height * scale) / 2, panel.image.width * scale, panel.image.height * scale);
  }
}

fs.writeFileSync(path.join(OUT, '00_PSD特性_对照总览.png'), sheet.toBuffer('image/png'));
fs.writeFileSync(path.join(OUT, '01_像素比对报告.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(`输出 ${OUT}`);
for (const entry of report.entries) console.log(`${entry.placement.sourceLayer} ${entry.placement.width}×${entry.placement.height} @ (${entry.placement.x},${entry.placement.y}) 平均差=${entry.meanRgbDiff} alpha最大差=${entry.maxAlphaDiff}`);
