/**
 * 将作者 PnP 英雄盾徽复制为行动卡右上角标素材（统一转成真正的 PNG）。
 *
 * 用法：npx vite-node scripts/import-hero-badges-2026-11-29.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const ROOT = path.resolve('.');
const OUT = path.join(ROOT, 'public/assets/action/badges/hero');
const SRC = 'F:/dsh/MK/mk民间扩展/PnP/英雄盾徽';
fs.mkdirSync(OUT, { recursive: true });

const MAP: Record<string, string> = {
  arythea: '爱莉希雅.png',
  goldyx: '歌迪克斯.png',
  norowas: '诺罗瓦斯.png',
  tovak: '托维克.png',
  wolfhawk: '狼鹰.png',
  krang: '朗格.png',
  braevalar: '布雷维勒.png',
  coral: '珊瑚.png',
};

for (const [id, file] of Object.entries(MAP)) {
  const source = path.join(SRC, file);
  if (!fs.existsSync(source)) throw new Error(`missing hero shield: ${source}`);
  const image = await loadImage(source);
  const canvas = createCanvas(512, 512);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  ctx.drawImage(image, 0, 0, 512, 512);
  const output = path.join(OUT, `${id}.png`);
  fs.writeFileSync(output, canvas.toBuffer('image/png'));
  console.log(`${file} -> ${output}`);
}
