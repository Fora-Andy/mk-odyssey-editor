/**
 * 2026-12-14 晚：部队效果魔力底色新增金/黑，但作者暂时还没提供这两色的底色纹理。
 * 先为 `unit/psd/magic-bg/gold.png`、`black.png` 生成 822×1122 的**全透明占位图**
 *（效果上等于「无色」）；之后作者提供真实纹理时，直接覆盖这两个文件即可，不需要改代码。
 *
 * 安全策略：只在文件不存在时创建占位图，已有文件（尤其是以后替换进去的真实纹理）绝不覆盖。
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/build-unit-magic-bg-placeholders-2026-12-14.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';

const OUT = path.join('public', 'assets', 'unit', 'psd', 'magic-bg');
const WIDTH = 822;
const HEIGHT = 1122;

fs.mkdirSync(OUT, { recursive: true });
for (const color of ['gold', 'black']) {
  const file = path.join(OUT, `${color}.png`);
  if (fs.existsSync(file)) {
    console.log(`${color}: 已存在，保留（${file}）`);
    continue;
  }
  const canvas = createCanvas(WIDTH, HEIGHT);
  fs.writeFileSync(file, canvas.toBuffer('image/png'));
  console.log(`${color}: 新建透明占位 ${WIDTH}×${HEIGHT}（${file}）`);
}
