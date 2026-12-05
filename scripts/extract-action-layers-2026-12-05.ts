/**
 * 行动卡插画重做（2026-12-05）：从作者 PSD 取「完整插画图层」，1:1 放到卡面上。
 *
 * 背景：2026-12-02 的导入是从作者成品卡 PNG 上截 0..546 的上半条（`extract-action-art-2026-12-02.ts`），
 * 于是（a）插画在标题牌上沿之前就被截断，和文本框之间露出一条牌框底色；（b）截下来的图里含着
 * 作者原卡右上角的角色/部队徽章，编辑器再画一次角标就出现重影。作者要求改成从
 * `F:\dsh\MK\mk民间扩展\奥德赛\卡牌\基础行动\*.psd` 里取完整图层，而不是截断成品卡。
 *
 * 数据来源与对应关系：
 * - 基础行动 60–123：红I.psd / 白I.psd / 蓝I.psd / 绿I.psd。每个 PSD 是一个颜色模板，里面
 *   有 3 个隐藏/显示的「插画层」（如 绿I 的 图层 2 / 图层 4 / 图层 6），分别对应 3 个卡名组
 *   （凝结 / 宁静 / 行进）。用成品卡上半区做 MSE 匹配，确认每张卡用的是哪一层。
 * - 高级行动 124–137：狂怒2 / 威胁2 / 随机应变2 / 决心2 / 敏捷2 PSD，`框/<颜色>` 组里
 *   各有一张插画层（生成奇幻刽子手 (n)），按卡牌颜色直接取。
 * - 120–123：作者成品卡与 116–119 是同一批「行进」卡的重复编号（120=116、121=117、
 *   122=118、123=119），数据按 116–119 复制补上，编号/角标保持不变。
 *
 * 产物（全部在仓库外的私用目录，不进 git）：
 * - `actions.json`：每条记录改成 `art: { assetId, x, y, width, height }`（1:1 图层摆放）；
 *   高级行动把角标补成 `level 2`（成品卡右上角的 Ⅱ）。
 * - `action-art.json`：按「插画层」去重的 data URL（JPEG/PNG），4 个角色角标共用同一张图。
 * - `actions.pre-2026-12-05.json`：改动前的备份。
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/extract-action-layers-2026-12-05.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { readPsd, initializeCanvas } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData, loadImage } from '@napi-rs/canvas';

initializeCanvas(createCanvas, undefined, (w, h) => new CanvasImageData(w, h));

const FACE_DIR = 'F:/dsh/MK/mk民间扩展/奥德赛/卡牌/卡牌导出/大卡png/正面';
const PSD_DIR = 'F:/dsh/MK/mk民间扩展/奥德赛/卡牌/基础行动';
const PRIVATE_DIR = 'F:/dsh/MK/odyssey-private/import';
const ACTIONS_FILE = path.join(PRIVATE_DIR, 'actions.json');
const ART_FILE = path.join(PRIVATE_DIR, 'action-art.json');
const BACKUP_FILE = path.join(PRIVATE_DIR, 'actions.pre-2026-12-05.json');
const REPORT_FILE = 'tmp/action-layers-2026-12-05.json';

const CARD_W = 822;
const CARD_H = 1122;
const MATCH_REGION = { x0: 40, y0: 40, x1: 780, y1: 540 };
const MATCH_MAX_MSE = 6;

const BASIC_PSD: Record<string, string> = {
  red: '红I.psd',
  white: '白I.psd',
  blue: '蓝I.psd',
  green: '绿I.psd',
};

const ADVANCED_PSD: { title: string; psd: string; cards: [number, string][] }[] = [
  { title: '狂怒', psd: '狂怒2.psd', cards: [[124, 'green'], [125, 'white'], [126, 'blue'], [127, 'red']] },
  { title: '威胁', psd: '威胁2.psd', cards: [[128, 'red'], [129, 'white']] },
  { title: '随机应变', psd: '随机应变2.psd', cards: [[130, 'red-green'], [131, 'red']] },
  { title: '决心', psd: '决心2.psd', cards: [[132, 'blue'], [133, 'green']] },
  { title: '敏捷', psd: '敏捷2.psd', cards: [[134, 'white'], [135, 'green'], [136, 'red'], [137, 'blue']] },
];

const COLOR_GROUP: Record<string, string> = {
  green: '绿',
  white: '白',
  blue: '蓝',
  red: '红',
  'red-green': '红绿',
  'blue-green': '蓝绿',
  'red-white': '红白',
  'blue-white': '蓝白',
};

type ActionRecord = {
  id: string;
  number: string;
  tier: string;
  rank: string;
  title: string;
  colorSet: string;
  badge: { kind: string; character?: string; level?: number };
  timings: string[];
  basicText: string;
  powerText: string;
  art?: { assetId: string; x?: number; y?: number; width?: number; height?: number };
  notes?: string;
  [key: string]: unknown;
};

type PsdLayer = {
  name: string;
  left: number;
  top: number;
  width: number;
  height: number;
  hidden: boolean;
  canvas: ReturnType<typeof createCanvas>;
};

type ArtAsset = { key: string; x: number; y: number; width: number; height: number; dataUrl: string; bytes: number; format: string; source: string };

fs.mkdirSync(path.dirname(REPORT_FILE), { recursive: true });
const actions = JSON.parse(fs.readFileSync(ACTIONS_FILE, 'utf8')) as ActionRecord[];
fs.writeFileSync(BACKUP_FILE, JSON.stringify(actions, null, 2), 'utf8');
console.log(`actions=${actions.length}, backup=${BACKUP_FILE}`);

// ---------------------------------------------------------------- 120–123：复制 116–119
const clonePairs: [number, number][] = [
  [120, 116],
  [121, 117],
  [122, 118],
  [123, 119],
];
for (const [target, source] of clonePairs) {
  if (actions.some((record) => record.number === String(target))) continue;
  const origin = actions.find((record) => record.number === String(source));
  if (!origin) throw new Error(`缺少克隆来源 ${source}`);
  const copy = JSON.parse(JSON.stringify(origin)) as ActionRecord;
  copy.id = `action-${target}`;
  copy.number = String(target);
  copy.notes = `来源：${origin.notes ?? ''}；120–123 与 116–119 是同一批成品卡的重复编号（补齐数据）`;
  actions.push(copy);
}
actions.sort((a, b) => Number(a.number) - Number(b.number));

function loadPsd(file: string) {
  return readPsd(fs.readFileSync(path.join(PSD_DIR, file)), { skipCompositeImageData: true, skipThumbnail: true });
}

function collectLayers(psd: ReturnType<typeof loadPsd>): PsdLayer[] {
  const out: PsdLayer[] = [];
  const walk = (children: unknown[]) => {
    for (const raw of children ?? []) {
      const layer = raw as PsdLayer & { children?: unknown[] };
      if (layer.children) {
        walk(layer.children);
        continue;
      }
      const width = (layer.right ?? 0) - (layer.left ?? 0);
      const height = (layer.bottom ?? 0) - (layer.top ?? 0);
      if (!layer.canvas || width <= 0 || height <= 0) continue;
      out.push({
        name: String(layer.name),
        left: layer.left,
        top: layer.top,
        width,
        height,
        hidden: Boolean(layer.hidden),
        canvas: layer.canvas,
      });
    }
  };
  walk(psd.children as unknown[]);
  return out;
}

function isBasicArtLayer(layer: PsdLayer): boolean {
  return (
    layer.top < 80 &&
    layer.left < 80 &&
    layer.width > 700 &&
    layer.width < 800 &&
    layer.height > 500 &&
    layer.height < 620
  );
}

function isAdvancedArtLayer(layer: PsdLayer): boolean {
  const name = layer.name;
  if (/Back \(Full\)/.test(name)) return false;
  if (name.startsWith('基础行动')) return false;
  if (/^Layer 1$/.test(name) || /^Special$/.test(name)) return false;
  return layer.width * layer.height > 300000;
}

type LayerMatch = { layer: PsdLayer; mse: number };

async function matchBasicLayer(psdLayers: PsdLayer[], number: string): Promise<LayerMatch | null> {
  const facePath = path.join(FACE_DIR, `${Number(number)}.png`);
  if (!fs.existsSync(facePath)) return null;
  const face = await loadImage(facePath);
  const reference = createCanvas(CARD_W, CARD_H);
  reference.getContext('2d').drawImage(face, 0, 0);
  const refData = reference.getContext('2d').getImageData(0, 0, CARD_W, CARD_H).data;

  let best: LayerMatch | null = null;
  for (const layer of psdLayers) {
    const canvas = createCanvas(CARD_W, CARD_H);
    canvas.getContext('2d').drawImage(layer.canvas, layer.left, layer.top);
    const data = canvas.getContext('2d').getImageData(0, 0, CARD_W, CARD_H).data;
    let sum = 0;
    let count = 0;
    for (let y = MATCH_REGION.y0; y < MATCH_REGION.y1; y += 1) {
      for (let x = MATCH_REGION.x0; x < MATCH_REGION.x1; x += 1) {
        const index = (y * CARD_W + x) * 4;
        if (data[index + 3] < 250) continue;
        sum +=
          Math.abs(data[index] - refData[index]) +
          Math.abs(data[index + 1] - refData[index + 1]) +
          Math.abs(data[index + 2] - refData[index + 2]);
        count += 3;
      }
    }
    const mse = count ? sum / count : Number.POSITIVE_INFINITY;
    if (!best || mse < best.mse) best = { layer, mse };
  }
  return best;
}

function alphaCoverage(canvas: ReturnType<typeof createCanvas>): number {
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let opaque = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 250) opaque += 1;
  return opaque / (canvas.width * canvas.height);
}

function exportLayer(psdName: string, layer: PsdLayer, key: string, source: string): ArtAsset {
  const sx = Math.max(0, layer.left);
  const sy = Math.max(0, layer.top);
  const ex = Math.min(CARD_W, layer.left + layer.width);
  const ey = Math.min(CARD_H, layer.top + layer.height);
  const width = ex - sx;
  const height = ey - sy;
  if (width <= 0 || height <= 0) throw new Error(`图层超出画布：${source}`);
  const canvas = createCanvas(width, height);
  canvas
    .getContext('2d')
    .drawImage(layer.canvas, sx - layer.left, sy - layer.top, width, height, 0, 0, width, height);
  const coverage = alphaCoverage(canvas);
  const format = coverage > 0.995 ? 'image/jpeg' : 'image/png';
  const dataUrl = canvas.toDataURL(format, 0.88);
  return { key, x: sx, y: sy, width, height, dataUrl, bytes: Buffer.byteLength(dataUrl), format: format === 'image/jpeg' ? 'jpeg' : 'png', source };
}

const artAssets = new Map<string, ArtAsset>();
const report: {
  basic: Record<string, { psd: string; layer: string; mse: number; art: ArtAsset }>;
  advanced: Record<string, { psd: string; layer: string; art: ArtAsset }>;
  cloned: number[];
  warnings: string[];
} = { basic: {}, advanced: {}, cloned: clonePairs.map(([t]) => t), warnings: [] };

// ---------------------------------------------------------------- 基础行动 60–119（+ 120–123）
const basicLayersByPsd = new Map<string, PsdLayer[]>();
for (const [color, psdFile] of Object.entries(BASIC_PSD)) {
  const layers = collectLayers(loadPsd(psdFile)).filter(isBasicArtLayer);
  if (layers.length < 2) throw new Error(`${psdFile} 里只找到 ${layers.length} 个插画层`);
  basicLayersByPsd.set(color, layers);
  console.log(`${psdFile} 插画层: ${layers.map((layer) => `${layer.name}(${layer.left},${layer.top} ${layer.width}x${layer.height}${layer.hidden ? ' hidden' : ''})`).join(', ')}`);
}

for (const record of actions) {
  if (record.tier === 'advanced') continue;
  const number = Number(record.number);
  if (number < 60) continue;
  const layers = basicLayersByPsd.get(record.colorSet);
  if (!layers) {
    report.warnings.push(`${record.number} 找不到颜色 PSD：${record.colorSet}`);
    continue;
  }
  const match = await matchBasicLayer(layers, record.number);
  if (!match) {
    report.warnings.push(`${record.number} 没有成品卡，无法匹配插画层`);
    continue;
  }
  if (match.mse > MATCH_MAX_MSE) report.warnings.push(`${record.number} 插画层匹配误差偏高：${match.mse.toFixed(2)}`);
  const layerIndex = layers.indexOf(match.layer);
  const psdFile = BASIC_PSD[record.colorSet];
  const key = `action-art:layer:${psdFile.replace('.psd', '')}-${layerIndex}`;
  if (!artAssets.has(key)) {
    const source = `${psdFile} / ${match.layer.name}`;
    artAssets.set(key, exportLayer(psdFile, match.layer, key, source));
  }
  const asset = artAssets.get(key)!;
  record.art = { assetId: key, x: asset.x, y: asset.y, width: asset.width, height: asset.height };
  record.notes = `${record.notes ?? ''}；插画改为 ${psdFile} 的完整图层「${match.layer.name}」`;
  report.basic[record.number] = { psd: psdFile, layer: match.layer.name, mse: Number(match.mse.toFixed(2)), art: asset };
  console.log(`base ${record.number} -> ${psdFile} ${match.layer.name} mse=${match.mse.toFixed(2)} ${asset.width}x${asset.height} @${asset.x},${asset.y}`);
}

// ---------------------------------------------------------------- 高级行动 124–137
for (const item of ADVANCED_PSD) {
  const psd = loadPsd(item.psd);
  const allLayers = collectLayers(psd);
  const frameGroup = (psd.children ?? []).find((layer) => (layer as { name?: string }).name === '框') as
    | { children?: unknown[] }
    | undefined;
  if (!frameGroup?.children) throw new Error(`${item.psd} 缺少「框」组`);
  const colorGroups = (frameGroup.children as { name?: string; children?: unknown[] }[]).filter(
    (layer) => layer.children && ['绿', '白', '蓝', '红', '红绿', '蓝绿', '红白', '蓝白'].includes(String(layer.name ?? '')),
  );
  for (const [number, colorSet] of item.cards) {
    const record = actions.find((entry) => entry.number === String(number));
    if (!record) {
      report.warnings.push(`缺少记录 ${number}`);
      continue;
    }
    const groupName = COLOR_GROUP[colorSet];
    const group = colorGroups.find((layer) => layer.name === groupName);
    if (!group?.children) {
      report.warnings.push(`${number} 在 ${item.psd} 找不到颜色组 ${groupName}`);
      continue;
    }
    const layers = collectLayers({ children: group.children } as never).filter(isAdvancedArtLayer);
    if (!layers.length) {
      report.warnings.push(`${number} 的 ${groupName} 组里没有插画层`);
      continue;
    }
    // 用成品卡做 MSE 匹配：同一组里可能还有名字叫「图层 N」的牌框底，不能只按面积取
    const match = await matchBasicLayer(layers, String(number));
    if (!match) {
      report.warnings.push(`${number} 没有成品卡，无法匹配插画层`);
      continue;
    }
    if (match.mse > MATCH_MAX_MSE) report.warnings.push(`${number} 插画层匹配误差偏高：${match.mse.toFixed(2)}`);
    const layer = match.layer;
    const layerIndex = allLayers.findIndex((entry) => entry.name === layer.name && entry.left === layer.left && entry.top === layer.top);
    const key = `action-art:layer:${item.psd.replace('.psd', '')}-${layerIndex}`;
    if (!artAssets.has(key)) {
      const source = `${item.psd} / 框/${groupName} / ${layer.name}`;
      artAssets.set(key, exportLayer(item.psd, layer, key, source));
    }
    const asset = artAssets.get(key)!;
    record.art = { assetId: key, x: asset.x, y: asset.y, width: asset.width, height: asset.height };
    if (record.badge && record.badge.kind === 'none') record.badge = { kind: 'level', level: 2 };
    record.notes = `${record.notes ?? ''}；插画改为 ${item.psd} 的完整图层「${layer.name}」（框/${groupName}）`;
    report.advanced[record.number] = { psd: item.psd, layer: layer.name, art: asset };
    console.log(`adv  ${record.number} -> ${item.psd} 框/${groupName} ${layer.name} ${asset.width}x${asset.height} @${asset.x},${asset.y}`);
  }
}

// ---------------------------------------------------------------- 写回私用数据
const artJson: Record<string, string> = {};
for (const asset of artAssets.values()) artJson[asset.key] = asset.dataUrl;
fs.writeFileSync(ACTIONS_FILE, JSON.stringify(actions, null, 2), 'utf8');
fs.writeFileSync(ART_FILE, JSON.stringify(artJson), 'utf8');

const totalBytes = [...artAssets.values()].reduce((sum, asset) => sum + asset.bytes, 0);
report.warnings.push(...[]);
fs.writeFileSync(
  REPORT_FILE,
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      actions: actions.length,
      basicMatched: Object.keys(report.basic).length,
      advancedMatched: Object.keys(report.advanced).length,
      cloned: report.cloned,
      artAssets: [...artAssets.values()].map(({ dataUrl, ...rest }) => rest),
      artJsonBytes: Buffer.byteLength(JSON.stringify(artJson)),
      artTotalBytes: totalBytes,
      warnings: report.warnings,
      basic: report.basic,
      advanced: report.advanced,
    },
    null,
    2,
  ),
  'utf8',
);

console.log(
  JSON.stringify(
    {
      actions: actions.length,
      basicMatched: Object.keys(report.basic).length,
      advancedMatched: Object.keys(report.advanced).length,
      artAssets: artAssets.size,
      artJsonMB: Number((Buffer.byteLength(JSON.stringify(artJson)) / 1048576).toFixed(2)),
      warnings: report.warnings.length,
      report: REPORT_FILE,
    },
    null,
    2,
  ),
);
for (const warning of report.warnings) console.log('WARN', warning);
