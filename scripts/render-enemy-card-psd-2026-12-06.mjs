/**
 * 2026-12-06 敌人 / 卡牌分层 PSD 验收产物。
 *
 * 产出（docs/00_冲压预览/2026-12-06_敌人与卡牌分层PSD/）：
 *  - 敌人 1791×1199 / 四类卡 822×1122 的可打开 PSD 样本；
 *  - 00_验收报告.json：文档、模板层、图层树与坐标、反向合成差异、圆形裁切检查；
 *  - 每个样本的对照图、差异热力图、图层缩略图总览。
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/render-enemy-card-psd-2026-12-06.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { initializeCanvas, readPsd, writePsdUint8Array } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';
import '../tests/setup-fonts';
import { loadCardStore, loadEnemyStore } from '../tests/enemy-card-fixtures';
import { ENEMIES } from '../src/data/enemies';
import { ACTION_SAMPLES } from '../src/data/actions';
import { ARTIFACT_SAMPLES, SPELL_SAMPLES, UNIT_SAMPLES } from '../src/core/cards/samples';
import { unitPsdLayerAssets } from '../src/core/cards/template';
import {
  ENEMY_PSD_PAGE,
  ENEMY_TEMPLATE_LAYER_NAME,
  buildEnemyPsd,
  enemyPsdFileName,
  writeEnemyPsd,
} from '../src/core/enemy-psd';
import {
  CARD_PSD_PAGE,
  CARD_TEMPLATE_LAYER_NAME,
  buildActionPsd,
  buildCardPsd,
  cardPsdFileName,
  writeCardPsd,
} from '../src/core/cards/export-psd';
import { CIRCLE_CUT_CLIP_RADIUS, CIRCLE_TEMPLATE } from '../src/core/template-bleed';

initializeCanvas(createCanvas, (w, h) => new CanvasImageData(w, h));
const create = (w, h) => createCanvas(w, h);
const OUT = 'docs/00_冲压预览/2026-12-06_敌人与卡牌分层PSD';
fs.mkdirSync(OUT, { recursive: true });
const TOLERANCE = { meanRgb: 0.5, maxAlpha: 2 };

const enemyStore = await loadEnemyStore();
const cardStore = await loadCardStore(unitPsdLayerAssets());

const CASES = [
  { id: '01', label: '敌人 · 圣水蜘蛛', page: ENEMY_PSD_PAGE, template: ENEMY_TEMPLATE_LAYER_NAME, build: () => buildEnemyPsd(ENEMIES[3], enemyStore, create), fileName: enemyPsdFileName(ENEMIES[3]), write: writeEnemyPsd },
  { id: '02', label: '行动卡 · 行进', page: CARD_PSD_PAGE, template: CARD_TEMPLATE_LAYER_NAME, build: () => buildActionPsd(ACTION_SAMPLES[0], cardStore, create), fileName: cardPsdFileName(ACTION_SAMPLES[0].number, ACTION_SAMPLES[0].title), write: writeCardPsd },
  { id: '03', label: '法术卡 · 火焰箭', page: CARD_PSD_PAGE, template: CARD_TEMPLATE_LAYER_NAME, build: () => buildCardPsd('spell', SPELL_SAMPLES[0], cardStore, create), fileName: cardPsdFileName(SPELL_SAMPLES[0].number, SPELL_SAMPLES[0].title), write: writeCardPsd },
  { id: '04', label: '神器卡', page: CARD_PSD_PAGE, template: CARD_TEMPLATE_LAYER_NAME, build: () => buildCardPsd('artifact', ARTIFACT_SAMPLES[0], cardStore, create), fileName: cardPsdFileName(ARTIFACT_SAMPLES[0].number, ARTIFACT_SAMPLES[0].title), write: writeCardPsd },
  { id: '05', label: '部队卡', page: CARD_PSD_PAGE, template: CARD_TEMPLATE_LAYER_NAME, build: () => buildCardPsd('unit', UNIT_SAMPLES[0], cardStore, create), fileName: cardPsdFileName(UNIT_SAMPLES[0].number, UNIT_SAMPLES[0].title), write: writeCardPsd },
];

function flatten(psd) {
  const out = [];
  for (const node of psd.children ?? []) {
    if (node.children) for (const child of node.children) out.push({ group: node.name, layer: child });
    else out.push({ group: null, layer: node });
  }
  return out;
}

function alphaBounds(image) {
  const { width, height, data } = image;
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] === 0) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  return { left, top, right, bottom };
}

const rgba = (canvas) => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;

function compare(a, b) {
  const A = rgba(a);
  const B = rgba(b);
  let sum = 0, count = 0, maxAlphaDiff = 0, exact = 0, visible = 0;
  for (let i = 0; i < A.length; i += 4) {
    const alphaDiff = Math.abs(A[i + 3] - B[i + 3]);
    maxAlphaDiff = Math.max(maxAlphaDiff, alphaDiff);
    if (Math.max(A[i + 3], B[i + 3]) < 8) continue;
    visible += 1;
    const diff = Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]);
    if (diff === 0 && alphaDiff === 0) exact += 1;
    sum += diff;
    count += 3;
  }
  return {
    meanRgbDiff: count ? Number((sum / count).toFixed(4)) : 0,
    maxAlphaDiff,
    visiblePixels: visible,
    exactMatchRatio: visible ? Number((exact / visible).toFixed(4)) : 1,
  };
}

function diffHeatmap(a, b) {
  const canvas = create(a.width, a.height);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(a.width, a.height);
  const A = rgba(a);
  const B = rgba(b);
  for (let i = 0; i < A.length; i += 4) {
    const diff = Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) + Math.abs(A[i + 3] - B[i + 3]);
    const value = Math.min(255, diff * 16);
    image.data[i] = value;
    image.data[i + 1] = Math.min(255, Math.round(value * 0.35));
    image.data[i + 2] = Math.min(255, Math.round((255 - value) * 0.35));
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function contactSheet(build, psd, label) {
  const flat = [...flatten(psd)].reverse();
  const cols = 3;
  const cellW = 260;
  const cellH = 260;
  const headerH = 92;
  const rows = Math.ceil(flat.length / cols);
  const sheet = create(cols * cellW + 24, headerH + rows * cellH + 16);
  const ctx = sheet.getContext('2d');
  ctx.fillStyle = '#14151a';
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.fillStyle = '#f5d98b';
  ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
  ctx.fillText(`${label} · PSD 图层树回读（面板从上到下）`, 20, 38);
  ctx.fillStyle = '#9aa0ae';
  ctx.font = '15px "Microsoft YaHei", sans-serif';
  const textCount = flat.filter(({ layer }) => !!layer.text).length;
  const backupCount = flat.filter(({ layer }) => !!layer.hidden && layer.name.endsWith('（栅格备份）')).length;
  ctx.fillText(`${build.groups.length} 组 · ${flat.length} 图层 · ${psd.width}×${psd.height} · 300 PPI · 可编辑文本 ${textCount} + 隐藏栅格备份 ${backupCount}`, 20, 64);
  flat.forEach(({ group, layer }, index) => {
    const x = 12 + (index % cols) * cellW;
    const y = headerH + Math.floor(index / cols) * cellH;
    ctx.fillStyle = '#1e2027';
    ctx.fillRect(x + 4, y + 4, cellW - 8, cellH - 8);
    ctx.fillStyle = '#f5d98b';
    ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
    ctx.fillText(group ?? '（根）', x + 14, y + 28);
    ctx.fillStyle = layer.hidden ? '#777d8a' : layer.text ? '#7ad7ff' : '#fff';
    ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
    ctx.fillText(layer.name, x + 14, y + 50);
    ctx.fillStyle = '#9aa0ae';
    ctx.font = '12px Consolas, monospace';
    ctx.fillText(`[${layer.left},${layer.top},${layer.right},${layer.bottom}] ${layer.blendMode}`, x + 14, y + 70);
    ctx.fillStyle = layer.text ? '#7ad7ff' : '#777d8a';
    ctx.font = '12px "Microsoft YaHei", sans-serif';
    if (layer.text) {
      ctx.fillText(`TXT · ${layer.text.style.font.name} ${layer.text.style.fontSize}px · ${layer.text.text.replace(/\r?\n/g, ' / ').slice(0, 30)}`, x + 14, y + 88);
    } else if (layer.hidden) {
      ctx.fillText('HIDDEN · 栅格备份（默认隐藏）', x + 14, y + 88);
    }
    if (layer.imageData) {
      const lc = create(layer.imageData.width, layer.imageData.height);
      lc.getContext('2d').putImageData(new CanvasImageData(layer.imageData.data, layer.imageData.width, layer.imageData.height), 0, 0);
      const scale = Math.min(210 / lc.width, 140 / lc.height, 2.2);
      ctx.fillStyle = '#2a2c35';
      ctx.fillRect(x + 14, y + 100, 216, 140);
      for (let by = 0; by < 140; by += 16) {
        for (let bx = 0; bx < 216; bx += 16) {
          if (((bx + by) / 16) % 2 === 0) {
            ctx.fillStyle = '#23252c';
            ctx.fillRect(x + 14 + bx, y + 100 + by, 16, 16);
          }
        }
      }
      ctx.globalAlpha = layer.hidden ? 0.45 : 1;
      ctx.drawImage(lc, x + 14 + (216 - lc.width * scale) / 2, y + 100 + (140 - lc.height * scale) / 2, lc.width * scale, lc.height * scale);
      ctx.globalAlpha = 1;
    }
  });
  return sheet;
}

function pair(expected, actual, label) {
  const maxW = 900;
  const scale = Math.min(1, maxW / expected.width);
  const w = Math.round(expected.width * scale);
  const h = Math.round(expected.height * scale);
  const gap = 20;
  const canvas = create(w * 2 + gap + 24, h + 70);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#101116';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#f5d98b';
  ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
  ctx.fillText(`${label} · 预期合成`, 12, 28);
  ctx.fillText('PSD 回读合成图', w + gap + 12, 28);
  ctx.drawImage(expected, 0, 0, expected.width, expected.height, 12, 44, w, h);
  ctx.drawImage(actual, 0, 0, actual.width, actual.height, w + gap + 12, 44, w, h);
  return canvas;
}

const report = {
  date: '2026-12-06',
  tolerance: TOLERANCE,
  samples: [],
};
let failures = 0;
const fail = (message) => {
  failures += 1;
  console.error(`FAIL ${message}`);
};

for (const item of CASES) {
  const build = item.build();
  const bytes = item.write(build, { writePsdUint8Array });
  const psdPath = path.join(OUT, `${item.id}_${item.fileName}`);
  fs.writeFileSync(psdPath, bytes);
  const psd = readPsd(Buffer.from(bytes), { useImageData: true, skipThumbnail: true });
  const psdCanvas = readPsd(Buffer.from(bytes));
  const storage = flatten(psd);
  const panel = [...storage].reverse();
  const reverse = create(psd.width, psd.height);
  const rctx = reverse.getContext('2d');
  for (const { layer } of storage) {
    if (layer.hidden) continue;
    const lc = create(layer.imageData.width, layer.imageData.height);
    lc.getContext('2d').putImageData(new CanvasImageData(layer.imageData.data, layer.imageData.width, layer.imageData.height), 0, 0);
    rctx.globalCompositeOperation = layer.blendMode === 'multiply' ? 'multiply' : 'source-over';
    rctx.drawImage(lc, layer.left, layer.top);
  }
  rctx.globalCompositeOperation = 'source-over';

  if (!(psd.width === item.page.width && psd.height === item.page.height)) fail(`${item.label}: 文档尺寸不对`);
  const res = psd.imageResources?.resolutionInfo;
  if (!res || res.horizontalResolution !== 300 || res.verticalResolution !== 300) fail(`${item.label}: 分辨率不是 300 PPI`);
  if (panel[0]?.layer.name !== item.template) fail(`${item.label}: 模板层不在面板最上`);
  if (panel[0]?.layer.blendMode !== 'multiply') fail(`${item.label}: 模板层不是正片叠底`);

  const tree = panel.map(({ group, layer }) => {
    const bounds = alphaBounds(layer.imageData);
    const ok =
      layer.imageData.width === bounds.right - bounds.left + 1 &&
      layer.imageData.height === bounds.bottom - bounds.top + 1 &&
      layer.right === layer.left + layer.imageData.width &&
      layer.bottom === layer.top + layer.imageData.height;
    if (!ok) fail(`${item.label}: 图层 ${layer.name} 边界与 alpha 不一致`);
    let outsideCircle = null;
    if (item.id === '01' && layer.name !== item.template && layer.name !== '底色') {
      outsideCircle = 0;
      const { width, height, data } = layer.imageData;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (data[(y * width + x) * 4 + 3] === 0) continue;
          const px = layer.left + x + 0.5;
          const py = layer.top + y + 0.5;
          if (Math.hypot(px - CIRCLE_TEMPLATE.center.x, py - CIRCLE_TEMPLATE.center.y) > CIRCLE_CUT_CLIP_RADIUS + 1) outsideCircle += 1;
        }
      }
      if (outsideCircle > 0) fail(`${item.label}: 图层 ${layer.name} 有 ${outsideCircle} 个像素在圆外`);
    }
    return {
      group,
      name: layer.name,
      hidden: !!layer.hidden,
      editableText: !!layer.text,
      text: layer.text ? layer.text.text.replace(/\r/g, '\n') : undefined,
      font: layer.text?.style?.font?.name,
      fontSize: layer.text?.style?.fontSize,
      justification: layer.text?.paragraphStyle?.justification,
      left: layer.left,
      top: layer.top,
      right: layer.right,
      bottom: layer.bottom,
      width: layer.imageData.width,
      height: layer.imageData.height,
      blendMode: layer.blendMode,
      outsideCircle,
    };
  });

  const textLayers = tree.filter((entry) => entry.editableText);
  const backups = tree.filter((entry) => entry.hidden && entry.name.endsWith('（栅格备份）'));
  if (item.id !== '01') {
    if (textLayers.length < 3) fail(`${item.label}: 可编辑文本层只有 ${textLayers.length} 个`);
    if (backups.length !== textLayers.length) fail(`${item.label}: 栅格备份 ${backups.length} 个，与文本层 ${textLayers.length} 个不一致`);
    for (const entry of textLayers) {
      if (!entry.text) fail(`${item.label}: 文本层 ${entry.name} 没有文字内容`);
      if (!entry.font || !entry.fontSize) fail(`${item.label}: 文本层 ${entry.name} 缺字体/字号`);
    }
    for (const entry of backups) {
      if (!entry.hidden) fail(`${item.label}: 备份层 ${entry.name} 没有隐藏`);
      if (entry.editableText) fail(`${item.label}: 备份层 ${entry.name} 仍是文本层`);
    }
  }

  const reverseDiff = compare(build.composite, reverse);
  const compositeDiff = compare(build.composite, psdCanvas.canvas);
  if (reverseDiff.meanRgbDiff > TOLERANCE.meanRgb) fail(`${item.label}: 反向合成 RGB 平均差 ${reverseDiff.meanRgbDiff}`);
  if (reverseDiff.maxAlphaDiff > TOLERANCE.maxAlpha) fail(`${item.label}: 反向合成 alpha 最大差 ${reverseDiff.maxAlphaDiff}`);
  if (compositeDiff.meanRgbDiff > TOLERANCE.meanRgb) fail(`${item.label}: PSD 合成图 RGB 平均差 ${compositeDiff.meanRgbDiff}`);
  if (compositeDiff.maxAlphaDiff > TOLERANCE.maxAlpha) fail(`${item.label}: PSD 合成图 alpha 最大差 ${compositeDiff.maxAlphaDiff}`);

  const prefix = `${item.id}_${item.label.replace(/[ ·]+/g, '_')}`;
  fs.writeFileSync(path.join(OUT, `${prefix}_PSD合成.png`), psdCanvas.canvas.toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `${prefix}_对照.png`), pair(build.composite, psdCanvas.canvas, item.label).toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `${prefix}_差异热力图.png`), diffHeatmap(build.composite, psdCanvas.canvas).toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `${prefix}_图层缩略图总览.png`), contactSheet(build, psd, item.label).toBuffer('image/png'));

  report.samples.push({
    id: item.id,
    label: item.label,
    file: psdPath.replace(/\\/g, '/'),
    bytes: bytes.length,
    document: { width: psd.width, height: psd.height, dpi: 300 },
    groups: build.groups,
    layerCount: tree.length,
    textLayerCount: textLayers.length,
    backupLayerCount: backups.length,
    panelOrder: tree.map((entry) => (entry.group ? `${entry.group}/${entry.name}` : entry.name)),
    storageOrder: storage.map(({ group, layer }) => (group ? `${group}/${layer.name}` : layer.name)),
    layers: tree,
    diffs: { reverseComposite: reverseDiff, psdComposite: compositeDiff },
  });
  console.log(`${item.label}: ${(bytes.length / 1024 / 1024).toFixed(2)} MB · ${tree.length} 图层（文本 ${textLayers.length} / 备份 ${backups.length}） · 反向合成差 ${reverseDiff.meanRgbDiff} / alpha ${reverseDiff.maxAlphaDiff}`);
}

fs.writeFileSync(path.join(OUT, '00_验收报告.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(`产物目录：${OUT}`);
if (failures > 0) {
  console.error(`共 ${failures} 项校验失败`);
  process.exitCode = 1;
} else {
  console.log('全部校验通过：文档 / 300 PPI / 模板层 / 图层树 / alpha 边界 / 圆形裁切 / 反向合成');
}
