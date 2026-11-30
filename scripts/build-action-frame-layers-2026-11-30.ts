/**
 * 把「文本框」素材和「底色」拆成两层，供行动卡大图夹在中间。
 *
 * 作者的分层是：底色 → 大图 → 下部 UI 文本框（含投影）→ 文字。
 * 仓库里的 `public/assets/action/frames/{color}.png` 是「底色 + 文本框」合并后的整张图，
 * 大图只能靠遮罩硬凑（会在文本框外留一圈底色）。现在改成真分层：
 *
 *   `{color}-back.png`   底色（干净、不含文本框）
 *   `{color}-panel.png`  下部 UI 文本框（作者从 PS 导出的 RGBA，自带投影）
 *
 * 文本框来源：`F:/dsh/MK/mk民间扩展/奥德赛/物料/文本框/基础X.png`（作者导出，已按视觉对齐）。
 * 落位用「把文本框按候选偏移贴到现有牌框上，取像素差最小」的方式复核（误差 ~1 灰阶）。
 *
 * 底色来源：现有牌框 − 文本框。frame = a·panel + (1−a)·back ⇒ back = (frame − a·panel)/(1−a)，
 * 只在 a<0.9 处反解；a≥0.9 被文本框盖死，用左右/上下扫描线内插补齐，避免把面板颜色漏到底色里。
 * 用作者导出的 `白背景.png` 校验过：面板外平均差 0.46/255。
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/build-action-frame-layers-2026-11-30.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const ROOT = path.resolve('.');
const SOURCE_DIR = 'F:/dsh/MK/mk民间扩展/奥德赛/物料/文本框';
const FRAMES = path.join(ROOT, 'public/assets/action/frames');
const WIDTH = 822;
const HEIGHT = 1122;

type Color = 'green' | 'blue' | 'white' | 'red' | 'blue-green' | 'blue-white' | 'red-white' | 'red-green';

/** 作者导出的文本框文件名。 */
const PANEL_FILE: Record<Color, string> = {
  green: '基础绿',
  blue: '基础蓝',
  white: '基础白',
  red: '基础红',
  'blue-green': '基础蓝绿',
  'blue-white': '基础蓝白',
  'red-white': '基础红白',
  'red-green': '基础红绿',
};

/** 视觉对齐后的落位（脚本会用像素差复核）。 */
const EXPECTED_OFFSET: Record<Color, { x: number; y: number }> = {
  green: { x: 19, y: 544 },
  blue: { x: 15, y: 546 },
  white: { x: 14, y: 535 },
  red: { x: 20, y: 546 },
  'blue-green': { x: 18, y: 545 },
  'blue-white': { x: 14, y: 538 },
  'red-white': { x: 15, y: 533 },
  'red-green': { x: 21, y: 544 },
};

/**
 * a 超过这个值就不反解底色（被文本框盖死，改用扫描线内插）。
 * 0.99 以内都反解：反解噪声会被 (1−a) 压回去，最终只泄漏 1% 以下。
 */
const SOLVE_MAX_ALPHA = 0.99;

const COLORS = Object.keys(PANEL_FILE) as Color[];

/** 把面板贴到画布上的指定偏移，返回整张画布的像素。 */
function placePanel(panel: { width: number; height: number }, offset: { x: number; y: number }) {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(panel as never, offset.x, offset.y);
  return { canvas, data: ctx.getImageData(0, 0, WIDTH, HEIGHT).data };
}

