/**
 * 2026-12-05 召唤板块「分层 PSD（模板整页版）」验收产物生成。
 *
 * 作者追加要求：3665×2527 模板页、板块转 +30°、页面透明、模板原图置顶正片叠底。
 *
 * 产出（docs/00_冲压预览/2026-12-05_召唤板块分层PSD/）：
 *  - 08_全元素_分层_3665x2527.psd、09_旧版整图_分层_3665x2527.psd（可直接用 Photoshop 打开）
 *  - 00_验收报告.json：文档信息、模板层、图层树与坐标回读、反向合成差异、旋转后六边形外 alpha 检查
 *  - *对照.png / *差异热力图.png / *图层缩略图总览.png
 *
 * 任何一项校验失败都会让脚本非 0 退出，避免产出「看起来成功」的证据。
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/render-summon-psd-2026-12-05.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { initializeCanvas, readPsd, writePsdUint8Array } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData, loadImage } from '@napi-rs/canvas';
import {
  SUMMON_TEMPLATE_LAYER_NAME,
  buildSummonPsd,
  writeSummonPsd,
} from '../src/core/summon/export-psd';
import {
  PAGE,
  SUMMON_TEMPLATE_PAGE_ASSET,
  pagePointToDesign,
  renderSummonPage,
  renderSummonPsdComposite,
} from '../src/core/summon/page';
import { CX, CY, EDGE_ANGLES, HEX_SIZE } from '../src/core/summon/geometry';
import {
  CITY_WALL_ASSETS,
  ELEMENT_WALL_ASSETS,
  LOCATION_IDS,
  MARKER_ASSET,
  TERRAIN_ASSET,
  TRAIT_ASSET,
  locationAsset,
} from '../src/core/summon/elements';
import { locationPlacementAsset } from '../src/core/summon/location-layout';

initializeCanvas(createCanvas, (w, h) => new CanvasImageData(w, h));

const OUT = 'docs/00_冲压预览/2026-12-05_召唤板块分层PSD';
const create = (w, h) => createCanvas(w, h);
const COMPOSITE_MEAN_RGB_TOLERANCE = 1.5;
const COMPOSITE_MAX_ALPHA_TOLERANCE = 2;
const ARTWORK_MAX_ALPHA_TOLERANCE = 40;
fs.mkdirSync(OUT, { recursive: true });

const RECORDS = [
  {
    fileBase: '08_全元素_分层',
    label: '全元素组合',
    record: {
      schemaVersion: 1, id: 'summon-psd-full', number: '8', title: '全元素', color: 'blue',
      terrain: 'forest', location: '法术要塞',
      edges: [{ wall: 'wall' }, { wall: 'ice' }, { wall: 'fire' }, { wall: 'wind' }, { marker: 'blue1' }, { marker: 'brown1' }],
      traits: { pursuit: true },
    },
  },
  {
    fileBase: '09_旧版整图_分层',
    label: '旧版整图',
    record: {
      schemaVersion: 1, id: 'summon-psd-legacy', number: '9', title: '旧整图', color: 'green',
      art: { assetId: 'summon/tiles/1.png' },
    },
  },
];

const storePaths = new Set([
  ...Object.values(TERRAIN_ASSET),
  ...CITY_WALL_ASSETS,
  ...ELEMENT_WALL_ASSETS,
  ...Object.values(MARKER_ASSET),
  ...Object.values(TRAIT_ASSET),
  ...LOCATION_IDS.map((id) => locationPlacementAsset(id, locationAsset(id))),
  'summon/tiles/1.png',
  SUMMON_TEMPLATE_PAGE_ASSET,
]);
const map = new Map();
for (const asset of storePaths) map.set(asset, await loadImage(path.join('public/assets', asset)));
const store = { get: (asset) => map.get(asset) };

const rgba = (canvas) => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;

/** PSD 图层记录顺序（从底到顶） */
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

/** 设计画布上的点到出血六边形边界的距离（负数 = 在线外） */
function bleedClearance(x, y) {
  let projection = -Infinity;
  for (const angle of EDGE_ANGLES) {
    const rad = (angle * Math.PI) / 180;
    projection = Math.max(projection, (x - CX) * Math.cos(rad) + (y - CY) * Math.sin(rad));
  }
  return HEX_SIZE.width / 2 - projection;
}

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

