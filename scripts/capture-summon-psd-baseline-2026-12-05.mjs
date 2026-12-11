/**
 * 2026-12-05 分层 PSD 施工第 1 步：在重构「共享图层清单」之前，
 * 固化召唤板块代表性合成样本的逐像素基线。
 *
 * 产物：
 *  - tests/baseline/summon-design-2026-12-05.json（进仓库，sha256 + 记录本身，回归断言用）
 *  - tests/output/summon-psd-2026-12-05/baseline/<样本>.png（不进仓库，仅本地人工对照）
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/capture-summon-psd-baseline-2026-12-05.mjs
 *
 * 只有在「确认视觉变化是想要的」之后才允许重跑本脚本覆盖基线；否则说明重构破坏了画面。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { DESIGN, renderSummonDesign, renderSummonPreview } from '../src/core/summon/renderer';
import {
  CITY_WALL_ASSETS,
  ELEMENT_WALL_ASSETS,
  LOCATION_IDS,
  MARKER_ASSET,
  TERRAIN_ASSET,
  TRAIT_ASSET,
  locationAsset,
} from '../src/core/summon/elements';
import { locationPlacementAsset } from '../src/core/summon/location-layout';

const OUT_JSON = 'tests/baseline/summon-design-2026-12-05.json';
const OUT_DIR = 'tests/output/summon-psd-2026-12-05/baseline';
const create = (w, h) => createCanvas(w, h);

const emptyEdges = () => [null, null, null, null, null, null];

/** 9 个代表性样本：覆盖地形、地点、四墙、双标记、特性、locationOffset、全元素、旧版整图 */
const SAMPLES = [
  {
    name: 'terrain-plain',
    label: '仅地形（平原）',
    renderer: 'design',
    record: {
      schemaVersion: 1, id: 'summon-psd-terrain', number: '1', title: '仅地形', color: 'green',
      terrain: 'plain', edges: emptyEdges(), traits: {},
    },
  },
  {
    name: 'terrain-forest',
    label: '仅地形（森林·智能对象）',
    renderer: 'design',
    record: {
      schemaVersion: 1, id: 'summon-psd-forest', number: '2', title: '森林', color: 'green',
      terrain: 'forest', edges: emptyEdges(), traits: {},
    },
  },
  {
    name: 'location',
    label: '地形 + 地点（魔法林地）',
    renderer: 'design',
    record: {
      schemaVersion: 1, id: 'summon-psd-location', number: '3', title: '地点', color: 'green',
      terrain: 'plain', location: '魔法林地', edges: emptyEdges(), traits: {},
    },
  },
  {
    name: 'four-walls',
    label: '四边四种墙',
    renderer: 'design',
    record: {
      schemaVersion: 1, id: 'summon-psd-walls', number: '4', title: '四墙', color: 'brown',
      terrain: 'hills', edges: [{ wall: 'wall' }, { wall: 'ice' }, { wall: 'fire' }, { wall: 'wind' }, null, null], traits: {},
    },
  },
  {
    name: 'two-markers',
    label: '上方两枚召唤标记',
    renderer: 'design',
    record: {
      schemaVersion: 1, id: 'summon-psd-markers', number: '5', title: '双标记', color: 'blue',
      terrain: 'lake', edges: [null, null, null, null, { marker: 'blue1' }, { marker: 'green1' }], traits: {},
    },
  },
  {
    name: 'trait-ambush',
    label: '地点 + 伏击',
    renderer: 'design',
    record: {
      schemaVersion: 1, id: 'summon-psd-ambush', number: '6', title: '伏击', color: 'brown',
      terrain: 'waste', location: '金字塔', edges: emptyEdges(), traits: { ambush: true },
    },
  },
  {
    name: 'location-offset',
    label: '地点微调（dx/dy/scale）',
    renderer: 'design',
    record: {
      schemaVersion: 1, id: 'summon-psd-offset', number: '7', title: '微调', color: 'green',
      terrain: 'plain', location: '修道院', locationOffset: { dx: -12.5, dy: 7.25, scale: 1.08 },
      edges: emptyEdges(), traits: {},
    },
  },
  {
    name: 'full-combo',
    label: '全元素组合',
    renderer: 'design',
    record: {
      schemaVersion: 1, id: 'summon-psd-full', number: '8', title: '全元素', color: 'blue',
      terrain: 'forest', location: '法术要塞',
      edges: [{ wall: 'wall' }, { wall: 'ice' }, { wall: 'fire' }, { wall: 'wind' }, { marker: 'blue1' }, { marker: 'brown1' }],
      traits: { pursuit: true },
    },
  },
  {
    name: 'legacy-art',
    label: '旧版整图',
    renderer: 'preview',
    record: {
      schemaVersion: 1, id: 'summon-psd-legacy', number: '9', title: '旧整图', color: 'green',
      art: { assetId: 'summon/tiles/1.png', offsetX: 0, offsetY: 0, scale: 1 },
    },
  },
];

async function loadStore() {
  /* 只加载样本用到的素材；缺素材会体现为警告，正好一并固化 */
  const locations = ['魔法林地', '金字塔', '修道院', '法术要塞'];
  const paths = new Set([
    ...Object.values(TERRAIN_ASSET),
    ...CITY_WALL_ASSETS,
    ...ELEMENT_WALL_ASSETS,
    ...Object.values(MARKER_ASSET),
    ...Object.values(TRAIT_ASSET),
    ...locations.map((id) => locationPlacementAsset(id, locationAsset(id))),
    'summon/tiles/1.png',
  ]);
  const map = new Map();
  for (const asset of paths) {
    map.set(asset, await loadImage(path.join('public/assets', asset)));
  }
  return { get: (asset) => map.get(asset) };
}

function hashCanvas(canvas) {
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  return createHash('sha256').update(Buffer.from(data.buffer, data.byteOffset, data.byteLength)).digest('hex');
}

const store = await loadStore();
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });

const baseline = {
  date: '2026-12-05',
  purpose:
    '召唤板块在设计画布 604×690 上的逐像素基线；提取共享图层清单前后必须完全一致。' +
    '只有确认视觉变化是有意为之，才允许重跑 scripts/capture-summon-psd-baseline-2026-12-05.mjs 覆盖。',
  canvas: { width: DESIGN.width, height: DESIGN.height },
  hash: 'sha256（RGBA 字节，含 alpha）',
  samples: [],
};

for (const sample of SAMPLES) {
  const result =
    sample.renderer === 'design'
      ? renderSummonDesign(sample.record, store, create)
      : renderSummonPreview(sample.record, store, create);
  const pngFile = path.join(OUT_DIR, `${sample.name}.png`);
  fs.writeFileSync(pngFile, result.canvas.toBuffer('image/png'));
  baseline.samples.push({
    name: sample.name,
    label: sample.label,
    renderer: sample.renderer,
    canvas: { width: result.canvas.width, height: result.canvas.height },
    warnings: result.warnings,
    sha256: hashCanvas(result.canvas),
    png: pngFile.replace(/\\/g, '/'),
    record: sample.record,
  });
  console.log(`${sample.name}: ${result.canvas.width}×${result.canvas.height} ${baseline.samples.at(-1).sha256.slice(0, 16)}… 警告 ${result.warnings.length}`);
}

fs.writeFileSync(OUT_JSON, `${JSON.stringify(baseline, null, 2)}\n`, 'utf8');
console.log(`基线写入 ${OUT_JSON}（${baseline.samples.length} 个样本）；PNG 见 ${OUT_DIR}`);
