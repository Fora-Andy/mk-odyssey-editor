/**
 * 从作者的额外法术扩 PSD 中提取双色/神圣法术背景板。
 *
 * 每个 PSD 最下方的图层（根图层数组第一项）是背景板；样例卡组都在它上方。
 * 这里只导出这张背景板，裁到设计画布 822×1122，不包含样例文字/图标。
 *
 * 用法：npx vite-node scripts/build-spell-backgrounds-2026-11-29.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { readPsd, initializeCanvas } from 'ag-psd';
import { createCanvas } from '@napi-rs/canvas';

initializeCanvas(createCanvas, (w, h) => createCanvas(w, h).getContext('2d').createImageData(w, h));

const ROOT = path.resolve('.');
const OUT = path.join(ROOT, 'public/assets/cards/spells');
fs.mkdirSync(OUT, { recursive: true });

const SOURCES = [
  {
    key: 'red-white',
    file: 'F:/dsh/MK/mk民间扩展/奥德赛/卡牌/额外法术扩/双色法术/红白法术.psd',
    layer: '红白法术',
  },
  {
    key: 'red-green',
    file: 'F:/dsh/MK/mk民间扩展/奥德赛/卡牌/额外法术扩/双色法术/红绿法术.psd',
    layer: '红绿法术',
  },
  {
    key: 'blue-white',
    file: 'F:/dsh/MK/mk民间扩展/奥德赛/卡牌/额外法术扩/双色法术/蓝白法术.psd',
    layer: '蓝白法术',
  },
  {
    key: 'blue-green',
    file: 'F:/dsh/MK/mk民间扩展/奥德赛/卡牌/额外法术扩/双色法术/蓝绿法术.psd',
    layer: '蓝绿法术',
  },
  {
    key: 'holy',
    file: 'F:/dsh/MK/mk民间扩展/奥德赛/卡牌/额外法术扩/阳光法术/阳光法术.psd',
    layer: '阳光法术',
  },
];

const manifest: Record<string, { width: number; height: number }> = {};

for (const source of SOURCES) {
  if (!fs.existsSync(source.file)) {
    throw new Error(`missing PSD: ${source.file}`);
  }
  const psd = readPsd(fs.readFileSync(source.file), { skipThumbnail: true });
  const background = psd.children?.find((layer) => layer.name === source.layer);
  if (!background) {
    throw new Error(`${source.key}: bottom background layer "${source.layer}" not found`);
  }
  if (!background.canvas) {
    throw new Error(`${source.key}: background layer has no canvas (possibly linked smart object)`);
  }
  const canvas = createCanvas(psd.width, psd.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(background.canvas, background.left ?? 0, background.top ?? 0);
  const output = path.join(OUT, `${source.key}.png`);
  fs.writeFileSync(output, canvas.toBuffer('image/png'));
  manifest[source.key] = { width: psd.width, height: psd.height };
  console.log(`${source.key}: ${psd.width}x${psd.height} -> ${output}`);
}

fs.writeFileSync(path.join(ROOT, 'src/data/spell-backgrounds.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log('wrote src/data/spell-backgrounds.json');