/** 用像素差找文本框在牌框里的落位（复核作者的人工对齐）。 */
function detectOffset(panel: { width: number; height: number }, frame: Uint8ClampedArray) {
  const pc = createCanvas(panel.width, panel.height);
  const pctx = pc.getContext('2d');
  pctx.drawImage(panel as never, 0, 0);
  const pd = pctx.getImageData(0, 0, panel.width, panel.height).data;
  let best = { diff: Number.POSITIVE_INFINITY, x: 0, y: 0 };
  for (let y = 520; y <= 560; y += 1) {
    for (let x = -10; x <= 30; x += 1) {
      let sum = 0;
      let n = 0;
      for (let py = 120; py < panel.height - 40; py += 5) {
        const fy = py + y;
        if (fy < 0 || fy >= HEIGHT) continue;
        for (let px = 40; px < panel.width - 40; px += 5) {
          const fx = px + x;
          if (fx < 0 || fx >= WIDTH) continue;
          const i = (py * panel.width + px) * 4;
          if (pd[i + 3] < 250) continue;
          const j = (fy * WIDTH + fx) * 4;
          sum += Math.abs(pd[i] - frame[j]) + Math.abs(pd[i + 1] - frame[j + 1]) + Math.abs(pd[i + 2] - frame[j + 2]);
          n += 1;
        }
      }
      const diff = sum / Math.max(1, n);
      if (diff < best.diff) best = { diff, x, y };
    }
  }
  return best;
}

/** 被文本框盖死的底色：左右扫描线内插 + 上下扫描线内插。 */
function inpaintBack(data: Uint8ClampedArray, known: Uint8Array) {
  const get = (x: number, y: number) => (y * WIDTH + x);
  const rowFill = () => {
    for (let y = 0; y < HEIGHT; y += 1) {
      let last = -1;
      for (let x = 0; x < WIDTH; x += 1) {
        const i = get(x, y);
        if (known[i]) { last = x; continue; }
        let next = -1;
        for (let x2 = x + 1; x2 < WIDTH; x2 += 1) if (known[get(x2, y)]) { next = x2; break; }
        if (last < 0 && next < 0) continue;
        const i0 = last < 0 ? get(next, y) : get(last, y);
        const i1 = next < 0 ? get(last, y) : get(next, y);
        const t = last < 0 || next < 0 ? 0 : (x - last) / (next - last);
        for (let k = 0; k < 3; k += 1) data[i * 4 + k] = Math.round(data[i0 * 4 + k] * (1 - t) + data[i1 * 4 + k] * t);
        data[i * 4 + 3] = 255;
        known[i] = 1;
      }
    }
  };
  const colFill = () => {
    for (let x = 0; x < WIDTH; x += 1) {
      let last = -1;
      for (let y = 0; y < HEIGHT; y += 1) {
        const i = get(x, y);
        if (known[i]) { last = y; continue; }
        let next = -1;
        for (let y2 = y + 1; y2 < HEIGHT; y2 += 1) if (known[get(x, y2)]) { next = y2; break; }
        if (last < 0 && next < 0) continue;
        const i0 = last < 0 ? get(x, next) : get(x, last);
        const i1 = next < 0 ? get(x, last) : get(x, next);
        const t = last < 0 || next < 0 ? 0 : (y - last) / (next - last);
        for (let k = 0; k < 3; k += 1) data[i * 4 + k] = Math.round(data[i0 * 4 + k] * (1 - t) + data[i1 * 4 + k] * t);
        data[i * 4 + 3] = 255;
        known[i] = 1;
      }
    }
  };
  rowFill();
  colFill();
}

const report: Record<string, unknown> = {};

