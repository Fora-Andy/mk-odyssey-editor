/**
 * 从作者 `新部队/新基础部队.psd` 导出部队特殊标记图标（2026-12-09）：
 *  - 低级部队！ / 高级部队！：无法特殊招募，低/高级颜色不同
 *  - x2：低级/高级通用
 *  - +-：低级/高级通用
 *
 * 输出：
 *  - public/assets/unit/psd/status/{low-exclaim|high-exclaim|x2|plus-minus}.png
 *  - src/data/unit-status-layout.json
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/build-unit-status-assets-2026-12-09.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { initializeCanvas, readPsd } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';

initializeCanvas(createCanvas, (w, h) => new CanvasImageData(w, h));

const PSD = String.raw`F:\dsh\MK\mk民间扩展\奥德赛\卡牌\新部队\新基础部队.psd`;
const OUT = path.join('public', 'assets', 'unit', 'psd', 'status');
const META = path.join('src', 'data', 'unit-status-layout.json');
const LAYERS = {
  'low-exclaim': '低级部队！',
  'high-exclaim': '高级部队！',
  x2: 'x2',
  'plus-minus': '+-',
};

if (!fs.existsSync(PSD)) {
  console.error(`找不到 PSD：${PSD}`);
  process.exitCode = 1;
} else {
  const psd = readPsd(fs.readFileSync(PSD), { skipThumbnail: true });
  fs.mkdirSync(OUT, { recursive: true });
  const existing = fs.existsSync(META) ? JSON.parse(fs.readFileSync(META, 'utf8')) : null;
  const layers = {};
  let failures = 0;
  for (const [name, layerName] of Object.entries(LAYERS)) {
    const layer = psd.children.find((node) => node.name === layerName);
    if (!layer?.canvas) {
      console.error(`找不到图层：${layerName}`);
      failures += 1;
      continue;
    }
    const output = path.join(OUT, `${name}.png`);
    const bakedKey = name === 'low-exclaim' ? 'low' : name === 'high-exclaim' ? 'high' : null;
    const baked = bakedKey ? existing?.['cannot-recruit']?.[bakedKey] : null;
    if (baked && fs.existsSync(output)) {
      // ag-psd 的 layer.canvas 不含图层样式（投影/外发光/斜角）；已由 Photoshop 烘焙的感叹号不要覆盖
      layers[name] = baked;
      console.log(`${name}: 保留 Photoshop 烘焙图层效果 ${baked.x},${baked.y} ${baked.width}x${baked.height}`);
      continue;
    }
    fs.writeFileSync(output, layer.canvas.toBuffer('image/png'));
    layers[name] = {
      asset: `unit/psd/status/${name}.png`,
      x: layer.left,
      y: layer.top,
      width: layer.canvas.width,
      height: layer.canvas.height,
    };
    console.log(`${name}: ${layerName} ${layer.left},${layer.top} ${layer.canvas.width}x${layer.canvas.height}`);
  }
  if (failures === 0) {
    const meta = {
      // 保留其它脚本（如魔力招募 5 枚）写入的条目，避免重跑本脚本时丢失
      ...(existing ?? {}),
      'cannot-recruit': {
        low: layers['low-exclaim'],
        high: layers['high-exclaim'],
        x: layers['low-exclaim'].x,
        y: layers['low-exclaim'].y,
        width: layers['low-exclaim'].width,
        height: layers['low-exclaim'].height,
      },
      x2: layers.x2,
      'plus-minus': layers['plus-minus'],
    };
    fs.writeFileSync(META, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
    console.log(`写出 ${META}`);
  } else {
    process.exitCode = 1;
  }
}
