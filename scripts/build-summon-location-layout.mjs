/**
 * 从作者最终 PSD 的「地点」组逐图层导出地点，并按 1:1 记录坐标。
 *
 * 唯一规则：
 *   - PSD 图层的像素就是最终美术，不再用物料 PNG 反推或重新计算缩放。
 *   - 每个图层原样导出到 public/assets/summon/locations-psd/。
 *   - x/y 直接取 PSD 图层边界中心，scale 永远为 1，rotate 永远为 0。
 *   - 作者在 PSD 内完成的缩放、旋转、非等比变形都已包含在导出像素中。
 *
 * 用法（仓库根目录）：
 *   node node_modules/vite-node/vite-node.mjs scripts/build-summon-location-layout.mjs
 *   ... --psd "<path>" --out "<path>" --group "地点" --dry-run
 */

import fs from 'node:fs';
import path from 'node:path';
import { readPsd, initializeCanvas } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';

initializeCanvas(createCanvas, undefined, (w, h) => new CanvasImageData(w, h));

const DEFAULT_PSD = 'F:/dsh/MK/mk民间扩展/奥德赛/物料/召唤六角格基底/image_已置入地形与地点.psd';
const MATERIAL_DIR = 'public/assets/summon/locations';
const PSD_ASSET_DIR = 'public/assets/summon/locations-psd';
const DEFAULT_OUT = 'src/data/summon-location-layout.json';
const REPORT_OUT = 'docs/00_冲压预览/2026-12-03_召唤板块地点摆放/摆放提取报告.json';

/** PSD 图层名 → 地点 id（作者图层用过旧名）。 */
const LAYER_TO_ASSET = { 瘴气喷涌泉: '瘴气喷涌点' };

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const flag = (name) => process.argv.includes(`--${name}`);

const PSD_PATH = arg('psd', DEFAULT_PSD);
const OUT_PATH = arg('out', DEFAULT_OUT);
const LAYER_GROUP = arg('group', '地点');
const DRY_RUN = flag('dry-run');
const round = (value) => Number(value.toFixed(2));

async function main() {
  if (!fs.existsSync(PSD_PATH)) throw new Error(`找不到作者 PSD：${PSD_PATH}`);
  console.log(`PSD   ${PSD_PATH}`);
  const psd = readPsd(fs.readFileSync(PSD_PATH), { skipCompositeImageData: true, skipThumbnail: true });
  const group = (psd.children ?? []).find((layer) => layer.name === LAYER_GROUP && Array.isArray(layer.children));
  if (!group) throw new Error(`PSD 里没有「${LAYER_GROUP}」组`);
  console.log(`画布   ${psd.width} × ${psd.height}`);
  console.log(`图层   ${group.children.length} 个（组：${LAYER_GROUP}）`);

  const materialIds = fs.readdirSync(MATERIAL_DIR)
    .filter((file) => file.toLowerCase().endsWith('.png'))
    .map((file) => file.replace(/\.png$/i, ''));
  const materialSet = new Set(materialIds);

  if (!DRY_RUN) {
    if (fs.existsSync(PSD_ASSET_DIR)) {
      for (const file of fs.readdirSync(PSD_ASSET_DIR).filter((name) => name.toLowerCase().endsWith('.png'))) {
        fs.unlinkSync(path.join(PSD_ASSET_DIR, file));
      }
    }
    fs.mkdirSync(PSD_ASSET_DIR, { recursive: true });
  }

  const locations = {};
  const report = {
    source: PSD_PATH,
    canvas: { width: psd.width, height: psd.height },
    layerGroup: LAYER_GROUP,
    method: 'PSD 图层原始像素直接导出；left/top 直接定位；scale=1；rotate=0',
    generatedAt: new Date().toISOString(),
    entries: [],
    warnings: [],
  };

  for (const layer of group.children) {
    const layerName = layer.name;
    const assetId = LAYER_TO_ASSET[layerName] ?? layerName;
    if (!materialSet.has(assetId)) {
      report.warnings.push(`物料中没有与图层「${layerName}」对应的地点 PNG`);
      continue;
    }
    if (locations[assetId]) throw new Error(`地点图层重复：${assetId}`);
    if (!layer.canvas) {
      report.warnings.push(`图层没有像素：${layerName}`);
      continue;
    }
    if (layer.left === undefined || layer.top === undefined || layer.right === undefined || layer.bottom === undefined) {
      report.warnings.push(`图层没有完整边界：${layerName}`);
      continue;
    }
    const width = layer.right - layer.left;
    const height = layer.bottom - layer.top;
    if (width <= 0 || height <= 0 || layer.canvas.width !== width || layer.canvas.height !== height) {
      throw new Error(`${layerName} 的图层边界与像素尺寸不一致：bounds=${width}×${height}, canvas=${layer.canvas.width}×${layer.canvas.height}`);
    }

    const outFile = path.join(PSD_ASSET_DIR, `${assetId}.png`);
    if (!DRY_RUN) fs.writeFileSync(outFile, layer.canvas.toBuffer('image/png'));
    const placement = {
      x: round(layer.left + width / 2),
      y: round(layer.top + height / 2),
      scale: 1,
      rotate: 0,
      asset: `summon/locations-psd/${assetId}.png`,
    };
    locations[assetId] = placement;
    report.entries.push({
      layerName,
      assetId,
      placement,
      fromPsdLayer: true,
      layerBounds: { left: layer.left, top: layer.top, right: layer.right, bottom: layer.bottom, width, height },
    });
  }

  const expected = materialIds.filter((id) => id !== '蜘蛛巢穴');
  const missing = expected.filter((id) => !locations[id]);
  if (missing.length) report.warnings.push(`PSD 中缺少这些地点：${missing.join('、')}`);

  const payload = {
    $comment:
      '召唤板块地点摆放：全部地点从作者最终 PSD 的「地点」组逐图层原样导出，并以 1:1 绘制。x/y = PSD 图层边界中心；scale 恒为 1；rotate 恒为 0。不得改回物料 PNG + 自动缩放。',
    canvas: { width: psd.width, height: psd.height, dpi: 300 },
    hexCenter: { x: psd.width / 2, y: psd.height / 2 },
    source: path.basename(PSD_PATH),
    generatedAt: report.generatedAt,
    locations,
  };

  if (!DRY_RUN) {
    fs.writeFileSync(OUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    fs.mkdirSync(path.dirname(REPORT_OUT), { recursive: true });
    fs.writeFileSync(REPORT_OUT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  }

  console.log(`\n${DRY_RUN ? '[dry-run] 未写文件。' : `写入 ${OUT_PATH}（${Object.keys(locations).length} 个地点）`}`);
  for (const entry of report.entries) {
    const p = entry.placement;
    const b = entry.layerBounds;
    console.log(`  ${entry.assetId.padEnd(14)} left=${String(b.left).padStart(4)} top=${String(b.top).padStart(4)} 尺寸=${b.width}×${b.height} 中心=(${p.x}, ${p.y}) scale=1`);
  }
  if (report.warnings.length) {
    console.log('\n说明：');
    for (const warning of report.warnings) console.log(`  - ${warning}`);
  } else {
    console.log('\n✓ 全部地点均已按 PSD 图层原始像素 1:1 导出，无缺失。');
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