/** 差异热力图：逐像素放大 RGB/alpha 差（×16） */
function diffHeatmap(a, b) {
  const canvas = create(PAGE.width, PAGE.height);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(PAGE.width, PAGE.height);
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

/** PSD 图层缩略图总览：Photoshop 面板顺序（模板最上），3 列 */
function contactSheet(build, psd) {
  const flat = [...flatten(psd)].reverse();
  const cols = 3;
  const cellW = 260;
  const cellH = 300;
  const headerH = 96;
  const rows = Math.ceil(flat.length / cols);
  const sheet = create(cols * cellW + 24, headerH + rows * cellH + 16);
  const ctx = sheet.getContext('2d');
  ctx.fillStyle = '#14151a';
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.fillStyle = '#f5d98b';
  ctx.font = 'bold 26px "Microsoft YaHei", sans-serif';
  ctx.fillText('PSD 图层树回读（Photoshop 面板从上到下）', 20, 42);
  ctx.fillStyle = '#9aa0ae';
  ctx.font = '16px "Microsoft YaHei", sans-serif';
  ctx.fillText(`${build.groups.length} 个根组 · ${flat.length} 个图层 · 3665×2527 · 300 PPI · 模板原图正片叠底`, 20, 70);

  flat.forEach(({ group, layer }, index) => {
    const x = 12 + (index % cols) * cellW;
    const y = headerH + Math.floor(index / cols) * cellH;
    ctx.fillStyle = '#1e2027';
    ctx.fillRect(x + 4, y + 4, cellW - 8, cellH - 8);
    ctx.fillStyle = '#f5d98b';
    ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
    ctx.fillText(group ? `组 ${group}` : layer.blendMode === 'multiply' ? '根 · 正片叠底' : '（根）', x + 16, y + 32);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
    ctx.fillText(layer.name, x + 16, y + 58);
    ctx.fillStyle = '#9aa0ae';
    ctx.font = '13px Consolas, monospace';
    ctx.fillText(`[${layer.left},${layer.top},${layer.right},${layer.bottom}]`, x + 16, y + 82);
    ctx.fillText(`${layer.imageData.width}×${layer.imageData.height} · ${layer.blendMode}`, x + 16, y + 102);

    if (layer.imageData) {
      const layerCanvas = create(layer.imageData.width, layer.imageData.height);
      layerCanvas.getContext('2d').putImageData(
        new CanvasImageData(layer.imageData.data, layer.imageData.width, layer.imageData.height),
        0,
        0,
      );
      const scale = Math.min(216 / layerCanvas.width, 160 / layerCanvas.height, 2.4);
      const dw = layerCanvas.width * scale;
      const dh = layerCanvas.height * scale;
      ctx.fillStyle = '#2a2c35';
      ctx.fillRect(x + 16, y + 112, 216, 164);
      for (let by = 0; by < 164; by += 16) {
        for (let bx = 0; bx < 216; bx += 16) {
          if (((bx + by) / 16) % 2 === 0) {
            ctx.fillStyle = '#23252c';
            ctx.fillRect(x + 16 + bx, y + 112 + by, 16, 16);
          }
        }
      }
      ctx.drawImage(layerCanvas, x + 16 + (216 - dw) / 2, y + 112 + (164 - dh) / 2, dw, dh);
    }
  });
  return sheet;
}

/** 整页对照图（缩到 0.3 倍，避免证据图过大） */
function labeledPair(left, right, labelLeft, labelRight, footer) {
  const scale = 0.3;
  const w = Math.round(PAGE.width * scale);
  const h = Math.round(PAGE.height * scale);
  const gap = 24;
  const header = 54;
  const footerH = footer ? 34 : 0;
  const canvas = create(w * 2 + gap + 24, h + header + footerH + 16);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#101116';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#f5d98b';
  ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
  ctx.fillText(labelLeft, 12, 34);
  ctx.fillText(labelRight, w + gap + 12, 34);
  const drawChecker = (ox) => {
    for (let y = 0; y < h; y += 20) {
      for (let x = 0; x < w; x += 20) {
        ctx.fillStyle = (x / 20 + y / 20) % 2 === 0 ? '#2a2c35' : '#23252c';
        ctx.fillRect(ox + x, header + y, 20, 20);
      }
    }
  };
  drawChecker(12);
  drawChecker(w + gap + 12);
  ctx.drawImage(left, 0, 0, PAGE.width, PAGE.height, 12, header, w, h);
  ctx.drawImage(right, 0, 0, PAGE.width, PAGE.height, w + gap + 12, header, w, h);
  if (footer) {
    ctx.fillStyle = '#c8cbd3';
    ctx.font = '16px "Microsoft YaHei", sans-serif';
    ctx.fillText(footer, 12, h + header + 24);
  }
  return canvas;
}

const report = {
  date: '2026-12-05',
  document: { width: PAGE.width, height: PAGE.height, dpi: 300, colorMode: 'RGB', bitsPerChannel: 8 },
  page: {
    rotationDeg: 30,
    background: 'transparent base layers; visible template page is opaque white because the template layer is visible',
    templateLayer: SUMMON_TEMPLATE_LAYER_NAME,
    templateAsset: SUMMON_TEMPLATE_PAGE_ASSET,
    templateBlendMode: 'multiply',
  },
  tolerance: {
    compositeMeanRgbDiff: COMPOSITE_MEAN_RGB_TOLERANCE,
    compositeMaxAlphaDiff: COMPOSITE_MAX_ALPHA_TOLERANCE,
    artworkMaxAlphaDiff: ARTWORK_MAX_ALPHA_TOLERANCE,
  },
  groups: ['05 地点特性', '04 下侧墙', '03 地点与左右墙', '02 召唤标记', '01 地形'],
  samples: [],
};
let failures = 0;
const fail = (message) => {
  failures += 1;
  console.error(`FAIL ${message}`);
};

for (const item of RECORDS) {
  const build = buildSummonPsd(item.record, store, create);
  const bytes = writeSummonPsd(build, { writePsdUint8Array });
  const psdPath = path.join(OUT, `${item.fileBase}_3665x2527.psd`);
  fs.writeFileSync(psdPath, bytes);

  const psd = readPsd(Buffer.from(bytes), { useImageData: true, skipThumbnail: true });
  const psdCanvas = readPsd(Buffer.from(bytes));
  // children 原顺序 = PSD 图层记录 = 从底到顶；面板从上到下要整体反向
  const storage = flatten(psd);
  const panel = [...storage].reverse();
  const expectedComposite = renderSummonPsdComposite(item.record, store, create).canvas;
  const expectedArtwork = renderSummonPage(item.record, store, create).canvas;

  const reverse = create(PAGE.width, PAGE.height);
  const rctx = reverse.getContext('2d');
  const reverseArt = create(PAGE.width, PAGE.height);
  const ractx = reverseArt.getContext('2d');
  const canvasFromImageData = (image) => {
    const lc = create(image.width, image.height);
    lc.getContext('2d').putImageData(new CanvasImageData(image.data, image.width, image.height), 0, 0);
    return lc;
  };
  for (const { layer } of storage) {
    const layerCanvas = layer.imageData ? canvasFromImageData(layer.imageData) : layer.canvas;
    rctx.globalCompositeOperation = layer.blendMode === 'multiply' ? 'multiply' : 'source-over';
    rctx.drawImage(layerCanvas, layer.left, layer.top);
    if (layer.name !== SUMMON_TEMPLATE_LAYER_NAME) {
      ractx.globalCompositeOperation = 'source-over';
      ractx.drawImage(layerCanvas, layer.left, layer.top);
    }
  }
  rctx.globalCompositeOperation = 'source-over';
  ractx.globalCompositeOperation = 'source-over';

  // 1. 文档头
  if (!(psd.width === 3665 && psd.height === 2527 && psd.colorMode === 3 && psd.bitsPerChannel === 8)) {
    fail(`${item.label}: 文档头不是 3665×2527 RGB 8bit`);
  }
  const res = psd.imageResources?.resolutionInfo;
  if (!res || res.horizontalResolution !== 300 || res.verticalResolution !== 300) fail(`${item.label}: 分辨率不是 300 PPI`);

  // 2. 图层树 / 坐标 / 混合模式 / 旋转后六边形外 alpha
  const tree = panel.map(({ group, layer }) => {
    const isTemplate = layer.name === SUMMON_TEMPLATE_LAYER_NAME;
    const bounds = alphaBounds(layer.imageData);
    const ok =
      layer.imageData.width === bounds.right - bounds.left + 1 &&
      layer.imageData.height === bounds.bottom - bounds.top + 1 &&
      layer.right === layer.left + layer.imageData.width &&
      layer.bottom === layer.top + layer.imageData.height;
    if (!ok) fail(`${item.label}: 图层 ${layer.name} 边界与 alpha 不一致`);
    if (isTemplate) {
      if (layer.left !== 0 || layer.top !== 0 || layer.right !== PAGE.width || layer.bottom !== PAGE.height) {
        fail(`${item.label}: 模板原图不是整页`);
      }
      if (layer.blendMode !== 'multiply') fail(`${item.label}: 模板原图混合模式不是 multiply`);
    }
    let outside = 0;
    if (!isTemplate) {
      const { width, height, data } = layer.imageData;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (data[(y * width + x) * 4 + 3] === 0) continue;
          const design = pagePointToDesign(layer.left + x + 0.5, layer.top + y + 0.5);
          if (bleedClearance(design.x, design.y) < -1) outside += 1;
        }
      }
      if (outside > 0) fail(`${item.label}: 图层 ${layer.name} 有 ${outside} 个像素在旋转后的六边形外`);
    }
    return {
      group,
      name: layer.name,
      left: layer.left,
      top: layer.top,
      right: layer.right,
      bottom: layer.bottom,
      width: layer.imageData.width,
      height: layer.imageData.height,
      blendMode: layer.blendMode,
      opacity: layer.opacity,
      hidden: !!layer.hidden,
      alphaOutsideHex: isTemplate ? null : outside,
    };
  });

  const storageOrder = storage.map(({ group, layer }) => (group ? `${group}/${layer.name}` : layer.name));
  const panelOrder = tree.map((entry) => (entry.group ? `${entry.group}/${entry.name}` : entry.name));
  const expectedPanelTop = SUMMON_TEMPLATE_LAYER_NAME;
  if (panelOrder[0] !== expectedPanelTop) fail(`${item.label}: 面板最上层不是模板原图`);
  if (item.record.art) {
    if (panelOrder.length !== 2 || panelOrder[1] !== '旧版整图') fail(`${item.label}: 旧版整图图层树不正确`);
  } else if (panelOrder.length !== 10) {
    fail(`${item.label}: 图层数不是 10（实际 ${panelOrder.length}）`);
  }

  const reverseDiff = compare(expectedComposite, reverse);
  const compositeDiff = compare(expectedComposite, psdCanvas.canvas);
  const artworkDiff = compare(expectedArtwork, reverseArt);
  if (reverseDiff.meanRgbDiff > COMPOSITE_MEAN_RGB_TOLERANCE) fail(`${item.label}: 反向合成 RGB 平均差 ${reverseDiff.meanRgbDiff}`);
  if (reverseDiff.maxAlphaDiff > COMPOSITE_MAX_ALPHA_TOLERANCE) fail(`${item.label}: 反向合成 alpha 最大差 ${reverseDiff.maxAlphaDiff}`);
  if (compositeDiff.meanRgbDiff > COMPOSITE_MEAN_RGB_TOLERANCE) fail(`${item.label}: PSD 合成图 RGB 平均差 ${compositeDiff.meanRgbDiff}`);
  if (compositeDiff.maxAlphaDiff > COMPOSITE_MAX_ALPHA_TOLERANCE) fail(`${item.label}: PSD 合成图 alpha 最大差 ${compositeDiff.maxAlphaDiff}`);
  if (artworkDiff.meanRgbDiff > COMPOSITE_MEAN_RGB_TOLERANCE) fail(`${item.label}: 板块页 RGB 平均差 ${artworkDiff.meanRgbDiff}`);
  if (artworkDiff.maxAlphaDiff > ARTWORK_MAX_ALPHA_TOLERANCE) fail(`${item.label}: 板块页 alpha 最大差 ${artworkDiff.maxAlphaDiff}`);
  if (!psdCanvas.canvas) fail(`${item.label}: PSD 没有合成图`);

  // 3. 内嵌缩略图（JPEG 无 alpha，衬白底）
  const thumbnail = psdCanvas.imageResources?.thumbnail;
  let thumbInfo = null;
  if (!thumbnail) {
    fail(`${item.label}: 缺少内嵌缩略图`);
  } else {
    const tc = thumbnail.getContext('2d').getImageData(0, 0, thumbnail.width, thumbnail.height).data;
    const corner = [tc[0], tc[1], tc[2]];
    if (!corner.every((v) => v >= 250)) fail(`${item.label}: 缩略图四角不是白底（${corner.join(',')}）`);
    if (thumbnail.width !== 160 || thumbnail.height !== 110) fail(`${item.label}: 缩略图尺寸不是 160×110`);
    thumbInfo = { width: thumbnail.width, height: thumbnail.height, corner };
  }

  // 4. 图片产物
  const prefix = item.fileBase.slice(0, 2);
  fs.writeFileSync(path.join(OUT, `${prefix}_${item.label}_PSD合成.png`), psdCanvas.canvas.toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `${prefix}_${item.label}_板块页.png`), expectedArtwork.toBuffer('image/png'));
  fs.writeFileSync(
    path.join(OUT, `${prefix}_${item.label}_对照.png`),
    labeledPair(
      expectedComposite,
      psdCanvas.canvas,
      '预期整页合成（板块 + 模板正片叠底）',
      'PSD 回读合成图',
      `对照：PSD 合成图 vs 预期 平均RGB差 ${compositeDiff.meanRgbDiff}，alpha最大差 ${compositeDiff.maxAlphaDiff}；反向合成 平均RGB差 ${reverseDiff.meanRgbDiff}`,
    ).toBuffer('image/png'),
  );
  fs.writeFileSync(path.join(OUT, `${prefix}_${item.label}_差异热力图.png`), diffHeatmap(expectedComposite, psdCanvas.canvas).toBuffer('image/png'));
  fs.writeFileSync(path.join(OUT, `${prefix}_${item.label}_图层缩略图总览.png`), contactSheet(build, psd).toBuffer('image/png'));

  report.samples.push({
    label: item.label,
    file: psdPath.replace(/\\/g, '/'),
    bytes: bytes.length,
    psd: {
      width: psd.width,
      height: psd.height,
      colorMode: psd.colorMode === 3 ? 'RGB' : String(psd.colorMode),
      bitsPerChannel: psd.bitsPerChannel,
      resolution: res ?? null,
      hasComposite: !!psdCanvas.canvas,
      hasThumbnail: !!psdCanvas.imageResources?.thumbnail,
      thumbnail: thumbInfo,
    },
    record: item.record,
    groups: (psd.children ?? []).filter((node) => node.children).map((node) => node.name).reverse(),
    layerCount: panel.length,
    storageOrder,
    panelOrder,
    layers: tree,
    diffs: { reverseComposite: reverseDiff, psdComposite: compositeDiff, artworkPage: artworkDiff },
  });

  console.log(
    `${item.label}: ${(bytes.length / 1024 / 1024).toFixed(2)} MB · ${panel.length} 图层 · 上层=${panelOrder[0]} · PSD合成差 ${compositeDiff.meanRgbDiff} / alpha ${compositeDiff.maxAlphaDiff}`,
  );
}

fs.writeFileSync(path.join(OUT, '00_验收报告.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(`产物目录：${OUT}`);
if (failures > 0) {
  console.error(`共 ${failures} 项校验失败`);
  process.exitCode = 1;
} else {
  console.log('全部校验通过：文档头 / 300 PPI / 模板层 / 图层树 / alpha 边界 / 旋转后六边形外透明 / 反向合成 / PSD 合成图');
}
