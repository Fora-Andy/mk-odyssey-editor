/**
 * 把 6 种颜色的「召唤攻击」图标导出成一个可编辑 PSD（2026-12-07）。
 *
 * 背景：作者反馈召唤攻击图标（控偶以外）有问题，需要自己重画。这里把
 * `public/assets/enemy/icons/summon_{green,brown,purple,gray,red,white}.png`
 * （原生 92×94）按倍数放大放进同一张画布，**每个颜色一个图层**，图层名带序号和颜色；
 * 打开时只显示绿色，其余隐藏，方便逐个修改。
 *
 * 尺寸与分辨率：
 * - 默认 `--scale 8`：画布 736×752 px，300 DPI（物理约 6.23×6.37 cm），方便放大画；
 * - `--scale 1`：画布就是原生 92×94 px，300 DPI（物理约 0.78×0.80 cm），完全不缩放；
 * - 两种画布都能被 import 脚本按「整张画布 → 92×94」处理（1 倍时就是 1:1 复制）。
 *
 * 作者改完后由 `scripts/import-summon-attack-psd-2026-12-07.mjs` 按图层名
 * 整张画布等比缩回 92×94，覆盖回 `public/assets/enemy/icons/summon_<颜色>.png`。
 *
 * 用法：node scripts/build-summon-attack-psd-2026-12-07.mjs [--scale 8|1] [输出psd路径]
 */
import fs from 'node:fs';
import path from 'node:path';
import { writePsd, initializeCanvas } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData, loadImage } from '@napi-rs/canvas';

initializeCanvas(createCanvas, undefined, (w, h) => new CanvasImageData(w, h));

const args = process.argv.slice(2);
const scaleIndex = args.indexOf('--scale');
const SCALE = scaleIndex >= 0 ? Number(args[scaleIndex + 1]) : 8;
if (!Number.isFinite(SCALE) || SCALE <= 0) throw new Error(`无效的 --scale：${args[scaleIndex + 1]}`);
const explicitPath = args.find((arg, index) => !arg.startsWith('--') && !(scaleIndex >= 0 && index === scaleIndex + 1));
const suffix = SCALE === 8 ? '' : `_${SCALE}倍`;

const ICON_WIDTH = 92;
const ICON_HEIGHT = 94;
const CANVAS_WIDTH = ICON_WIDTH * SCALE;
const CANVAS_HEIGHT = ICON_HEIGHT * SCALE;
// 保持图标真实物理尺寸（≈7.7×7.9 mm）：1 倍用 300 DPI，8 倍用 2400 DPI，物理大小不变
const DPI = 300 * SCALE;
const physicalWidth = ((CANVAS_WIDTH / DPI) * 2.54).toFixed(2);
const physicalHeight = ((CANVAS_HEIGHT / DPI) * 2.54).toFixed(2);
const COLOR_ORDER = [
  { id: 'green', zh: '绿', en: 'Green' },
  { id: 'brown', zh: '棕', en: 'Brown' },
  { id: 'purple', zh: '紫', en: 'Purple' },
  { id: 'gray', zh: '灰', en: 'Gray' },
  { id: 'red', zh: '红', en: 'Red' },
  { id: 'white', zh: '白', en: 'White' },
];

const outPsd = explicitPath ?? `F:/dsh/MK/召唤攻击图标_修改${suffix}_2026-12-07.psd`;
const previewPath = `F:/dsh/MK/召唤攻击图标_预览${suffix}_2026-12-07.png`;
const readmePath = `F:/dsh/MK/召唤攻击图标_修改说明${suffix}_2026-12-07.md`;

const layers = [];
const previews = [];
for (let index = 0; index < COLOR_ORDER.length; index += 1) {
  const color = COLOR_ORDER[index];
  const source = path.join('public/assets/enemy/icons', `summon_${color.id}.png`);
  if (!fs.existsSync(source)) throw new Error(`缺少图标：${source}`);
  const image = await loadImage(source);
  const canvas = createCanvas(CANVAS_WIDTH, CANVAS_HEIGHT);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const name = `${String(index + 1).padStart(2, '0')} ${color.zh} ${color.en}`;
  layers.push({ name, canvas, hidden: color.id !== 'green' });
  previews.push({ name, image });
}

const composite = layers.find((layer) => !layer.hidden) ?? layers[0];
const compositeData = composite.canvas.getContext('2d').getImageData(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

const psd = {
  width: CANVAS_WIDTH,
  height: CANVAS_HEIGHT,
  children: layers,
  imageData: compositeData,
  imageResources: {
    resolutionInfo: {
      horizontalResolution: DPI,
      horizontalResolutionUnit: 'PPI',
      widthUnit: 'Inches',
      verticalResolution: DPI,
      verticalResolutionUnit: 'PPI',
      heightUnit: 'Inches',
    },
  },
};
const buffer = writePsd(psd, { noBackground: true, generateThumbnail: true });
fs.mkdirSync(path.dirname(outPsd), { recursive: true });
fs.writeFileSync(outPsd, Buffer.from(buffer));
console.log(`PSD: ${outPsd} (${(Buffer.byteLength(buffer) / 1048576).toFixed(1)}MB, ${CANVAS_WIDTH}x${CANVAS_HEIGHT} @${DPI}DPI)`);

// 预览图：一行六个图标，方便对一眼
const cell = 220;
const preview = createCanvas(cell * COLOR_ORDER.length, cell);
const pctx = preview.getContext('2d');
pctx.fillStyle = '#2a2a30';
pctx.fillRect(0, 0, preview.width, preview.height);
for (let index = 0; index < previews.length; index += 1) {
  const { image, name } = previews[index];
  const scale = Math.min(180 / image.width, 150 / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  pctx.drawImage(image, index * cell + (cell - width) / 2, 20, width, height);
  pctx.fillStyle = '#f0e0b8';
  pctx.font = '16px "Microsoft YaHei", sans-serif';
  pctx.textAlign = 'center';
  pctx.fillText(name, index * cell + cell / 2, cell - 18);
}
fs.writeFileSync(previewPath, preview.toBuffer('image/png'));
console.log(`预览: ${previewPath}`);

const readme = `# 召唤攻击图标 PSD 修改说明（2026-12-07）

- 文件：\`${outPsd}\`
- 画布：**${CANVAS_WIDTH}×${CANVAS_HEIGHT} px**，分辨率 **${DPI} DPI**（物理约 ${physicalWidth}×${physicalHeight} cm；敌人 token 设计坐标 452 px = 38 mm，图标 92 px ≈ 7.7 mm，真实大小约 0.77×0.79 cm）。
  - 原生图标是 ${ICON_WIDTH}×${ICON_HEIGHT} px；这张 PSD 是它的 **${SCALE} 倍**画布（${SCALE === 1 ? '1:1，无缩放' : '放大只为方便画，回导时整张画布等比缩回'}）。
- 图层：每个颜色一层，图层名 \`01 绿 Green\` … \`06 白 White\`；打开时只显示绿色，其余隐藏，逐个点亮修改即可。
- 不包含控偶图标（保持原样）。
- 尺寸/位置请保持铺满同一画布（不要移动画布或改分辨率）；改完直接保存 PSD，放回原路径，然后告诉我。
- 我会按图层名把每层放回整张画布，再整张缩回 ${ICON_WIDTH}×${ICON_HEIGHT}，覆盖 \`public/assets/enemy/icons/summon_<颜色>.png\`，旧图备份到 \`tmp/summon-icons-backup-<时间>/\`。
`;
fs.writeFileSync(readmePath, readme, 'utf8');
console.log(`说明: ${readmePath}`);
