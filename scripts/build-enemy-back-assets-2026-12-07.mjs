/**
 * 从作者的「背面总.psd」提取敌人 token 背面背景，并生成召唤攻击圆形图标 + 修改用 PSD（2026-12-07）。
 *
 * 作者要求：
 * 1. 背面图层按**正常背景**导出，不裁剪、不移动、不改模板尺寸（标准导出模板 1791×1199 @300 DPI）；
 * 2. 然后按模板内圈黑色裁切线（圆心 895,551，半径 186.5）裁成**圆形图片**，固定尺寸 **92×94**
 *    （和敌人 token 左侧的召唤攻击图标一致：圆 Ø92，上下各 1px 透明）；
 * 3. 所有图层导成一个 PSD（92×94，每个背面一层），供作者继续加效果。
 *
 * 输出目录：F:\dsh\MK\背面修改_2026-12-07\
 *   - 背景\<name>.png      1791×1199，整页背景（不裁剪）
 *   - 图标\<name>.png      92×94，圆形图标
 *   - 召唤攻击图标_背面版_2026-12-07.psd
 *   - 说明.md
 *
 * 用法：node scripts/build-enemy-back-assets-2026-12-07.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { readPsd, writePsd, initializeCanvas } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';

initializeCanvas(createCanvas, undefined, (w, h) => new CanvasImageData(w, h));

const SOURCE = 'F:/dsh/MK/mk民间扩展/奥德赛/敌人/背面/背面总.psd';
const OUT_DIR = 'F:/dsh/MK/背面修改_2026-12-07';
const TEMPLATE = { width: 1791, height: 1199, dpi: 300 };
const CUT = { center: { x: 895, y: 551 }, radius: 186.5 };
const ICON = { width: 92, height: 94, circle: 92, top: 1 };
const DPI = 300;

/** 作者图层名 → 输出名（和编辑器现有素材/背面命名对齐） */
const LAYERS = [
  { zh: '绿', en: 'green', label: '绿 Green' },
  { zh: '棕', en: 'brown', label: '棕 Brown' },
  { zh: '紫色', en: 'purple', label: '紫 Purple' },
  { zh: '灰色', en: 'gray', label: '灰 Gray' },
  { zh: '红', en: 'red', label: '红 Red' },
  { zh: '白', en: 'white', label: '白 White' },
  { zh: '绿蜘蛛', en: 'green-spider', label: '绿蜘蛛 Green spider' },
  { zh: 'ChatGPT 图像 2026年12月7日 18_47_28-2', en: 'brown-spider', label: '棕蜘蛛 Brown spider' },
  { zh: 'ChatGPT 图像 2026年12月7日 18_47_31-3', en: 'red-spider', label: '红蜘蛛 Red spider' },
  { zh: '残骸', en: 'wreckage', label: '残骸 Wreckage' },
];

if (!fs.existsSync(SOURCE)) throw new Error(`找不到背面 PSD：${SOURCE}`);
const psd = readPsd(fs.readFileSync(SOURCE), {});
const layers = psd.children ?? [];
fs.mkdirSync(path.join(OUT_DIR, '背景'), { recursive: true });
fs.mkdirSync(path.join(OUT_DIR, '图标'), { recursive: true });

/** 给 PNG 写入 300 DPI 的 pHYs 块（Photoshop 打开时物理尺寸才正确） */
function pngWithDpi(png, dpi) {
  const ppm = Math.round(dpi / 0.0254);
  const data = Buffer.alloc(9);
  data.writeUInt32BE(ppm, 0);
  data.writeUInt32BE(ppm, 4);
  data[8] = 1; // 单位：米
  const type = Buffer.from('pHYs');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(Buffer.concat([type, data])) >>> 0, 0);
  const chunk = Buffer.concat([length, type, data, crc]);
  return Buffer.concat([png.subarray(0, 33), chunk, png.subarray(33)]);
}
const iconLayers = [];
for (let index = 0; index < LAYERS.length; index += 1) {
  const spec = LAYERS[index];
  const layer = layers.find((entry) => String(entry.name ?? '') === spec.zh);
  if (!layer || !layer.canvas) {
    console.warn(`缺少图层：${spec.zh}`);
    continue;
  }

  // 1) 整页背景：模板尺寸 1791×1199，图层按原位置放进来，不裁剪
  const page = createCanvas(TEMPLATE.width, TEMPLATE.height);
  page.getContext('2d').drawImage(layer.canvas, layer.left ?? 0, layer.top ?? 0);
  fs.writeFileSync(path.join(OUT_DIR, '背景', `${spec.en}.png`), pngWithDpi(page.toBuffer('image/png'), DPI));

  // 2) 圆形图标：按内圈裁切线裁圆，缩放到 92×92（画布 92×94，上下各 1px 透明）
  const icon = createCanvas(ICON.width, ICON.height);
  const ictx = icon.getContext('2d');
  ictx.save();
  ictx.beginPath();
  ictx.arc(ICON.circle / 2, ICON.top + ICON.circle / 2, ICON.circle / 2, 0, Math.PI * 2);
  ictx.clip();
  ictx.imageSmoothingEnabled = true;
  ictx.imageSmoothingQuality = 'high';
  ictx.drawImage(
    page,
    CUT.center.x - CUT.radius,
    CUT.center.y - CUT.radius,
    CUT.radius * 2,
    CUT.radius * 2,
    0,
    ICON.top,
    ICON.circle,
    ICON.circle,
  );
  ictx.restore();
  const iconFile = path.join(OUT_DIR, '图标', `${spec.en}.png`);
  fs.writeFileSync(iconFile, pngWithDpi(icon.toBuffer('image/png'), DPI));

  // 3) PSD 用图层
  const layerName = `${String(index + 1).padStart(2, '0')} ${spec.label}`;
  iconLayers.push({ name: layerName, canvas: icon, hidden: index !== 0, spec, file: iconFile });
  console.log(`OK ${spec.zh} -> ${spec.en} (背景 1791×1199 / 图标 92×94)`);
}

