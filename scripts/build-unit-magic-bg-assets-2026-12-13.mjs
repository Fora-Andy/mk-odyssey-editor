/**
 * 从作者 `物料/基础部队效果魔力蒙版.psd` 导出「效果魔力底色」素材（2026-12-13）。
 *
 * 作者的 PSD：728×1024，里面是**缩放过的卡面**（= 卡面 × 11/12 再放置），所以导出时
 * 要把内容按 12/11 放大回 822×1122，并加上偏移；偏移/缩放由「标题牌」自动拟合得到，
 * 不写死（脚本每次都会校验并打印）。
 *
 * 关键：`魔力蒙版` 组的蒙版信息在 **RGB 通道**（灰度），alpha 恒为 255。
 * 用 alpha 去乘会得到「零改动」的假结果，必须用 R 通道当蒙版。作者特意提醒过这点。
 *
 * 输出（都是整张 822×1122 画布，渲染时一律 drawImage(img, 0, 0)）：
 *  - public/assets/unit/psd/magic-bg/{red,white,green,blue}.png  四色纹理（已按组蒙版裁切）
 *  - public/assets/unit/psd/magic-bg/ornaments.png              牌框装饰镂空（藤蔓/标题牌/横幅）
 *  - src/data/unit-magic-bg.json                                色带盒 + 四色素材路径 + 版式来源
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/build-unit-magic-bg-assets-2026-12-13.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { initializeCanvas, readPsd } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';
import { UNIT_PSD_LAYOUT } from '../src/core/cards/template';

initializeCanvas(createCanvas, (w, h) => new CanvasImageData(w, h));

const PSD = String.raw`F:\dsh\MK\mk民间扩展\奥德赛\物料\基础部队效果魔力蒙版.psd`;
const OUT_DIR = path.join('public', 'assets', 'unit', 'psd', 'magic-bg');
const META = path.join('src', 'data', 'unit-magic-bg.json');
const PAGE = { width: 822, height: 1122 };
const COLORS = { red: '红色', white: '白色', green: '绿色', blue: '蓝色' };

if (!fs.existsSync(PSD)) {
  console.error(`找不到 PSD：${PSD}`);
  process.exitCode = 1;
} else {
  const psd = readPsd(fs.readFileSync(PSD), { skipThumbnail: true });
  const group = psd.children?.find((node) => node.name === '魔力蒙版');
  const body = psd.children?.find((node) => node.name === '普通部队');
  const ornaments = psd.children?.find((node) => node.name === '普通部队 拷贝');
  if (!group?.mask?.canvas) throw new Error('魔力蒙版 组或组蒙版缺失');
  if (!body?.canvas) throw new Error('普通部队 图层缺失');
  if (!ornaments?.canvas) throw new Error('普通部队 拷贝（装饰覆盖层）缺失');

  /* ---------- 1. 用标题牌拟合「物料坐标 → 卡面坐标」 ---------- */

  /** 在给定 canvas 里找「很亮且中性」的标题牌包围盒 */
  function plateBoxIn(canvas, alphaThreshold = 200) {
    const { width: w, height: h } = canvas;
    const data = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = (y * w + x) * 4;
        if (data[i + 3] < alphaThreshold) continue;
        if (data[i] > 238 && data[i + 1] > 238 && data[i + 2] > 238) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) throw new Error('没有找到标题牌：请确认 普通部队 图层仍是完整的部队牌');
    return { x0, y0, x1, y1, width: x1 - x0 + 1, height: y1 - y0 + 1 };
  }

  const plate = plateBoxIn(body.canvas);
  // 卡面权威值：标题牌白色区域（与 UNIT_PSD_LAYOUT.title 同一位置，宽高取实测 480×50）
  const CARD_PLATE = { x: UNIT_PSD_LAYOUT.title.x, y: UNIT_PSD_LAYOUT.title.y, width: 480, height: 50 };
  const scale = CARD_PLATE.width / plate.width;
  // 图层内坐标 → 物料坐标 = + (body.left, body.top)
  const originX = CARD_PLATE.x - (body.left + plate.x0) * scale;
  const originY = CARD_PLATE.y - (body.top + plate.y0) * scale;

  console.log(`标题牌拟合：物料内 ${plate.x0},${plate.y0} ${plate.width}x${plate.height}`);
  console.log(`缩放 ${scale.toFixed(5)}（应为 12/11=${(12 / 11).toFixed(5)}）`);
  console.log(`偏移 originX=${originX.toFixed(3)} originY=${originY.toFixed(3)}`);
  if (Math.abs(scale - 12 / 11) > 0.01) {
    console.warn('⚠ 缩放与 12/11 相差较大，作者可能换了 PSD，请人工复核');
  }

  const toCardX = (psdX) => originX + psdX * scale;
  const toCardY = (psdY) => originY + psdY * scale;

  /* ---------- 2. 组蒙版（在 RGB 通道） ---------- */

  const mask = group.mask;
  const mw = mask.canvas.width;
  const mh = mask.canvas.height;
  const maskData = mask.canvas.getContext('2d').getImageData(0, 0, mw, mh).data;
  // R 通道 = 蒙版灰度；R=G=B，所以取 R 即可
  const maskAt = (x, y) => maskData[(y * mw + x) * 4];

  /* ---------- 3. 导出四色纹理 ---------- */

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const assets = {};
  const boxes = {};
  for (const [color, layerName] of Object.entries(COLORS)) {
    const layer = group.children?.find((node) => node.name === layerName);
    if (!layer?.canvas) throw new Error(`魔力蒙版 组里找不到图层：${layerName}`);

    // 先按组蒙版裁切（在组坐标系里）
    const groupCanvas = createCanvas(mw, mh);
    const gctx = groupCanvas.getContext('2d');
    gctx.drawImage(layer.canvas, layer.left - mask.left, layer.top - mask.top);
    const image = gctx.getImageData(0, 0, mw, mh);
    let kept = 0;
    for (let y = 0; y < mh; y += 1) {
      for (let x = 0; x < mw; x += 1) {
        const i = (y * mw + x) * 4;
        const value = Math.round((image.data[i + 3] * maskAt(x, y)) / 255);
        image.data[i + 3] = value;
        if (value > 0) kept += 1;
      }
    }
    gctx.putImageData(image, 0, 0);

    // 再按 12/11 放大回卡面，放到整张 822×1122 画布
    const page = createCanvas(PAGE.width, PAGE.height);
    const pctx = page.getContext('2d');
    pctx.imageSmoothingEnabled = true;
    pctx.imageSmoothingQuality = 'high';
    pctx.drawImage(
      groupCanvas,
      toCardX(mask.left),
      toCardY(mask.top),
      mw * scale,
      mh * scale,
    );
    const file = path.join(OUT_DIR, `${color}.png`);
    fs.writeFileSync(file, page.toBuffer('image/png'));

    // 记录卡面坐标下的可见范围，供核对
    let x0 = PAGE.width, y0 = PAGE.height, x1 = -1, y1 = -1;
    const pageData = pctx.getImageData(0, 0, PAGE.width, PAGE.height).data;
    for (let y = 0; y < PAGE.height; y += 1) {
      for (let x = 0; x < PAGE.width; x += 1) {
        if (pageData[(y * PAGE.width + x) * 4 + 3] > 8) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    boxes[color] = { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
    assets[color] = `unit/psd/magic-bg/${color}.png`;
    console.log(
      `${color}（${layerName}）：蒙版前 ${layer.canvas.width}x${layer.canvas.height} @ ${layer.left},${layer.top}` +
        ` → 保留 ${kept} 像素，卡面可见 ${x0},${y0} ${x1 - x0 + 1}x${y1 - y0 + 1}`,
    );
  }

  /* ---------- 4. 装饰镂空（藤蔓 / 标题牌 / 横幅） ---------- */

  const ornCanvas = createCanvas(PAGE.width, PAGE.height);
  const octx = ornCanvas.getContext('2d');
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(ornaments.canvas, toCardX(ornaments.left), toCardY(ornaments.top), ornaments.canvas.width * scale, ornaments.canvas.height * scale);
  // 只保留形状：RGB 涂白，alpha 原样
  const ornImage = octx.getImageData(0, 0, PAGE.width, PAGE.height);
  let ornPixels = 0;
  for (let i = 0; i < ornImage.data.length; i += 4) {
    if (ornImage.data[i + 3] > 0) ornPixels += 1;
    ornImage.data[i] = 255;
    ornImage.data[i + 1] = 255;
    ornImage.data[i + 2] = 255;
  }
  octx.putImageData(ornImage, 0, 0);
  const ornFile = path.join(OUT_DIR, 'ornaments.png');
  fs.writeFileSync(ornFile, ornCanvas.toBuffer('image/png'));
  console.log(`ornaments（${ornaments.canvas.width}x${ornaments.canvas.height} @ ${ornaments.left},${ornaments.top}）→ ${ornPixels} 像素`);

  /* ---------- 5. 色带盒 ---------- */

  // 色带盒 = 四张纹理可见范围的**交集**（保证任何一张都能铺满），再对齐到整数像素
  const top = Math.ceil(Math.max(...Object.values(boxes).map((b) => b.y)));
  const bottom = Math.floor(Math.min(...Object.values(boxes).map((b) => b.y + b.height)));
  console.log(`色带盒（四色交集）：y ${top}..${bottom}`);

  // 2026-12-14 晚：金/黑先以透明占位加入 assets；重跑本脚本时保留 JSON 里已有的其它颜色条目，
  // 避免把 gold/black（以及后续作者提供的纹理）从数据里抹掉。
  const existingMeta = fs.existsSync(META) ? JSON.parse(fs.readFileSync(META, 'utf8')) : null;
  const meta = {
    source: 'F:\\dsh\\MK\\mk民间扩展\\奥德赛\\物料\\基础部队效果魔力蒙版.psd',
    group: '魔力蒙版',
    groupMask: '组蒙版在 RGB 通道（R=G=B），alpha 恒为 255；导出时用 R 通道乘 alpha',
    mapping: {
      note: '物料 PSD 是卡面 ×11/12 后的放置版本；由标题牌拟合，脚本每次重建都会校验',
      scale: Number(scale.toFixed(5)),
      originX: Number(originX.toFixed(3)),
      originY: Number(originY.toFixed(3)),
      groupMaskLeft: mask.left,
      groupMaskTop: mask.top,
      groupMaskWidth: mw,
      groupMaskHeight: mh,
    },
    box: { top, bottom },
    assets: { ...(existingMeta?.assets ?? {}), ...assets },
    ornaments: 'unit/psd/magic-bg/ornaments.png',
    visibleBoxes: { ...(existingMeta?.visibleBoxes ?? {}), ...boxes },
  };
  fs.writeFileSync(META, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
  console.log(`写出 ${META}`);
}