for (const color of COLORS) {
  const panelPath = path.join(SOURCE_DIR, `${PANEL_FILE[color]}.png`);
  if (!fs.existsSync(panelPath)) throw new Error(`missing panel: ${panelPath}`);
  const panelImage = await loadImage(panelPath);
  const panelCopy = createCanvas(panelImage.width, panelImage.height);
  panelCopy.getContext('2d').drawImage(panelImage, 0, 0);
  fs.writeFileSync(path.join(FRAMES, `${color}-panel.png`), panelCopy.toBuffer('image/png'));

  const frameImage = await loadImage(path.join(FRAMES, `${color}.png`));
  const frameCanvas = createCanvas(WIDTH, HEIGHT);
  const fctx = frameCanvas.getContext('2d');
  fctx.drawImage(frameImage, 0, 0, WIDTH, HEIGHT);
  const frame = fctx.getImageData(0, 0, WIDTH, HEIGHT).data;

  const detected = detectOffset(panelImage, frame);
  const expected = EXPECTED_OFFSET[color];
  if (Math.abs(detected.x - expected.x) > 2 || Math.abs(detected.y - expected.y) > 2) {
    throw new Error(
      `${color}: detected offset (${detected.x},${detected.y}) differs from expected (${expected.x},${expected.y})`,
    );
  }

  const placed = placePanel(panelImage, expected);
  const backData = new Uint8ClampedArray(frame.length);
  const known = new Uint8Array(WIDTH * HEIGHT);
  let solved = 0;
  for (let p = 0; p < WIDTH * HEIGHT; p += 1) {
    const i = p * 4;
    const a = placed.data[i + 3] / 255;
    backData[i + 3] = 255;
    if (a < SOLVE_MAX_ALPHA) {
      const inv = 1 - a;
      for (let k = 0; k < 3; k += 1) {
        backData[i + k] = Math.max(0, Math.min(255, Math.round((frame[i + k] - a * placed.data[i + k]) / inv)));
      }
      known[p] = 1;
      solved += 1;
    }
  }
  inpaintBack(backData, known);
  const backCanvas = createCanvas(WIDTH, HEIGHT);
  const bctx = backCanvas.getContext('2d');
  const backImage = bctx.createImageData(WIDTH, HEIGHT);
  backImage.data.set(backData);
  bctx.putImageData(backImage, 0, 0);
  fs.writeFileSync(path.join(FRAMES, `${color}-back.png`), backCanvas.toBuffer('image/png'));

  // 回验：底色 + 文本框 重新合成 ≈ 现有牌框
  const rebuild = createCanvas(WIDTH, HEIGHT);
  const rctx = rebuild.getContext('2d');
  rctx.drawImage(backCanvas, 0, 0);
  rctx.drawImage(placed.canvas, 0, 0);
  const rebuilt = rctx.getImageData(0, 0, WIDTH, HEIGHT).data;
  let sum = 0;
  let n = 0;
  let worst = 0;
  for (let i = 0; i < frame.length; i += 4) {
    for (let k = 0; k < 3; k += 1) {
      const d = Math.abs(rebuilt[i + k] - frame[i + k]);
      sum += d;
      n += 1;
      if (d > worst) worst = d;
    }
  }

  report[color] = {
    panel: path.relative(ROOT, path.join(FRAMES, `${color}-panel.png`)),
    back: path.relative(ROOT, path.join(FRAMES, `${color}-back.png`)),
    offset: expected,
    detectedOffset: { x: detected.x, y: detected.y, meanDiff: Number(detected.diff.toFixed(2)) },
    solved,
    rebuildMeanDiff: Number((sum / n).toFixed(2)),
    rebuildMaxDiff: worst,
  };
}

// 用作者导出的白背景校验反解底色
const whiteBack = await loadImage(path.join(FRAMES, 'white-back.png'));
const wb = createCanvas(WIDTH, HEIGHT);
const wctx = wb.getContext('2d');
wctx.drawImage(whiteBack, 0, 0, WIDTH, HEIGHT);
const wbData = wctx.getImageData(0, 0, WIDTH, HEIGHT).data;
const refImage = await loadImage(path.join(SOURCE_DIR, '白背景.png'));
const refCanvas = createCanvas(WIDTH, HEIGHT);
const refCtx = refCanvas.getContext('2d');
refCtx.drawImage(refImage, -5, -5, refImage.width, refImage.height);
const refData = refCtx.getImageData(0, 0, WIDTH, HEIGHT).data;
const whitePanel = await loadImage(path.join(FRAMES, 'white-panel.png'));
const whitePlaced = placePanel(whitePanel, EXPECTED_OFFSET.white);
let refSum = 0;
let refN = 0;
for (let y = 10; y < HEIGHT - 10; y += 2) {
  for (let x = 10; x < WIDTH - 10; x += 2) {
    const i = (y * WIDTH + x) * 4;
    if (whitePlaced.data[i + 3] > 0) continue;
    for (let k = 0; k < 3; k += 1) {
      refSum += Math.abs(wbData[i + k] - refData[i + k]);
      refN += 1;
    }
  }
}
console.log(
  JSON.stringify(
    {
      out: FRAMES,
      source: SOURCE_DIR,
      whiteBackVsAuthorExport: Number((refSum / refN).toFixed(2)),
      colors: report,
    },
    null,
    2,
  ),
);