if (iconLayers.length === 0) throw new Error('没有提取到任何背面图层');

const psdOut = {
  width: ICON.width,
  height: ICON.height,
  children: iconLayers.map(({ name, canvas, hidden }) => ({ name, canvas, hidden })),
  imageData: iconLayers[0].canvas.getContext('2d').getImageData(0, 0, ICON.width, ICON.height),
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
const buffer = writePsd(psdOut, { noBackground: true, generateThumbnail: true });
const psdPath = path.join(OUT_DIR, '召唤攻击图标_背面版_2026-12-07.psd');
fs.writeFileSync(psdPath, Buffer.from(buffer));

// 预览图：一行图标
const cell = 150;
const preview = createCanvas(cell * iconLayers.length, cell);
const pctx = preview.getContext('2d');
pctx.fillStyle = '#2a2a30';
pctx.fillRect(0, 0, preview.width, preview.height);
iconLayers.forEach((entry, index) => {
  const icon = entry.canvas;
  const scale = Math.min(110 / ICON.width, 110 / ICON.height);
  pctx.drawImage(icon, index * cell + (cell - ICON.width * scale) / 2, 12, ICON.width * scale, ICON.height * scale);
  pctx.fillStyle = '#f0e0b8';
  pctx.font = '14px "Microsoft YaHei", sans-serif';
  pctx.textAlign = 'center';
  pctx.fillText(entry.spec.zh, index * cell + cell / 2, cell - 10);
});
fs.writeFileSync(path.join(OUT_DIR, '图标预览.png'), preview.toBuffer('image/png'));

const readme = `# 敌人背面：背景 + 召唤攻击圆形图标（2026-12-07）

来源：\`${SOURCE}\`（标准导出模板 1791×1199 @300 DPI）。

## 1. 背景（不裁剪）

\`背景/\` 下每个背面一张 **1791×1199** 整页 PNG，图层按模板原位置放入、不裁剪、不移动：

| 图层 | 文件 |
|---|---|
${iconLayers.map((entry) => `| ${entry.spec.zh} | \`背景/${entry.spec.en}.png\` |`).join('\n')}

## 2. 召唤攻击圆形图标（92×94）

按模板内圈黑色裁切线裁圆（圆心 895,551，半径 186.5 → 直径 373），缩放到 **92×92**，
画布 **92×94**（上下各 1px 透明，与现有召唤攻击图标一致）。文件在 \`图标/\`，同名 \`<en>.png\`。

## 3. 修改用 PSD

\`召唤攻击图标_背面版_2026-12-07.psd\`：画布 **92×94 @300 DPI**，每个背面一个图层
（\`01 绿 Green\` … \`08 残骸 Wreckage\`），打开时只显示绿色，其余隐藏。

作者改完后：把 PSD 放回原路径，我按图层名导出回 92×94 的圆形图标 PNG。

## 备注

- 不含 ChatGPT 图像层（未命名变体）；如需要告诉我。
- 现有编辑器背面素材是 461×461 设计方块（\`public/assets/back/enemy/*.png\`），这批是整页背景 + 92×94 圆形图标；接入编辑器时我再按现有导出流程对接。
`;
fs.writeFileSync(path.join(OUT_DIR, '说明.md'), readme, 'utf8');
console.log(`PSD: ${psdPath}`);
console.log(`输出目录: ${OUT_DIR}`);
