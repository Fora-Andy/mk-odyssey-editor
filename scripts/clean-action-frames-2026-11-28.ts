/**
 * 清除行动牌框里烘焙的默认白鹰（2026-11-28）。
 *
 * 8 张 `public/assets/action/frames/*.png` 在右上角 (674,58,96,96) 附近
 * 烘焙了旧版默认角色徽章（白鹰），新的角色/等级角标盖不全，会露出白色圆环。
 * 本脚本用同一张牌框左侧的干净绿色纹理做羽化补丁，把旧鹰区域清掉；
 * 角标仍由 renderer 按 PNG 绘制。
 *
 * 原图备份：F:\dsh\MK\_analysis\card_generator\action-frames-before-eagle-removal-2026-11-28
 * 用法：npx vite-node scripts/clean-action-frames-2026-11-28.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';

const ROOT = path.resolve('.');
const FRAME_DIR = path.join(ROOT, 'public/assets/action/frames');
const BACKUP = 'F:/dsh/MK/_analysis/card_generator/action-frames-before-eagle-removal-2026-11-28';
const PATCH = { x: 646, y: 40, width: 144, height: 144 };
/** 干净纹理来源：同一张牌框正下方、与补丁同 x 的 144×144 区域（横向光照最接近）。 */
const SOURCE = { x: 646, y: 208, width: 144, height: 144 };

GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', 'Microsoft YaHei');

const files = [
  'green.png',
  'blue.png',
  'white.png',
  'red.png',
  'blue-green.png',
  'blue-white.png',
  'red-white.png',
  'red-green.png',
];

fs.mkdirSync(BACKUP, { recursive: true });

for (const file of files) {
  const input = path.join(FRAME_DIR, file);
  if (!fs.existsSync(input)) throw new Error(`缺少牌框：${input}`);
  const backup = path.join(BACKUP, file);
  if (!fs.existsSync(backup)) fs.copyFileSync(input, backup);

  const img = await loadImage(input);
  const canvas = createCanvas(img.width, img.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);

  const patch = createCanvas(PATCH.width, PATCH.height);
  const pctx = patch.getContext('2d');
  pctx.drawImage(
    img,
    SOURCE.x,
    SOURCE.y,
    SOURCE.width,
    SOURCE.height,
    0,
    0,
    PATCH.width,
    PATCH.height,
  );

  // 径向羽化：中心全保留，四周 12px 淡出，避免补丁边界出现硬缝。
  const mask = createCanvas(PATCH.width, PATCH.height);
  const mctx = mask.getContext('2d');
  const cx = PATCH.width / 2;
  const cy = PATCH.height / 2;
  const gradient = mctx.createRadialGradient(cx, cy, 58, cx, cy, 72);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  mctx.fillStyle = gradient;
  mctx.fillRect(0, 0, PATCH.width, PATCH.height);
  pctx.globalCompositeOperation = 'destination-in';
  pctx.drawImage(mask, 0, 0);

  ctx.drawImage(patch, PATCH.x, PATCH.y);
  fs.writeFileSync(input, canvas.toBuffer('image/png'));
  console.log('cleaned', file);
}

console.log(JSON.stringify({ frameDir: FRAME_DIR, backup: BACKUP, patch: PATCH, source: SOURCE }, null, 2));
