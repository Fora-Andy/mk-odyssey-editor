/**
 * 从作者 `新部队/新基础部队.psd` 导出「效果分割线」图层。
 *
 * 横坐标 x=264、宽 389、高 19 是作者固定位置/比例；纵坐标由渲染器按效果文本自适应。
 *
 * 输出：
 *  - public/assets/unit/psd/effect-divider.png（389×19）
 *  - src/data/unit-effect-divider.json（x/y/width/height；y 仅记录作者样本位置）
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/build-unit-effect-divider-2026-12-08.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { initializeCanvas, readPsd } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';

initializeCanvas(createCanvas, (w, h) => new CanvasImageData(w, h));

const PSD = String.raw`F:\dsh\MK\mk民间扩展\奥德赛\卡牌\新部队\新基础部队.psd`;
const OUT = path.join('public', 'assets', 'unit', 'psd', 'effect-divider.png');
const META = path.join('src', 'data', 'unit-effect-divider.json');

function findNode(nodes, name) {
  for (const node of nodes ?? []) {
    if (node.name === name) return node;
    if (node.children) {
      const found = findNode(node.children, name);
      if (found) return found;
    }
  }
  return undefined;
}

if (!fs.existsSync(PSD)) {
  console.error(`找不到 PSD：${PSD}`);
  process.exitCode = 1;
} else {
  const psd = readPsd(fs.readFileSync(PSD), { skipThumbnail: true });
  const layer = findNode(psd.children, '效果分割线');
  if (!layer?.canvas) {
    console.error('PSD 里找不到带像素的「效果分割线」图层');
    process.exitCode = 1;
  } else {
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, layer.canvas.toBuffer('image/png'));
    fs.writeFileSync(
      META,
      `${JSON.stringify(
        {
          asset: 'unit/psd/effect-divider.png',
          x: layer.left,
          y: layer.top,
          width: layer.canvas.width,
          height: layer.canvas.height,
        },
        null,
        2,
      )}\n`,
      'utf8',
    );
    console.log(`已写出 ${OUT}（${layer.canvas.width}×${layer.canvas.height}，x=${layer.left}，样本 y=${layer.top}）`);
    console.log(`已写出 ${META}`);
  }
}
