/** 用最终烘焙 PNG 的真实 alpha 像素复核双段共线、圆界、数字与三段解叠。 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ATTACK_ICON, genericAttackLayout } from '../../../src/types/enemy/attack-geometry';
import { attackGlyphCoverageOf, attackGlyphOverlapRatio } from '../../../src/types/enemy/attack-collision';
import { buildEnemyViewModel } from '../../../src/types/enemy/adapter';
import { GHOST } from '../../../src/data/enemies';
import { ICONS } from '../../../src/core/icons';
import { getBakedAsset } from '../../../src/core/baked';
import {
  containRect,
  CUT_RADIUS,
  DESIGN_CENTER,
  isInsideSafeCircle,
  shapeOverlapRatio,
  visibleBoundsOf,
  type Box,
} from '../../../src/core/geometry';
import type { AttackElement, AttackEntry, EnemyRecord } from '../../../src/core/types';

const require = createRequire(import.meta.url);
const { createCanvas, loadImage } = require('@napi-rs/canvas') as typeof import('@napi-rs/canvas');
const ROOT = path.resolve('.');
const ASSETS = path.join(ROOT, 'public/assets');
const OUT = path.join(ROOT, 'docs/00_冲压预览/2026-11-27_双段共线与圆界返修/真实像素验收.json');
const imageCache = new Map<string, any>();
const pointCache = new Map<string, { x: number; y: number }[]>();

async function image(asset: string): Promise<any> {
  if (!imageCache.has(asset)) imageCache.set(asset, await loadImage(path.join(ASSETS, asset)));
  return imageCache.get(asset);
}

async function alphaPoints(asset: string) {
  if (pointCache.has(asset)) return pointCache.get(asset)!;
  const img = await image(asset);
  const canvas = createCanvas(img.width, img.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, img.width, img.height).data;
  const points: { x: number; y: number }[] = [];
  for (let y = 0; y < img.height; y += 1) for (let x = 0; x < img.width; x += 1) {
    if (data[(y * img.width + x) * 4 + 3] > 8) points.push({ x, y });
  }
  pointCache.set(asset, points);
  return points;
}

async function measure(iconId: string, box: Box, value: string | number | undefined) {
  const asset = getBakedAsset(iconId, value == null ? undefined : String(value)) ?? ICONS[iconId].asset;
  const img = await image(asset);
  const points = await alphaPoints(asset);
  const draw = containRect(img, box);
  const mapped = points.map((p) => ({
    x: draw.x + ((p.x + 0.5) / img.width) * draw.width,
    y: draw.y + ((p.y + 0.5) / img.height) * draw.height,
    pixelArea: (draw.width / img.width) * (draw.height / img.height),
  }));
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity, maxDistance = 0;
  for (const p of mapped) {
    left = Math.min(left, p.x); top = Math.min(top, p.y);
    right = Math.max(right, p.x); bottom = Math.max(bottom, p.y);
    // 检查源像素设计矩形的四个角，而不只检查像素中心。
    const px = (draw.width / img.width) / 2;
    const py = (draw.height / img.height) / 2;
    for (const dx of [-px, px]) for (const dy of [-py, py]) {
      maxDistance = Math.max(maxDistance, Math.hypot(p.x + dx - DESIGN_CENTER, p.y + dy - DESIGN_CENTER));
    }
  }
  return {
    center: { x: (left + right) / 2, y: (top + bottom) / 2 },
    gap: CUT_RADIUS - maxDistance,
    points: mapped,
  };
}

let failures = 0;
const results: Record<string, unknown> = {};
function fail(message: string): void {
  failures += 1;
  console.log('  ✗', message);
}

async function check(
  label: string,
  elements: AttackElement[],
  boxes: (Box | undefined)[],
  values: (string | number)[],
  issues: unknown[],
) {
  if (issues.length) fail(`${label}: 存在 LayoutIssue ${JSON.stringify(issues)}`);
  const bounds = elements.map((element, i) => visibleBoundsOf(ATTACK_ICON[element]!, boxes[i]!)!);
  const alpha = await Promise.all(elements.map((element, i) => measure(ATTACK_ICON[element]!, boxes[i]!, values[i])));
  const dx = alpha.length === 2 ? Math.abs(alpha[0].center.x - alpha[1].center.x) : undefined;
  if (dx != null && dx > 0.5) fail(`${label}: 真实 alpha 中心 x 差 ${dx.toFixed(3)} > 0.5`);
  bounds.forEach((b, i) => {
    if (!isInsideSafeCircle(b)) fail(`${label}: 第 ${i + 1} 段凸包越安全圆`);
    if (alpha[i].gap < 0.5) fail(`${label}: 第 ${i + 1} 段真实像素越/贴裁切圆 gap=${alpha[i].gap.toFixed(3)}`);
  });
  let maxOverlap = 0;
  let maxNumberCoverage = 0;
  const parts = elements.map((element, i) => ({
    iconId: ATTACK_ICON[element]!,
    box: boxes[i]!,
    bounds: bounds[i],
    value: values[i],
    protectAllDigits: true,
  }));
  for (let i = 0; i < elements.length; i += 1) for (let j = i + 1; j < elements.length; j += 1) {
    // 主体交叠只记录；真正限制的是逐值数字字形，不再用 20% 外轮廓阈值误杀。
    maxOverlap = Math.max(maxOverlap, shapeOverlapRatio(bounds[i], bounds[j]));
    const ratios = [
      attackGlyphOverlapRatio(parts[i], parts[j]),
      attackGlyphCoverageOf(parts[i], parts[j]),
      attackGlyphCoverageOf(parts[j], parts[i]),
    ];
    maxNumberCoverage = Math.max(maxNumberCoverage, ...ratios);
    if (ratios.some((ratio) => ratio > 0.01001)) {
      fail(`${label}: ${elements[i]}/${elements[j]} 数字字形遮挡 ${(Math.max(...ratios) * 100).toFixed(2)}%`);
    }
  }
  results[label] = {
    elements,
    alphaCenters: alpha.map((a) => a.center),
    alphaCenterXDelta: dx,
    alphaGaps: alpha.map((a) => a.gap),
    hullInsideSafeCircle: bounds.every(isInsideSafeCircle),
    maxOverlap,
    maxNumberCoverage,
    issues,
  };
  console.log(
    `${label}: ${dx == null ? '' : `dx=${dx.toFixed(3)} `}gap=${alpha.map((a) => a.gap.toFixed(2)).join('/')} ` +
    `overlap=${(maxOverlap * 100).toFixed(2)}% number=${(maxNumberCoverage * 100).toFixed(2)}%`,
  );
}

const elements: AttackElement[] = ['physical', 'fire', 'ice', 'coldfire', 'poison', 'mental'];
for (const first of elements) for (const second of elements) {
  const list = [first, second];
  const inputs = list.map((element, i) => ({ element, value: i + 1 }));
  const result = genericAttackLayout(inputs);
  await check(`双段_${first}+${second}`, list, result.boxes, [1, 2], result.issues);
}

const triples: AttackElement[][] = [
  ['physical', 'fire', 'ice'], ['fire', 'coldfire', 'ice'],
  ['fire', 'ice', 'physical'], ['physical', 'physical', 'physical'],
];
for (const list of triples) {
  const result = genericAttackLayout(list.map((element, i) => ({ element, value: i + 1 })));
  await check(`三段_${list.join('+')}`, list, result.boxes, [1, 2, 3], result.issues);
}

const { overrides, slotIcons, decorations, ...rest } = GHOST;
const regressions: { id: string; attacks: AttackEntry[]; abilities?: string[]; defence?: EnemyRecord['defence'] }[] = [
  { id: '13', attacks: [['fire', 1], ['ice', 2]].map(([element, value]) => ({ element: element as AttackElement, value: value as number, abilities: [] })) },
  { id: '18', attacks: [1, 2, 3].map((value) => ({ element: 'physical', value, abilities: [] })) },
  { id: '59', attacks: [['fire', 2], ['ice', 2]].map(([element, value]) => ({ element: element as AttackElement, value: value as number, abilities: [] })), abilities: ['ability.assassinate', 'ability.steal', 'ability.evolve'] },
  { id: '62', attacks: [{ element: 'fire', value: 4, abilities: [] }], abilities: ['ability.incite', 'ability.brutal', 'ability.heavy'] },
  { id: '65', attacks: [3, 4].map((value) => ({ element: 'physical', value, abilities: [] })), abilities: ['ability.steal'], defence: { resistances: ['fire', 'ice', 'physical'], abilities: ['def.barrier'] } },
  { id: '68', attacks: [['fire', 1], ['ice', 2], ['physical', 3]].map(([element, value]) => ({ element: element as AttackElement, value: value as number, abilities: [] })) },
  { id: '75', attacks: [['fire', 2], ['coldfire', 2], ['ice', 2]].map(([element, value]) => ({ element: element as AttackElement, value: value as number, abilities: [] })) },
];
for (const item of regressions) {
  const record: EnemyRecord = {
    ...rest,
    attacks: item.attacks,
    attackAbilities: item.abilities ?? [],
    defence: item.defence ?? { resistances: [], abilities: [] },
  };
  const { vm } = buildEnemyViewModel(record);
  const placements = vm.placements.filter((p) => /^attack\.\d+$/.test(p.key));
  // 65 的既有右侧能力/屏障冲突与左攻击无关，不能借此豁免左攻击检查。
  const issues = (vm.layoutIssues ?? []).filter((issue) => issue.key === 'attack' || issue.key.startsWith('attack.'));
  await check(`签名_${item.id}`, item.attacks.map((a) => a.element), placements, item.attacks.map((a) => a.value), issues);
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ failures, results }, null, 2));
console.log(failures ? `\nFAILURES: ${failures}` : `\n全部通过：${Object.keys(results).length} 组（45 四段特例不在本轮最多三段范围）`);
process.exitCode = failures ? 1 : 0;
