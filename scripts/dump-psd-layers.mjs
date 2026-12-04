/**
 * 读取 PSD 图层坐标（作者素材核对用）。
 *
 * 输出每个图层的：层级路径、left/top/right/bottom、宽高、中心坐标、是否隐藏、是否有像素。
 * 团队约定：PSD 里作者摆好的图层一律用 `left/top + 宽高`（中心 = left + width/2），
 * 不要在编辑器里再猜位置或反推缩放——地点、元素墙、城墙、特性都是这么接进来的。
 *
 * 用法：
 *   node node_modules/vite-node/vite-node.mjs scripts/dump-psd-layers.mjs "<psd 路径>"
 *   node node_modules/vite-node/vite-node.mjs scripts/dump-psd-layers.mjs "<psd 路径>" --json tmp/psd-layers.json
 *   node node_modules/vite-node/vite-node.mjs scripts/dump-psd-layers.mjs "<psd 路径>" --only 地点,能力
 *
 * 可选参数：
 *   --json <路径>   把同样的数据写成 JSON
 *   --only <关键词> 只打印路径里含关键词的图层（逗号分隔，任一命中即打印）
 *   --pixels        同时读像素（慢；只对需要的图层用 `--only` 配合）
 */
import fs from 'node:fs';
import { readPsd, initializeCanvas } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';

initializeCanvas(createCanvas, undefined, (w, h) => new CanvasImageData(w, h));

const args = process.argv.slice(2);
const file = args.find((arg) => !arg.startsWith('--'));
if (!file) {
  console.error('用法：node ... scripts/dump-psd-layers.mjs "<psd 路径>" [--json <路径>] [--only 关键词] [--pixels]');
  process.exit(1);
}
const flagValue = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const withPixels = args.includes('--pixels');
const only = (flagValue('--only') ?? '')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);

const psd = readPsd(fs.readFileSync(file), {
  skipCompositeImageData: true,
  skipThumbnail: true,
  skipLayerImageData: !withPixels,
});

const rows = [];
const walk = (nodes, prefix = '') => {
  for (const node of nodes) {
    const name = node.name ?? '(unnamed)';
    const path = prefix ? `${prefix}/${name}` : name;
    const isGroup = !!node.children;
    if (!isGroup) {
      const left = node.left ?? 0;
      const top = node.top ?? 0;
      const width = (node.right ?? left) - left;
      const height = (node.bottom ?? top) - top;
      rows.push({
        path,
        layer: name,
        left,
        top,
        right: node.right ?? left + width,
        bottom: node.bottom ?? top + height,
        width,
        height,
        centerX: left + width / 2,
        centerY: top + height / 2,
        hidden: !!node.hidden,
        hasCanvas: !!node.canvas,
      });
    }
    if (node.children) walk(node.children, path);
  }
};
walk(psd.children ?? []);

const matched = only.length ? rows.filter((row) => only.some((key) => row.path.includes(key))) : rows;
console.log(`# ${file}`);
console.log(`# 画布 ${psd.width} × ${psd.height}，图层 ${rows.length} 个${only.length ? `，命中 ${matched.length} 个` : ''}`);
for (const row of matched) {
  const size = `${row.width}×${row.height}`;
  const center = `(${Number(row.centerX.toFixed(1))}, ${Number(row.centerY.toFixed(1))})`;
  console.log(
    `${row.path}\tleft=${row.left}\ttop=${row.top}\t${size}\tcenter=${center}\t${row.hidden ? 'hidden' : 'visible'}${row.hasCanvas ? '\tcanvas' : ''}`,
  );
}

const jsonPath = flagValue('--json');
if (jsonPath) {
  fs.writeFileSync(
    jsonPath,
    `${JSON.stringify({ source: file, canvas: { width: psd.width, height: psd.height }, layers: rows }, null, 2)}\n`,
    'utf8',
  );
  console.log(`# 已写入 ${jsonPath}`);
}
