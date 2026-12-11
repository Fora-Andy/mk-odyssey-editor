/**
 * 从作者 `新部队/新基础部队.psd` 导出 4 个「魔力」图层（红/白/绿/蓝）。
 *
 * 图层名：元素红 / 元素白 / 元素绿 / 元素蓝（作者 2026-12-09）
 * 固定：x=145、宽 86、高 85；纵坐标由渲染器按效果区域中心自适应。
 *
 * 输出：
 *  - public/assets/unit/psd/magic/{red|white|green|blue}.png
 *  - src/data/unit-magic-layout.json（x/y/width/height；y 仅记录作者样本位置）
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/build-unit-magic-assets-2026-12-09.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { initializeCanvas, readPsd } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';

initializeCanvas(createCanvas, (w, h) => new CanvasImageData(w, h));

const PSD = String.raw`F:\dsh\MK\mk民间扩展\奥德赛\卡牌\新部队\新基础部队.psd`;
const OUT = path.join('public', 'assets', 'unit', 'psd', 'magic');
const META = path.join('src', 'data', 'unit-magic-layout.json');
const LAYERS = {
  red: '元素红',
  white: '元素白',
  green: '元素绿',
  blue: '元素蓝',
};

if (!fs.existsSync(PSD)) {
  console.error(`找不到 PSD：${PSD}`);
  process.exitCode = 1;
} else {
  const psd = readPsd(fs.readFileSync(PSD), { skipThumbnail: true });
  fs.mkdirSync(OUT, { recursive: true });
  let first = null;
  let failures = 0;
  for (const [color, layerName] of Object.entries(LAYERS)) {
    const layer = psd.children.find((node) => node.name === layerName);
    if (!layer?.canvas) {
      console.error(`找不到图层：${layerName}`);
      failures += 1;
      continue;
    }
    fs.writeFileSync(path.join(OUT, `${color}.png`), layer.canvas.toBuffer('image/png'));
    first ??= layer;
    console.log(`${color}: ${layerName} ${layer.left},${layer.top} ${layer.canvas.width}x${layer.canvas.height}`);
  }
  if (first) {
    fs.writeFileSync(
      META,
      `${JSON.stringify(
        {
          x: first.left,
          y: first.top,
          width: first.canvas.width,
          height: first.canvas.height,
        },
        null,
        2,
      )}\n`,
      'utf8',
    );
    console.log(`写出 ${META}`);
  }
  if (failures > 0) process.exitCode = 1;
}
