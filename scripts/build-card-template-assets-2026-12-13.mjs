/**
 * 从作者 `卡牌模板.psd` 导出「高级行动」面板与「神器」模板（2026-12-13）。
 *
 * 高级行动：
 *  - 底色（`X - Back (Full)`）与编辑器现用基础行动 back 同源（色彩统计差 ≤1/255），**不重复导出**，直接复用；
 *  - 只导出面板：面板层 + 该色魔力符号 + 双色组的 `直线 1`，全部**烘焙进同一张 PNG**（与基础行动一致，
 *    编辑器只认一张面板图，不再单独出符号/直线素材）；
 *  - 双色组的第二块面板/符号带蒙版，导出时按 PSD 蒙版合成好再存。
 *
 * 神器：
 *  - `woog`：整张木纹底（832×1663 @ -5,-280，超出卡面）；
 *  - `panel-dual`：双效果模板（中间笔刷分界线 + 下半更深）；← 默认
 *  - `panel-single`：单效果模板（统一色）。
 *
 * 输出统一为**整张 822×1122 画布**，渲染时 `drawImage(img, 0, 0)`，不缩放不移位。
 *
 * 蒙版两个坑（都在这里处理）：
 *  1) ag-psd 把蒙版灰度放在 **RGB 通道**（alpha 恒 255）→ 取 R；
 *  2) 蒙版矩形之外按 `mask.defaultColor`（0=遮掉，255=显示）→ 不能一律当透明。
 *
 * 用法：node --max-old-space-size=8192 node_modules/vite-node/vite-node.mjs scripts/build-card-template-assets-2026-12-13.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { initializeCanvas, readPsd } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';

initializeCanvas(createCanvas, (w, h) => new CanvasImageData(w, h));

const PSD = String.raw`F:\dsh\MK\mk民间扩展\奥德赛\卡牌\卡牌模板.psd`;
const ACTION_OUT = path.join('public', 'assets', 'action', 'advanced');
const ARTIFACT_OUT = path.join('public', 'assets', 'cards', 'artifacts');
const W = 822;
const H = 1122;

/** PSD 组名 → 编辑器 ActionColorSet 键（单色组带「色」字，双色组不带） */
const ACTION_COLORS = {
  绿色: 'green',
  蓝色: 'blue',
  白色: 'white',
  红色: 'red',
  蓝绿: 'blue-green',
  蓝白: 'blue-white',
  红白: 'red-white',
  红绿: 'red-green',
};

if (!fs.existsSync(PSD)) {
  console.error(`找不到 PSD：${PSD}`);
  process.exitCode = 1;
} else {
  const psd = readPsd(fs.readFileSync(PSD), { skipThumbnail: true });

  /** 按路径找组（不区分大小写地忽略首尾空格） */
  function findGroup(nodes, name) {
    return (nodes ?? []).find((n) => n.children && n.name.trim() === name);
  }

  /** 把一层画到目标 ctx，按 PSD 蒙版语义裁切 */
  function drawLayerWithMask(ctx, layer) {
    const layerCanvas = createCanvas(W, H);
    const lctx = layerCanvas.getContext('2d');
    lctx.drawImage(layer.canvas, layer.left, layer.top);

    const mask = layer.mask;
    if (mask?.canvas) {
      const src = mask.canvas;
      const probe = createCanvas(src.width, src.height);
      probe.getContext('2d').drawImage(src, 0, 0);
      const pd = probe.getContext('2d').getImageData(0, 0, src.width, src.height).data;
      let alphaVaries = false;
      for (let i = 3; i < pd.length; i += 4) if (pd[i] !== 255) { alphaVaries = true; break; }

      const maskCanvas = createCanvas(W, H);
      const mctx = maskCanvas.getContext('2d');
      const outside = mask.defaultColor === 0 ? 0 : 255;
      mctx.fillStyle = `rgb(${outside},${outside},${outside})`;
      mctx.fillRect(0, 0, W, H);
      mctx.drawImage(src, mask.left, mask.top);
      const md = mctx.getImageData(0, 0, W, H).data;

      const img = lctx.getImageData(0, 0, W, H);
      for (let i = 0; i < img.data.length; i += 4) {
        const value = alphaVaries ? md[i + 3] : md[i];
        img.data[i + 3] = Math.round((img.data[i + 3] * value) / 255);
      }
      lctx.putImageData(img, 0, 0);
    }
    ctx.drawImage(layerCanvas, 0, 0);
  }

  /* ---------- 高级行动：每色一张面板（符号+直线烘焙进去） ---------- */
  fs.mkdirSync(ACTION_OUT, { recursive: true });
  const advanced = findGroup(psd.children, '高级行动');
  if (!advanced) throw new Error('找不到 高级行动 组');
  let panels = 0;
  for (const group of advanced.children ?? []) {
    const key = ACTION_COLORS[group.name.trim()];
    if (!key) {
      console.warn(`⚠ 未知颜色组：${group.name}`);
      continue;
    }
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');
    const used = [];
    for (const layer of group.children ?? []) {
      if (layer.hidden || !layer.canvas) continue;
      // 底色层（整幅 ≥800 宽）不导；底色沿用基础行动的同源 back
      if (layer.canvas.width >= 800) continue;
      drawLayerWithMask(ctx, layer);
      used.push(layer.name);
    }
    fs.writeFileSync(path.join(ACTION_OUT, `${key}-panel.png`), canvas.toBuffer('image/png'));
    panels += 1;
    console.log(`高级行动 ${group.name} → ${key}-panel.png　合成 ${used.length} 层：${used.join(' + ')}`);
  }

  /* ---------- 神器：木纹底 + 双效果面板 + 单效果面板 ---------- */
  fs.mkdirSync(ARTIFACT_OUT, { recursive: true });
  const artifacts = findGroup(psd.children, '神器');
  if (!artifacts) throw new Error('找不到 神器 组');
  const layers = (artifacts.children ?? []).filter((n) => n.canvas);
  let woodDone = false;
  let dualDone = false;
  let singleDone = false;
  for (const layer of layers) {
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');
    drawLayerWithMask(ctx, layer);
    const name = layer.name.trim();
    // 木纹底：整幅且明显超出卡面
    if (!woodDone && layer.canvas.width >= 800 && layer.canvas.height > H) {
      fs.writeFileSync(path.join(ARTIFACT_OUT, 'wood.png'), canvas.toBuffer('image/png'));
      console.log(`神器 木纹底 "${name}" ${layer.canvas.width}x${layer.canvas.height} @ ${layer.left},${layer.top} → wood.png`);
      woodDone = true;
      continue;
    }
    if (name.includes('Uniform')) {
      fs.writeFileSync(path.join(ARTIFACT_OUT, 'panel-single.png'), canvas.toBuffer('image/png'));
      console.log(`神器 单效果面板 "${name}" ${layer.canvas.width}x${layer.canvas.height} @ ${layer.left},${layer.top} → panel-single.png`);
      singleDone = true;
    } else {
      fs.writeFileSync(path.join(ARTIFACT_OUT, 'panel-dual.png'), canvas.toBuffer('image/png'));
      console.log(`神器 双效果面板 "${name}" ${layer.canvas.width}x${layer.canvas.height} @ ${layer.left},${layer.top} → panel-dual.png`);
      dualDone = true;
    }
  }
  if (!woodDone || !dualDone || !singleDone) {
    console.warn(`⚠ 神器导出不完整：wood=${woodDone} dual=${dualDone} single=${singleDone}`);
  }
  console.log(`完成：高级行动面板 ${panels} 张 → ${ACTION_OUT}；神器 → ${ARTIFACT_OUT}`);
}
