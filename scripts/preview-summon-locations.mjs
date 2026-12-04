/**
 * 地点验收图：用**真实的编辑器渲染器**逐个地点出图，按裁切线裁掉出血，并和作者 PSD 的图层逐像素对照。
 *
 * 输出目录：docs/00_冲压预览/2026-12-03_召唤板块地点摆放/
 *   - 地点_<名字>.png        单个地点的裁切预览（六边形外透明）
 *   - 00_地点_28个_逐格预览.png  总览（给作者验收用）
 *   - 01_PSD对照_<名字>.png    左=作者 PSD 图层，右=编辑器渲染
 *   - 01_PSD对照_总览.png
 *   - 02_比对报告.json        每个地点的像素差
 *
 * 用法：
 *   node node_modules/vite-node/vite-node.mjs scripts/preview-summon-locations.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { readPsd, initializeCanvas } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData, loadImage } from '@napi-rs/canvas';
import { DESIGN, HEX_SIZE, renderSummonPreview } from '../src/core/summon/renderer';
import { SUMMON_HEX } from '../src/core/summon/template';
import { LOCATION_IDS, TERRAIN_ASSET, locationAsset } from '../src/core/summon/elements';
import { LOCATION_PLACEMENTS, locationPlacementAsset } from '../src/core/summon/location-layout';

initializeCanvas(createCanvas, undefined, (w, h) => new CanvasImageData(w, h));

const PSD_PATH = 'F:/dsh/MK/mk民间扩展/奥德赛/物料/召唤六角格基底/image_已置入地形与地点.psd';
const OUT_DIR = 'docs/00_冲压预览/2026-12-03_召唤板块地点摆放';
const PSD_GROUP = '地点';
const LAYER_TO_ASSET = { 瘴气喷涌泉: '瘴气喷涌点' };

/**
 * 裁切六边形（设计画布坐标，尖顶）：模板裁切 51.6 × 45.0 mm →
 * 平顶 609 × 531，转到设计坐标变成 531 宽 × 609 高。
 */
const CUT_HEX = {
  cx: DESIGN.width / 2,
  cy: DESIGN.height / 2,
  width: SUMMON_HEX.cutHeight,
  height: SUMMON_HEX.cutWidth,
};
const CUT = { width: CUT_HEX.width, height: CUT_HEX.height };

function cutHexPoints(cx, cy, width, height) {
  const R = height / 2;
  const w = (R * Math.sqrt(3)) / 2;
  return [
    [cx, cy - R],
    [cx + w, cy - R / 2],
    [cx + w, cy + R / 2],
    [cx, cy + R],
    [cx - w, cy + R / 2],
    [cx - w, cy - R / 2],
  ];
}

/** 把设计画布按裁切六边形裁出来，六边形外透明 */
function cutToHex(designCanvas) {
  const out = createCanvas(CUT.width, CUT.height);
  const ctx = out.getContext('2d');
  ctx.save();
  ctx.beginPath();
  cutHexPoints(CUT.width / 2, CUT.height / 2, CUT.width, CUT.height).forEach(([x, y], i) =>
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y),
  );
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(designCanvas, -(CUT_HEX.cx - CUT.width / 2), -(CUT_HEX.cy - CUT.height / 2));
  ctx.restore();
  return out;
}

const round = (v, d = 2) => Number(v.toFixed(d));

function dataOf(canvas) {
  return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
}

