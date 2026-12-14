/** 从既有烘焙素材提取 0–9 的真实字形覆盖率，保持原素材不变。 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { ATTACK_ICON } from '../src/types/enemy/attack-geometry';
import { getIcon, ICONS } from '../src/core/icons';
import { getIconShape } from '../src/core/geometry';
import { encodeAlphaRle } from '../src/core/alpha-rle';
import bakedJson from '../src/data/baked.json';

const SIZE = 64;
const ROOT = path.resolve('.');
const BAKED = bakedJson as Record<string, Record<string, string>>;
const result: Record<string, Record<string, { size: number; rle: string }>> = {};
const DIGIT_ICONS = new Set<string | undefined>([
  ...Object.values(ATTACK_ICON),
  ...Object.keys(ICONS).filter((iconId) => iconId.startsWith('summon.')),
]);
for (const iconId of DIGIT_ICONS) {
  if (!iconId) continue;
  const icon = getIcon(iconId);
  const shape = icon && getIconShape(iconId);
  if (!icon || !shape) continue;
  const tokenMatch = /^summon\.token\.(green|brown|blue)\.([01])$/.exec(iconId);
  // 固定召唤标记与同色六角烘焙图共用数字字形；缺失的蓝色 1 保留矩形回退。
  const sourceId = tokenMatch
    ? tokenMatch[1] === 'green' ? 'summon.hex' : `summon.hex.${tokenMatch[1]}`
    : iconId;
  const sourceIcon = getIcon(sourceId);
  if (!sourceIcon) continue;
  const base = await loadImage(path.join(ROOT, 'public/assets', sourceIcon.asset));
  const blankCanvas = createCanvas(shape.width, shape.height);
  const blankCtx = blankCanvas.getContext('2d');
  blankCtx.drawImage(base, 0, 0, shape.width, shape.height);
  const blank = blankCtx.getImageData(0, 0, shape.width, shape.height).data;
  result[iconId] = {};
  console.log(iconId, `blank=${shape.width}×${shape.height}`, `source=${sourceId}`);
  const bakedEntries = Object.entries(BAKED[sourceId] ?? {})
    .filter(([value]) => !tokenMatch || value === icon.bakedValue);
  for (const [value, asset] of bakedEntries) {
    const image = await loadImage(path.join(ROOT, 'public/assets', asset));
    const canvas = createCanvas(shape.width, shape.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0, shape.width, shape.height);
    const baked = ctx.getImageData(0, 0, shape.width, shape.height).data;
    const glyph = createCanvas(shape.width, shape.height);
    const glyphCtx = glyph.getContext('2d');
    const output = glyphCtx.createImageData(shape.width, shape.height);
    for (let i = 0; i < blank.length; i += 4) {
      const da = Math.abs(blank[i + 3] - baked[i + 3]);
      const dr = Math.abs(blank[i] - baked[i]);
      const dg = Math.abs(blank[i + 1] - baked[i + 1]);
      const db = Math.abs(blank[i + 2] - baked[i + 2]);
      if (da <= 8 && dr + dg + db <= 60) continue;
      output.data[i + 3] = 255;
    }
    glyphCtx.putImageData(output, 0, 0);
    const reduced = createCanvas(SIZE, SIZE);
    const reducedCtx = reduced.getContext('2d');
    reducedCtx.drawImage(glyph, 0, 0, SIZE, SIZE);
    const pixels = reducedCtx.getImageData(0, 0, SIZE, SIZE).data;
    const alpha = new Uint8Array(SIZE * SIZE);
    for (let i = 0; i < alpha.length; i++) alpha[i] = pixels[i * 4 + 3];
    result[iconId][value] = { size: SIZE, rle: encodeAlphaRle(alpha) };
    if (value === '1') console.log(`  baked=${image.width}×${image.height}`);
  }
}
const output = path.join(ROOT, 'src/data/attack-digits.json');
fs.writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`);
console.log(`已生成 ${path.relative(ROOT, output)}：${fs.statSync(output).size} bytes`);
