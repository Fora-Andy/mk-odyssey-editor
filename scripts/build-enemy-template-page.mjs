/**
 * 提取敌人的模板原图：作者 `Template-Circle Tiles 1.26.psd` 里隐藏的整页 `模板` 图层。
 *
 * 输出：`public/assets/enemy/template-page.png`（1791×1199，白底）
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/build-enemy-template-page.mjs
 *
 * 注意：该 PSD 的可见合成图只是一张示例 token；`模板` 图层才是 BGM 的圆形模板说明页
 * （标题 / 步骤 / 品红出血圆 / 黑裁切圆 / logo），与项目 CIRCLE_TEMPLATE 的 1791×1199 一致。
 */
import fs from 'node:fs';
import path from 'node:path';
import { initializeCanvas, readPsd } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';

initializeCanvas(createCanvas, (w, h) => new CanvasImageData(w, h));

const SRC = String.raw`F:\dsh\MK\mk民间扩展\奥德赛\敌人\Template-Circle Tiles 1.26.psd`;
const OUT = path.join('public', 'assets', 'enemy', 'template-page.png');
const PAGE = { width: 1791, height: 1199 };

if (!fs.existsSync(SRC)) {
  console.error(`找不到模板 PSD：${SRC}`);
  process.exitCode = 1;
} else {
  const psd = readPsd(fs.readFileSync(SRC), { skipThumbnail: true });
  if (psd.width !== PAGE.width || psd.height !== PAGE.height) {
    console.error(`PSD 尺寸 ${psd.width}×${psd.height} ≠ ${PAGE.width}×${PAGE.height}`);
    process.exitCode = 1;
  } else {
    const template = (psd.children ?? []).find((node) => node.name === '模板');
    if (!template?.canvas) {
      console.error('PSD 里找不到带像素的「模板」图层');
      process.exitCode = 1;
    } else {
      const { canvas } = template;
      if (canvas.width !== PAGE.width || canvas.height !== PAGE.height) {
        console.error(`模板图层尺寸 ${canvas.width}×${canvas.height} ≠ 页面`);
        process.exitCode = 1;
      } else {
        // 模板图层是透明底的线稿/文字（不是白纸）；统计可见像素，防止取到空层
        const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        let visible = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 0) visible += 1;
        if (visible < 1000) {
          console.error(`模板图层可见像素过少：${visible}`);
          process.exitCode = 1;
        } else {
          fs.mkdirSync(path.dirname(OUT), { recursive: true });
          fs.writeFileSync(OUT, canvas.toBuffer('image/png'));
          console.log(
            `已写出 ${OUT}（${canvas.width}×${canvas.height}，${(fs.statSync(OUT).size / 1024).toFixed(0)} KB，可见像素 ${visible}）`,
          );
        }
      }
    }
  }
}