/** 两张图逐像素比：只统计至少一边不透明的像素 */
function compare(a, b) {
  const A = dataOf(a);
  const B = dataOf(b);
  let sum = 0;
  let n = 0;
  let maxAlpha = 0;
  for (let i = 0; i < A.length; i += 4) {
    const alpha = Math.max(A[i + 3], B[i + 3]);
    if (alpha < 8) continue;
    sum += Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]);
    n += 3;
    maxAlpha = Math.max(maxAlpha, Math.abs(A[i + 3] - B[i + 3]));
  }
  return { meanRgbDiff: n ? round(sum / n) : 0, maxAlphaDiff: maxAlpha, compared: n / 3 };
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const psd = readPsd(fs.readFileSync(PSD_PATH), { skipCompositeImageData: true, skipThumbnail: true });
  const group = psd.children.find((n) => n.name === PSD_GROUP);
  const layers = new Map();
  for (const layer of group.children) layers.set(LAYER_TO_ASSET[layer.name] ?? layer.name, layer);

  const terrain = await loadImage(`public/assets/${TERRAIN_ASSET.plain}`);
  const transparent = createCanvas(1, 1); // 只比较地点本身，不掺地形
  const images = new Map();
  for (const id of LOCATION_IDS) {
    const assetPath = locationPlacementAsset(id, locationAsset(id));
    images.set(assetPath, await loadImage(`public/assets/${assetPath}`));
  }

  const storeFor = (withTerrain) => ({
    get: (p) => (p === TERRAIN_ASSET.plain ? (withTerrain ? terrain : transparent) : images.get(p)),
  });

  // 作者 PSD 图层：单图层（不带地形），同样裁到裁切六边形
  const psdCut = new Map();
  for (const [id, layer] of layers) {
    if (!layer.canvas) continue;
    const full = createCanvas(psd.width, psd.height);
    full.getContext('2d').drawImage(layer.canvas, layer.left, layer.top);
    psdCut.set(id, cutToHex(full));
  }

  const report = { source: PSD_PATH, cutHex: { width: CUT.width, height: CUT.height }, entries: [] };
  const perLocationPreview = new Map();

  for (const id of LOCATION_IDS) {
    const record = {
      schemaVersion: 1,
      id: `preview-${id}`,
      number: '0',
      title: id,
      color: 'green',
      terrain: 'plain',
      location: id,
      edges: [null, null, null, null, null, null],
      traits: {},
    };
    const create = (w, h) => createCanvas(w, h);
    // 验收图：带平原地形；比对图：只有地点（避免地形差异干扰判断）
    const withTerrain = cutToHex(renderSummonPreview(record, storeFor(true), create).canvas);
    const renderedCut = cutToHex(renderSummonPreview(record, storeFor(false), create).canvas);
    perLocationPreview.set(id, withTerrain);
    fs.writeFileSync(path.join(OUT_DIR, `地点_${id}.png`), withTerrain.toBuffer('image/png'));

    const expected = psdCut.get(id);
    const cmp = expected ? compare(renderedCut, expected) : null;
    if (expected) {
      const pair = createCanvas(CUT.width * 2 + 24, CUT.height + 30);
      const pctx = pair.getContext('2d');
      pctx.fillStyle = '#ffffff';
      pctx.fillRect(0, 0, pair.width, pair.height);
      pctx.font = '18px "Microsoft YaHei", sans-serif';
      pctx.fillStyle = '#111';
      pctx.fillText(`作者 PSD 图层：${id}`, 8, 22);
      pctx.fillText(`编辑器渲染（平均差 ${cmp.meanRgbDiff}）`, CUT.width + 32, 22);
      pctx.drawImage(expected, 0, 30);
      pctx.drawImage(renderedCut, CUT.width + 24, 30);
      fs.writeFileSync(path.join(OUT_DIR, `01_PSD对照_${id}.png`), pair.toBuffer('image/png'));
    }
    report.entries.push({ id, asset: locationPlacementAsset(id, locationAsset(id)), placement: LOCATION_PLACEMENTS[id], ...cmp });
  }

  // 总览（每格 = 裁切后的地点）
  const cases = LOCATION_IDS.length;
  const cols = 7;
  const rowsN = Math.ceil(cases / cols);
  const thumb = 232;
  const labelH = 24;
  const sheet = createCanvas(cols * thumb, rowsN * (thumb + labelH));
  const sctx = sheet.getContext('2d');
  sctx.fillStyle = '#f4f4f6';
  sctx.fillRect(0, 0, sheet.width, sheet.height);
  sctx.font = '16px "Microsoft YaHei", sans-serif';
  sctx.textAlign = 'center';
  LOCATION_IDS.forEach((id, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const ox = col * thumb;
    const oy = row * (thumb + labelH);
    sctx.fillStyle = '#1d1f24';
    sctx.fillText(id, ox + thumb / 2, oy + 18);
    const img = perLocationPreview.get(id);
    const s = Math.min((thumb - 10) / img.width, (thumb - labelH - 8) / img.height);
    sctx.drawImage(img, ox + (thumb - img.width * s) / 2, oy + labelH + (thumb - labelH - img.height * s) / 2, img.width * s, img.height * s);
  });
  fs.writeFileSync(path.join(OUT_DIR, '00_地点_28个_逐格预览.png'), sheet.toBuffer('image/png'));

  fs.writeFileSync(path.join(OUT_DIR, '02_比对报告.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  const worst = [...report.entries].filter((e) => e.meanRgbDiff !== undefined).sort((a, b) => b.meanRgbDiff - a.meanRgbDiff);
  console.log(`裁切六边形 ${CUT.width} × ${CUT.height}（裁切线以内，出血已去掉）`);
  console.log(`输出 ${OUT_DIR}`);
  console.log('\n与作者 PSD 图层的像素差（越小越一致）：');
  for (const e of worst) console.log(`  ${e.id.padEnd(14)} 平均差=${String(e.meanRgbDiff).padStart(5)}  alpha最大差=${e.maxAlphaDiff}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
