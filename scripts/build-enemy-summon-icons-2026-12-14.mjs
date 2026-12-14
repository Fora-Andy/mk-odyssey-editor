/**
 * 2026-12-14 把敌人 token 背面裁成圆形图标，替换现有「召唤攻击」临时图标。
 *
 * 来源：`public/assets/back/enemy/<色>.png`（作者整页背面 1791×1199，
 * 圆形 token 在中心 CIRCLE_TEMPLATE.center、半径 CIRCLE_CUT_CLIP_RADIUS）；
 * 控偶用 `wreckage.png`（残骸）——**控偶攻击与「自毁」共用同一张图**（作者裁定），
 * 所以这份像素会同时写到 `contraption_gear.png` 和 `def_selfdestruct.png`。
 *
 * 输出：`public/assets/enemy/icons/` 下的 6 个 summon_<色>.png + 上面两张，
 * 尺寸沿用 icons.ts 里声明的 92×94（不改布局），只换画面。
 *
 * 压缩：先缩到目标尺寸，再做 5bit/通道 量化（肉眼无差、PNG 体积明显变小）。
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/build-enemy-summon-icons-2026-12-14.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { CIRCLE_CUT_CLIP_RADIUS, CIRCLE_TEMPLATE } from '../src/core/template-bleed';

const BACK_DIR = path.join('public', 'assets', 'back', 'enemy');
const OUT_DIR = path.join('public', 'assets', 'enemy', 'icons');
const W = 92;
const H = 94;

/** [id, 背面文件, 输出文件名（可多个，内容相同）] */
const MAP = [
  ['green', 'green.png', ['summon_green.png']],
  ['brown', 'brown.png', ['summon_brown.png']],
  ['purple', 'purple.png', ['summon_purple.png']],
  ['gray', 'gray.png', ['summon_gray.png']],
  ['red', 'red.png', ['summon_red.png']],
  ['white', 'white.png', ['summon_white.png']],
  ['contraption', 'wreckage.png', ['contraption_gear.png', 'def_selfdestruct.png']],
];

/** 5bit/通道量化：PNG 体积明显下降，肉眼基本无差 */
function quantize(canvas) {
  const ctx = canvas.getContext('2d');
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    px[i] = (px[i] >> 3) << 3;
    px[i + 1] = (px[i + 1] >> 3) << 3;
    px[i + 2] = (px[i + 2] >> 3) << 3;
  }
  ctx.putImageData(data, 0, 0);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const { x: cx, y: cy } = CIRCLE_TEMPLATE.center;
const r = CIRCLE_CUT_CLIP_RADIUS;

for (const [id, file, outNames] of MAP) {
  const img = await loadImage(path.join(BACK_DIR, file));
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // 从整页背面里裁圆形 token（内圈黑线圆），铺满目标尺寸
  ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2, 0, 0, W, H);
  // 圆形外清成透明
  ctx.globalCompositeOperation = 'destination-in';
  ctx.beginPath();
  ctx.ellipse(W / 2, H / 2, W / 2, H / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  quantize(canvas);

  const buf = canvas.toBuffer('image/png');
  for (const outName of outNames) {
    const outPath = path.join(OUT_DIR, outName);
    if (fs.existsSync(outPath) && fs.statSync(outPath).isFile()) {
      try {
        fs.chmodSync(outPath, 0o666);
      } catch {
        // Windows 只读属性不影响 fs.writeFileSync 之外的场景，失败就让它报错
      }
    }
    fs.writeFileSync(outPath, buf);
    console.log(`${file} → ${outName}  ${W}x${H}  ${(buf.length / 1024).toFixed(1)} KB`);
  }
}
