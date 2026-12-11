/**
 * 从作者 `新部队/新基础部队.psd` 的「影响力价格」组导出 1~99 影响力价格数字素材。
 *
 * 组结构（作者 2026-12-08）：
 *  - `10以内（居中）`：1–9 单个数位，居中大号；
 *  - `十位`：1–9，十位固定位置；
 *  - `个位`：0–9，个位固定位置。
 * 位置是作者在 PSD 里固定好的，脚本按图层 left/top 原样记录，不做任何对齐/猜测。
 *
 * 输出：
 *  - public/assets/unit/psd/price/{single|tens|units}-<digit>.png（按图层 alpha 裁剪）
 *  - src/data/unit-price-layout.json（每个数字的 left/top/width/height）
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/build-unit-price-assets-2026-12-08.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { initializeCanvas, readPsd } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';

initializeCanvas(createCanvas, (w, h) => new CanvasImageData(w, h));

const PSD = String.raw`F:\dsh\MK\mk民间扩展\奥德赛\卡牌\新部队\新基础部队.psd`;
const OUT = path.join('public', 'assets', 'unit', 'psd', 'price');
const LAYOUT = path.join('src', 'data', 'unit-price-layout.json');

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
  const group = findNode(psd.children, '影响力价格');
  if (!group?.children) {
    console.error('PSD 里找不到「影响力价格」组');
    process.exitCode = 1;
  } else {
    fs.mkdirSync(OUT, { recursive: true });
    const layout = { single: {}, tens: {}, units: {} };
    const expected = { single: 9, tens: 9, units: 10 };
    const sourceNames = {
      single: (digit) => String(digit),
      tens: (digit) => `${digit} 拷贝`,
      units: (digit) => (digit === 0 ? '0' : `${digit} 拷贝`),
    };
    let failures = 0;
    for (const [part, count] of Object.entries(expected)) {
      const child = group.children.find((node) => node.name.startsWith(part === 'single' ? '10以内' : part === 'tens' ? '十位' : '个位'));
      if (!child?.children) {
        console.error(`缺少小组：${part}`);
        failures += 1;
        continue;
      }
      const digits = part === 'single' || part === 'tens'
        ? Array.from({ length: count }, (_, i) => i + 1)
        : Array.from({ length: count }, (_, i) => i);
      for (const digit of digits) {
        const layer = child.children.find((node) => node.name === sourceNames[part](digit));
        if (!layer?.canvas) {
          console.error(`缺少图层：${part} ${digit}（${sourceNames[part](digit)}）`);
          failures += 1;
          continue;
        }
        const file = path.join(OUT, `${part}-${digit}.png`);
        fs.writeFileSync(file, layer.canvas.toBuffer('image/png'));
        layout[part][String(digit)] = {
          x: layer.left,
          y: layer.top,
          width: layer.canvas.width,
          height: layer.canvas.height,
        };
      }
    }
    fs.writeFileSync(LAYOUT, `${JSON.stringify(layout, null, 2)}\n`, 'utf8');
    console.log(`已写出 ${OUT} 与 ${LAYOUT}`);
    for (const part of Object.keys(layout)) {
      console.log(part, Object.keys(layout[part]).length, '个数字');
    }
    if (failures > 0) {
      console.error(`共 ${failures} 项缺失`);
      process.exitCode = 1;
    }
  }
}
