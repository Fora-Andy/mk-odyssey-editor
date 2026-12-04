/**
 * 2026-12-04 召唤板块六条边新规则：离屏渲染验收。
 *
 * 输出：
 *  - 10_六条边_总览.png：下方四墙组合、上方两标记、地点＋标记、违规组合（应警告）
 *  - 11_导出_模板页_带上边标记.png：整页导出缩图（3665×2527，板块转 30°）
 *  - 12_裁切_从整页裁.png：按裁切六边形取的对照图
 *  - 13_报告.json：每个组合的警告与画布几何
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { DESIGN, EDGE_ANGLES, edgeMidpoint, markerDrawRect, renderSummonCut, renderSummonExport, renderSummonPreview } from '../src/core/summon/renderer';
import { SUMMON_HEX, SUMMON_PAGE } from '../src/core/summon/template';
import {
  CITY_WALL_ASSETS,
  ELEMENT_WALL_ASSETS,
  MARKER_ASSET,
  TERRAIN_ASSET,
  locationAsset,
} from '../src/core/summon/elements';
import { locationPlacementAsset } from '../src/core/summon/location-layout';

const OUT = 'docs/00_冲压预览/2026-12-04_召唤板块六边规则与界面';
fs.mkdirSync(OUT, { recursive: true });
const create = (w, h) => createCanvas(w, h);
const CUT = { width: SUMMON_HEX.cutHeight, height: SUMMON_HEX.cutWidth };
const LOCATION = '魔法林地';

const paths = new Set([
  TERRAIN_ASSET.plain,
  ...CITY_WALL_ASSETS,
  ...ELEMENT_WALL_ASSETS,
  ...Object.values(MARKER_ASSET),
  locationPlacementAsset(LOCATION, locationAsset(LOCATION)),
]);
const images = new Map();
for (const assetPath of paths) images.set(assetPath, await loadImage(`public/assets/${assetPath}`));
const store = { get: (id) => images.get(id) };

function record(edges, { location = true } = {}) {
  return {
    schemaVersion: 1,
    id: 'preview',
    number: '0',
    title: '',
    color: 'green',
    terrain: 'plain',
    ...(location ? { location: LOCATION } : {}),
    edges,
    traits: {},
  };
}

function cutToHex(source) {
  const out = create(CUT.width, CUT.height);
  const ctx = out.getContext('2d');
  const radius = CUT.height / 2;
  const halfWidth = (radius * Math.sqrt(3)) / 2;
  const cx = CUT.width / 2;
  const cy = CUT.height / 2;
  const points = [
    [cx, cy - radius], [cx + halfWidth, cy - radius / 2], [cx + halfWidth, cy + radius / 2],
    [cx, cy + radius], [cx - halfWidth, cy + radius / 2], [cx - halfWidth, cy - radius / 2],
  ];
  ctx.beginPath();
  points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(source, -(DESIGN.width / 2 - CUT.width / 2), -(DESIGN.height / 2 - CUT.height / 2));
  return out;
}

const fourWalls = [
  { wall: 'wall' }, { wall: 'ice' }, { wall: 'fire' }, { wall: 'wind' },
  null, null,
];
const twoMarkers = [null, null, null, null, { marker: 'blue1' }, { marker: 'green1' }];
const mixed = [{ wall: 'wall' }, null, null, null, { marker: 'brown1' }, null];
const illegal = [null, null, { marker: 'green1' }, null, { wall: 'ice' }, null];

const CASES = [
  { key: 'walls', label: '下方四边：城墙 / 冰 / 火 / 风', edges: fourWalls },
  { key: 'markers', label: '上方两边：左上蓝1 + 右上绿1', edges: twoMarkers },
  { key: 'mixed', label: '组合：右边城墙 + 左上棕1', edges: mixed },
  { key: 'illegal', label: '违规组合：左上放墙、左下放标记（应警告）', edges: illegal },
];

const report = { generatedAt: new Date().toISOString(), cases: [] };
const cell = { width: 560, height: 700 };
const sheet = create(cell.width * 2, cell.height * 2 + 70);
const sctx = sheet.getContext('2d');
sctx.fillStyle = '#f2f2f4';
sctx.fillRect(0, 0, sheet.width, sheet.height);
sctx.fillStyle = '#1b1d22';
sctx.font = '20px "Microsoft YaHei", sans-serif';
sctx.textAlign = 'center';
sctx.fillText('召唤板块六条边：下方四边只放墙、上方两边只放蓝1/绿1/棕1 召唤标记', sheet.width / 2, 32);

for (const [index, item] of CASES.entries()) {
  const result = renderSummonPreview(record(item.edges), store, create);
  const cut = cutToHex(result.canvas);
  const col = index % 2;
  const row = Math.floor(index / 2);
  const x = col * cell.width;
  const y = 50 + row * cell.height;
  sctx.fillStyle = '#1b1d22';
  sctx.font = '17px "Microsoft YaHei", sans-serif';
  sctx.fillText(item.label, x + cell.width / 2, y + 22);
  const scale = Math.min((cell.width - 40) / cut.width, (cell.height - 70) / cut.height);
  sctx.drawImage(
    cut,
    x + (cell.width - cut.width * scale) / 2,
    y + 34 + (cell.height - 60 - cut.height * scale) / 2,
    cut.width * scale,
    cut.height * scale,
  );
  if (result.warnings.length) {
    sctx.fillStyle = '#b23b32';
    sctx.font = '14px "Microsoft YaHei", sans-serif';
    sctx.fillText(result.warnings.join('；'), x + cell.width / 2, y + cell.height - 8);
  }
  report.cases.push({ key: item.key, label: item.label, warnings: result.warnings, design: { width: DESIGN.width, height: DESIGN.height }, cut: { width: cut.width, height: cut.height } });
  fs.writeFileSync(path.join(OUT, `14_裁切_${item.key}.png`), cut.toBuffer('image/png'));
}
fs.writeFileSync(path.join(OUT, '10_六条边_总览.png'), sheet.toBuffer('image/png'));

// 整页导出（带上边标记 + 右边城墙 + 地点）：模板页 3665×2527，板块转 30°
const pageResult = renderSummonExport(record(mixed), store, create);
if (pageResult.canvas.width !== SUMMON_PAGE.width || pageResult.canvas.height !== SUMMON_PAGE.height) {
  throw new Error(`整页导出尺寸异常：${pageResult.canvas.width}×${pageResult.canvas.height}`);
}
const pageThumb = create(1200, Math.round((1200 * SUMMON_PAGE.height) / SUMMON_PAGE.width));
const tctx = pageThumb.getContext('2d');
tctx.imageSmoothingQuality = 'high';
tctx.drawImage(pageResult.canvas, 0, 0, pageThumb.width, pageThumb.height);
fs.writeFileSync(path.join(OUT, '11_导出_模板页_带上边标记.png'), pageThumb.toBuffer('image/png'));

const pageCut = renderSummonCut(record(mixed), store, create);
fs.writeFileSync(path.join(OUT, '12_裁切_从整页裁.png'), pageCut.canvas.toBuffer('image/png'));

report.pageExport = { width: pageResult.canvas.width, height: pageResult.canvas.height, warnings: pageResult.warnings };

/**
 * 修正前后对照：上方两边标记相对青色裁切线。
 *  - 修正前：作者反馈的旧规则——从边中点向中心内收 48px，标记会压在裁切线上；
 *  - 修正后：`markerDrawRect` 按裁切边心距计算，整枚标记留 8px 安全边。
 */
