/**
 * 2026-12-14 导出「召唤攻击图标」PSD（每个图标一个图层，圆形透明底，92×94）。
 *
 * - 图层内容 = 当前编辑器实际使用的 7 张图标（enemy/icons/summon_*.png + contraption_gear.png），
 *   不是敌人背面原图；
 * - 画布与单图尺寸一致：92×94（与编辑器里声明的召唤攻击图标尺寸完全相同）；
 * - 每个图标一个独立图层，图层名用中文便于在 PS 里对位。
 *
 * 输出：F:\dsh\MK\mk民间扩展\奥德赛\物料\召唤攻击图标_2026-12-14.psd
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/export-summon-attack-icons-psd-2026-12-14.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { initializeCanvas, writePsdBuffer } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData, loadImage } from '@napi-rs/canvas';

initializeCanvas(createCanvas, (w, h) => new CanvasImageData(w, h));

const ICON_DIR = path.join('public', 'assets', 'enemy', 'icons');
const OUT = String.raw`F:\dsh\MK\mk民间扩展\奥德赛\物料\召唤攻击图标_2026-12-14.psd`;
const W = 92;
const H = 94;

/** [图层名, 素材文件]；顺序与编辑器里的召唤类型一致 */
const LAYERS = [
  ['召唤攻击 绿', 'summon_green.png'],
  ['召唤攻击 棕', 'summon_brown.png'],
  ['召唤攻击 紫', 'summon_purple.png'],
  ['召唤攻击 灰', 'summon_gray.png'],
  ['召唤攻击 红', 'summon_red.png'],
  ['召唤攻击 白', 'summon_white.png'],
  ['召唤攻击 控偶（残骸）', 'contraption_gear.png'],
];

const children = [];
for (const [name, file] of LAYERS) {
  const img = await loadImage(path.join(ICON_DIR, file));
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // 素材本身就是 92×94；这里按同尺寸绘制，保证像素一一对应
  ctx.drawImage(img, 0, 0, W, H);
  children.push({
    name,
    canvas,
    left: 0,
    top: 0,
    right: W,
    bottom: H,
    opacity: 1,
    blendMode: 'normal',
    hidden: false,
  });
  console.log(`图层「${name}」← ${file} (${img.width}x${img.height})`);
}

// 合成图：按图层顺序叠加（PSD 需要一份合并预览）
const composite = createCanvas(W, H);
const cctx = composite.getContext('2d');
for (const child of children) cctx.drawImage(child.canvas, 0, 0);

const psd = {
  width: W,
  height: H,
  imageData: cctx.getImageData(0, 0, W, H),
  children,
};

const buffer = writePsdBuffer(psd, { noBackground: true, generateThumbnail: false });
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, Buffer.from(buffer));
console.log(`\n写出 ${OUT}  ${W}x${H}  ${(buffer.length / 1024).toFixed(1)} KB  图层 ${children.length} 个`);
