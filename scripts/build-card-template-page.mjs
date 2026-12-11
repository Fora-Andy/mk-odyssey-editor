/**
 * 提取卡牌的模板原图：作者 `卡牌模板.psd` 最上层（Photoshop 面板最上面）的 `Layer 1`。
 *
 * 输出：`public/assets/cards/template-page.png`（822×1122，透明底线稿：裁切线 / 红虚线安全线 / 对位标记）
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/build-card-template-page.mjs
 *
 * 注意：卡牌模板 PSD 约 635 MB，这里用 `useRawData` 只解码需要的 `Layer 1`，不展开全部图层位图。
 */
import fs from 'node:fs';
import path from 'node:path';
import { initializeCanvas, readPsd, decodeLayerPixels } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';

initializeCanvas(createCanvas, (w, h) => new CanvasImageData(w, h));

const SRC = String.raw`F:\dsh\MK\mk民间扩展\奥德赛\卡牌\卡牌模板.psd`;
const OUT = path.join('public', 'assets', 'cards', 'template-page.png');
const PAGE = { width: 822, height: 1122 };
const LAYER_NAME = 'Layer 1';

if (!fs.existsSync(SRC)) {
  console.error(`找不到卡牌模板 PSD：${SRC}`);
  process.exitCode = 1;
} else {
  const psd = readPsd(fs.readFileSync(SRC), { useRawData: true, skipThumbnail: true });
  const layer = (psd.children ?? []).find((node) => node.name === LAYER_NAME);
  if (!layer) {
    console.error(`PSD 顶层找不到「${LAYER_NAME}」图层`);
    process.exitCode = 1;
  } else {
    decodeLayerPixels(layer, true);
    const image = layer.imageData;
    if (!image) {
      console.error(`「${LAYER_NAME}」没有解码出像素`);
      process.exitCode = 1;
    } else if (image.width !== PAGE.width || image.height !== PAGE.height) {
      console.error(`「${LAYER_NAME}」尺寸 ${image.width}×${image.height} ≠ ${PAGE.width}×${PAGE.height}`);
      process.exitCode = 1;
    } else {
      let visible = 0;
      for (let i = 3; i < image.data.length; i += 4) if (image.data[i] > 0) visible += 1;
      if (visible < 1000) {
        console.error(`「${LAYER_NAME}」可见像素过少：${visible}`);
        process.exitCode = 1;
      } else {
        const canvas = createCanvas(image.width, image.height);
        canvas.getContext('2d').putImageData(new CanvasImageData(image.data, image.width, image.height), 0, 0);
        fs.mkdirSync(path.dirname(OUT), { recursive: true });
        fs.writeFileSync(OUT, canvas.toBuffer('image/png'));
        console.log(
          `已写出 ${OUT}（${image.width}×${image.height}，${(fs.statSync(OUT).size / 1024).toFixed(0)} KB，可见像素 ${visible}）`,
        );
      }
    }
  }
}
