/**
 * 读回作者修改后的「召唤攻击图标」PSD，按图层名缩回 92×94，覆盖回图标素材（2026-12-07）。
 *
 * 对应 `scripts/build-summon-attack-psd-2026-12-07.mjs` 导出的 PSD：
 * - PSD 画布 736×752（原生 92×94 的 8 倍），每个颜色一个图层；
 * - 这里把每层按它在 PSD 里的位置放回整张画布，再整张等比缩到 92×94；
 * - 覆盖 `public/assets/enemy/icons/summon_<颜色>.png`，旧图备份到 `tmp/summon-icons-backup-<时间>/`；
 * - 不包含控偶图标。
 *
 * 用法：
 *   node node_modules/vite-node/vite-node.mjs scripts/import-summon-attack-psd-2026-12-07.mjs [psd路径] [--dry-run]
 *   默认 psd 路径：F:/dsh/MK/召唤攻击图标_修改_2026-12-07.psd
 */
import fs from 'node:fs';
import path from 'node:path';
import { readPsd, initializeCanvas } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';

initializeCanvas(createCanvas, undefined, (w, h) => new CanvasImageData(w, h));

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const input = args.find((arg) => !arg.startsWith('--')) ?? 'F:/dsh/MK/召唤攻击图标_修改_2026-12-07.psd';
const ICON_WIDTH = 92;
const ICON_HEIGHT = 94;
const COLOR_ORDER = [
  { id: 'green', zh: '绿', en: 'Green' },
  { id: 'brown', zh: '棕', en: 'Brown' },
  { id: 'purple', zh: '紫', en: 'Purple' },
  { id: 'gray', zh: '灰', en: 'Gray' },
  { id: 'red', zh: '红', en: 'Red' },
  { id: 'white', zh: '白', en: 'White' },
];

if (!fs.existsSync(input)) {
  console.error(`找不到 PSD：${input}`);
  process.exit(1);
}

const psd = readPsd(fs.readFileSync(input), { skipCompositeImageData: true, skipThumbnail: true });
const layers = psd.children ?? [];
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupDir = path.join('tmp', `summon-icons-backup-${stamp}`);
if (!dryRun) fs.mkdirSync(backupDir, { recursive: true });

const results = [];
let ok = 0;
for (const color of COLOR_ORDER) {
  const matcher = new RegExp(`${color.zh}|${color.en}`, 'i');
  const layer = layers.find((entry) => matcher.test(String(entry.name ?? '')));
  if (!layer || !layer.canvas) {
    results.push({ color: color.id, status: 'MISSING' });
    continue;
  }
  const full = createCanvas(psd.width, psd.height);
  full.getContext('2d').drawImage(layer.canvas, layer.left ?? 0, layer.top ?? 0);
  const target = createCanvas(ICON_WIDTH, ICON_HEIGHT);
  const ctx = target.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(full, 0, 0, ICON_WIDTH, ICON_HEIGHT);
  const out = path.join('public/assets/enemy/icons', `summon_${color.id}.png`);
  if (!dryRun) {
    if (fs.existsSync(out)) fs.copyFileSync(out, path.join(backupDir, path.basename(out)));
    fs.writeFileSync(out, target.toBuffer('image/png'));
  }
  ok += 1;
  results.push({ color: color.id, status: dryRun ? 'DRY-RUN' : 'OK', out, layer: layer.name });
}

const report = { input, psd: { width: psd.width, height: psd.height }, layers: layers.length, dryRun, results, backupDir };
if (!dryRun) fs.writeFileSync(path.join(backupDir, 'report.json'), JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify(report, null, 2));
if (ok !== COLOR_ORDER.length) process.exitCode = 2;
