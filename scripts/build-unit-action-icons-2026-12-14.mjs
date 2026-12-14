/**
 * 2026-12-14 部队效果「行动图标」：从作者 `新基础部队.psd` 的 `行动图标` 组导出。
 *
 * - 组里每层就是一张图标（绝大多数是智能对象；`影响力` 是同一组里的栅格层，也一并导出）；
 * - 图标在卡面的 x 固定用 PSD 里的图层左边界，y 在渲染时按效果区域中心自适应（同魔力图标）；
 * - 输出：public/assets/unit/psd/action/<id>.png + src/data/unit-action-layout.json。
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/build-unit-action-icons-2026-12-14.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { initializeCanvas, readPsd } from 'ag-psd';
import { createCanvas, loadImage, ImageData as CanvasImageData } from '@napi-rs/canvas';

initializeCanvas(createCanvas, (w, h) => new CanvasImageData(w, h));

const PSD = String.raw`F:\dsh\MK\mk民间扩展\奥德赛\卡牌\新部队\新基础部队.psd`;
const GROUP = '行动图标';
const OUT_DIR = path.join('public', 'assets', 'unit', 'psd', 'action');
const META = path.join('src', 'data', 'unit-action-layout.json');

// 2026-12-14 晚：作者提供了「魔力收获绿/红/蓝」的原图（1366×1151）。PSD 里这些层目前共用白色图，
// 但智能对象的位置/缩放都在。这三色图标改用原图按各层的 placedLayer.transform 缩放后，裁到图层框：
// 这样不用在 PSD 里重新找缩放比，也能和白色图层逐像素对齐。原图保存在 data/action-sources/。
const SOURCE_OVERRIDES = {
  'mana-gain-green': path.join('data', 'action-sources', 'mana-gain-green.png'),
  'mana-gain-red': path.join('data', 'action-sources', 'mana-gain-red.png'),
  'mana-gain-blue': path.join('data', 'action-sources', 'mana-gain-blue.png'),
};

// 顺序按 PSD 组内 children（图层记录从底到顶）；id 用稳定的英文键。
const ICONS = [
  ['attack', '攻击'],
  ['ice-attack', '寒冰攻击'],
  ['fire-attack', '火焰攻击'],
  ['ice-fire-attack', '冰火攻击'],
  ['block', '格挡'],
  ['attack-or-block', '攻击或格挡'],
  ['move', '移动力'],
  ['heal', '治疗'],
  ['ice-block', '寒冰格挡'],
  ['siege-attack', '攻城攻击'],
  ['siege-fire-attack', '攻城火焰攻击'],
  ['siege-ice-attack', '攻城寒冰攻击'],
  ['siege-ice-fire-attack', '攻城冰火攻击'],
  ['ice-attack-or-block', '寒冰攻击或格挡'],
  ['mana-gain-green', '魔力收获绿'],
  ['mana-gain-blue', '魔力收获蓝'],
  ['mana-gain-red', '魔力收获红'],
  ['mana-gain-white', '魔力收获白'],
  ['fire-block', '火焰格挡'],
  ['fire-attack-or-block', '火焰攻击或格挡'],
  ['ice-fire-block', '冰火格挡'],
  ['ice-fire-attack-or-block', '冰火攻击或格挡'],
  ['clear-shield', '透明盾徽'],
  ['influence', '影响力'],
  ['ranged-ice-attack', '远程寒冰攻击'],
  ['ranged-fire-attack', '远程火焰攻击'],
  ['ranged-ice-fire-attack', '远程冰火攻击'],
  ['ranged-attack', '远程攻击'],
];

const psd = readPsd(fs.readFileSync(PSD), { skipCompositeImageData: true, skipThumbnail: true });
const group = (psd.children ?? []).find((node) => node.name === GROUP);
if (!group?.children) {
  console.error(`找不到 PSD 组「${GROUP}」`);
  process.exit(1);
}
const layerNames = new Set(group.children.map((layer) => layer.name));
const expected = new Set(ICONS.map(([, layerName]) => layerName));
const unmapped = [...layerNames].filter((name) => !expected.has(name));
const missing = [...expected].filter((name) => !layerNames.has(name));
if (unmapped.length || missing.length) {
  if (unmapped.length) console.error(`组里有未映射图层：${unmapped.join('、')}`);
  if (missing.length) console.error(`映射表里缺少图层：${missing.join('、')}`);
  process.exit(1);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const layout = {};
for (const [id, layerName] of ICONS) {
  const layer = group.children.find((node) => node.name === layerName);
  if (!layer?.canvas) {
    console.error(`找不到图标图层或画布：${layerName}`);
    process.exit(1);
  }
  const file = `${id}.png`;
  const override = SOURCE_OVERRIDES[id];
  let outputCanvas = layer.canvas;
  if (override) {
    const transform = layer.placedLayer?.transform;
    if (!transform) {
      console.error(`图层「${layerName}」是原图覆盖项，但 PSD 里没有智能对象 transform`);
      process.exit(1);
    }
    const source = await loadImage(override);
    if (source.width !== layer.placedLayer.width || source.height !== layer.placedLayer.height) {
      console.error(
        `原图 ${override} 尺寸 ${source.width}×${source.height} 与 PSD 智能对象 ${layer.placedLayer.width}×${layer.placedLayer.height} 不一致`,
      );
      process.exit(1);
    }
    const targetWidth = (layer.right ?? layer.left) - layer.left;
    const targetHeight = (layer.bottom ?? layer.top) - layer.top;
    const canvas = createCanvas(targetWidth, targetHeight);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.save();
    // placedLayer.transform 是原图坐标 → 卡面坐标；减去图层框左上角后画进 61×77 画布。
    ctx.translate(transform[0] - layer.left, transform[1] - layer.top);
    ctx.scale(
      (transform[2] - transform[0]) / source.width,
      (transform[7] - transform[1]) / source.height,
    );
    ctx.drawImage(source, 0, 0);
    ctx.restore();
    outputCanvas = canvas;
    const scaleX = (transform[2] - transform[0]) / source.width;
    const scaleY = (transform[7] - transform[1]) / source.height;
    console.log(
      `${id}: 使用原图 ${override}，按 PSD transform 缩放 ${(scaleX * 100).toFixed(6)}% / ${(scaleY * 100).toFixed(6)}%，裁到图层框 (${layer.left},${layer.top}) ${targetWidth}×${targetHeight}`,
    );
  }
  fs.writeFileSync(path.join(OUT_DIR, file), outputCanvas.toBuffer('image/png'));
  layout[id] = {
    asset: `unit/psd/action/${file}`,
    x: layer.left,
    y: layer.top,
    width: outputCanvas.width,
    height: outputCanvas.height,
  };
  console.log(`${id}: ${layerName} → (${layer.left},${layer.top}) ${outputCanvas.width}×${outputCanvas.height}`);
}
fs.writeFileSync(META, `${JSON.stringify(layout, null, 2)}\n`, 'utf8');
console.log(`已写出 ${ICONS.length} 张行动图标到 ${OUT_DIR}，并更新 ${META}`);
