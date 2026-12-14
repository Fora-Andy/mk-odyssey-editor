/**
 * 2026-12-14 部队效果「魔力」图标（红/白/绿/蓝，以及当晚补充的金/黑）：
 * 作者指定改用「魔力招募」智能对象里的颜色组合（排除紫/全魔力），
 * 并以主 PSD 里的 `魔力招募 拷贝` 智能对象作为缩放和放置位置的标准。
 *
 * 做法：
 *  - 读取主 PSD 的 `魔力招募 拷贝` 图层：图层框 = 放置位置/尺寸，
 *    placedLayer.transform = 嵌入 112×111 → 目标框的精确缩放/平移；
 *  - 取 `public/assets/unit/psd/status/mana-recruit-{red,white,green,blue}.png` 作为源图，
 *    按同一 transform 缩放进目标框，输出 `public/assets/unit/psd/magic/{color}.png`；
 *  - 把图层框写入 `src/data/unit-magic-layout.json`（x/y/width/height）。
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/build-unit-magic-assets-2026-12-14.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { initializeCanvas, readPsd } from 'ag-psd';
import { createCanvas, loadImage, ImageData as CanvasImageData } from '@napi-rs/canvas';

initializeCanvas(createCanvas, (w, h) => new CanvasImageData(w, h));

const PSD = String.raw`F:\dsh\MK\mk民间扩展\奥德赛\卡牌\新部队\新基础部队.psd`;
const REFERENCE_LAYER = '魔力招募 拷贝';
const OUT_DIR = path.join('public', 'assets', 'unit', 'psd', 'magic');
const META = path.join('src', 'data', 'unit-magic-layout.json');
const SOURCE_DIR = path.join('public', 'assets', 'unit', 'psd', 'status');
const COLORS = ['red', 'white', 'green', 'blue', 'gold', 'black'];
const SOURCE_SIZE = { width: 112, height: 111 };
// 2026-12-14 作者提供 `魔力招募 拷贝` 时记录的参考值：图层框 (142,906) 93×92，
// 内嵌 112×111 按 placedLayer.transform 等比缩放 0.828112。作者后来保存 PSD 时删掉了这个
// 参考层；若 PSD 里找不到它，就沿用这次测绘的值，保证金/黑与之前红/白/绿/蓝图标同一缩放。
const FALLBACK_REFERENCE = {
  left: 142,
  top: 906,
  width: 93,
  height: 92,
  transform: [
    141.85596432327839, 906.0010970927043,
    234.60453736148395, 906.0010970927043,
    234.60453736148395, 997.9215578716402,
    141.8559643232784, 997.9215578716402,
  ],
};

const psd = readPsd(fs.readFileSync(PSD), { skipCompositeImageData: true, skipThumbnail: true });
const reference = psd.children?.find((node) => node.name === REFERENCE_LAYER);
const hasReference = Boolean(reference?.placedLayer?.transform);
const transform = hasReference ? reference.placedLayer.transform : FALLBACK_REFERENCE.transform;
const left = hasReference ? reference.left ?? 0 : FALLBACK_REFERENCE.left;
const top = hasReference ? reference.top ?? 0 : FALLBACK_REFERENCE.top;
const width = hasReference ? (reference.right ?? left) - left : FALLBACK_REFERENCE.width;
const height = hasReference ? (reference.bottom ?? top) - top : FALLBACK_REFERENCE.height;
if (!hasReference) {
  console.log(`PSD 中没有「${REFERENCE_LAYER}」参考层，沿用 2026-12-14 测绘的 (142,906) 93×92 / 0.828112。`);
}
const scaleX = (transform[2] - transform[0]) / SOURCE_SIZE.width;
const scaleY = (transform[7] - transform[1]) / SOURCE_SIZE.height;
if (Math.abs(scaleX - scaleY) > 1e-4) {
  console.error(`参考层不是等比缩放：${scaleX} × ${scaleY}`);
  process.exit(1);
}
console.log(
  `${hasReference ? REFERENCE_LAYER : '记录值'}: (${left},${top}) ${width}×${height}；源 112×111 缩放 ${scaleX.toFixed(6)}`,
);

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const color of COLORS) {
  const sourceFile = path.join(SOURCE_DIR, `mana-recruit-${color}.png`);
  if (!fs.existsSync(sourceFile)) {
    console.error(`缺少魔力招募素材：${sourceFile}`);
    process.exit(1);
  }
  const source = await loadImage(sourceFile);
  if (source.width !== SOURCE_SIZE.width || source.height !== SOURCE_SIZE.height) {
    console.error(`${sourceFile} 尺寸应为 ${SOURCE_SIZE.width}×${SOURCE_SIZE.height}，实际 ${source.width}×${source.height}`);
    process.exit(1);
  }
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.save();
  // 把嵌入 112×111 的变换（主 PSD 坐标）换算到目标图层局部坐标。
  ctx.translate(transform[0] - left, transform[1] - top);
  ctx.scale(scaleX, scaleY);
  ctx.drawImage(source, 0, 0);
  ctx.restore();
  fs.writeFileSync(path.join(OUT_DIR, `${color}.png`), canvas.toBuffer('image/png'));
  console.log(`magic ${color}: ${sourceFile} → ${path.join(OUT_DIR, `${color}.png`)} (${width}×${height})`);
}

fs.writeFileSync(META, `${JSON.stringify({ x: left, y: top, width, height }, null, 2)}\n`, 'utf8');
console.log(`写出 ${META}`);