const trimRecord = record(twoMarkers);
const after = renderSummonPreview(trimRecord, store, create, { drawGuides: true });
const before = renderSummonPreview({ ...trimRecord, edges: [null, null, null, null, null, null] }, store, create, { drawGuides: true });
const beforeCtx = before.canvas.getContext('2d');
for (const edge of [4, 5]) {
  const marker = trimRecord.edges[edge].marker;
  const image = images.get(MARKER_ASSET[marker]);
  const rect = markerDrawRect(edge, image.width, image.height);
  const rad = (EDGE_ANGLES[edge] * Math.PI) / 180;
  const inset = 48; // 作者反馈的旧规则：从边中点向中心内收 48px
  beforeCtx.save();
  beforeCtx.translate(edgeMidpoint(edge).x - Math.cos(rad) * inset, edgeMidpoint(edge).y - Math.sin(rad) * inset);
  beforeCtx.rotate((rect.rotate * Math.PI) / 180);
  beforeCtx.imageSmoothingEnabled = true;
  beforeCtx.imageSmoothingQuality = 'high';
  beforeCtx.drawImage(image, -rect.width / 2, -rect.height / 2, rect.width, rect.height);
  beforeCtx.restore();
}
const trimCrop = { x: 60, y: 40, width: 490, height: 200 };
const zoom = 2;
const trimSheet = create(trimCrop.width * zoom, (trimCrop.height * zoom + 34) * 2);
const trimCtx = trimSheet.getContext('2d');
trimCtx.fillStyle = '#f2f2f4';
trimCtx.fillRect(0, 0, trimSheet.width, trimSheet.height);
trimCtx.fillStyle = '#1b1d22';
trimCtx.font = '17px "Microsoft YaHei", sans-serif';
for (const [row, entry] of [
  { canvas: before.canvas, label: '修正前（内收 48px）：标记被青色裁切线切掉一截' },
  { canvas: after.canvas, label: '修正后（按裁切线摆放）：整枚标记在裁切线以内' },
].entries()) {
  const y = row * (trimCrop.height * zoom + 34);
  trimCtx.fillText(entry.label, 12, y + 24);
  trimCtx.imageSmoothingEnabled = false;
  trimCtx.drawImage(
    entry.canvas,
    trimCrop.x,
    trimCrop.y,
    trimCrop.width,
    trimCrop.height,
    0,
    y + 34,
    trimCrop.width * zoom,
    trimCrop.height * zoom,
  );
}
fs.writeFileSync(path.join(OUT, '15_上边标记_修正前后_裁切线.png'), trimSheet.toBuffer('image/png'));

fs.writeFileSync(path.join(OUT, '13_报告.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
for (const item of report.cases) console.log(`${item.key}: ${item.warnings.length ? item.warnings.join('；') : '无警告'}`);
console.log(`整页导出 ${report.pageExport.width}×${report.pageExport.height}`);
