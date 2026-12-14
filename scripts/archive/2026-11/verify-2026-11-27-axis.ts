/**
 * 2026-11-27 续修自检：按真实 PNG alpha 像素验证
 *   - 混合攻击：可见形状重叠、数字保护区被其它攻击覆盖的比例；
 *   - 右侧第 1 项：真实 alpha 像素的可见外接框中心是否 = 230.5；
 *   - 圆内完整与贴边仍然成立。
 *
 * 用法：npx vite-node scripts/archive/2026-11/verify-2026-11-27-axis.ts
 */
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  ATTACK_ICON,
  ATTACK_REFERENCE,
  ATTACK_NUMBER_MAX_OVERLAP,
  genericAttackLayout,
} from '../../../src/types/enemy/attack-geometry';
import { attackGlyphCoverageOf, attackGlyphOverlapRatio } from '../../../src/types/enemy/attack-collision';
import { solveRightAbilityLayout } from '../../../src/types/enemy/ability-geometry';
import {
  boxForVisibleCenter,
  containRect,
  CUT_RADIUS,
  DESIGN_CENTER,
  getIconShape,
  shapeOverlapRatio,
  visibleBoundsOf,
} from '../../../src/core/geometry';
import { ICONS } from '../../../src/core/icons';
import type { AttackElement } from '../../../src/core/types';

const require = createRequire(import.meta.url);
const { createCanvas, loadImage } = require('@napi-rs/canvas') as typeof import('@napi-rs/canvas');

const PROJECT = path.resolve('.');
const cache = new Map<string, { x: number; y: number }[]>();

async function alphaPoints(asset: string): Promise<{ x: number; y: number }[]> {
  const cached = cache.get(asset);
  if (cached) return cached;
  const img = await loadImage(path.join(PROJECT, 'public/assets', asset));
  const canvas = createCanvas(img.width, img.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, img.width, img.height).data;
  const points: { x: number; y: number }[] = [];
  for (let y = 0; y < img.height; y += 1) {
    for (let x = 0; x < img.width; x += 1) {
      if (data[(y * img.width + x) * 4 + 3] > 8) points.push({ x, y });
    }
  }
  cache.set(asset, points);
  return points;
}

let failures = 0;
function fail(message: string): void {
  failures += 1;
  console.log('  ✗', message);
}

/** 某图标真实 alpha 像素在设计画布上的外接框 + 离圆心最远距离。 */
async function alphaVisibleRect(iconId: string, box: { x: number; y: number; width: number; height: number }) {
  const icon = ICONS[iconId];
  const shape = getIconShape(iconId);
  if (!icon || !shape) return undefined;
  const draw = containRect(shape, box);
  const points = await alphaPoints(icon.asset);
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  let maxDistance = 0;
  for (const p of points) {
    const x = draw.x + (p.x / shape.width) * draw.width;
    const y = draw.y + (p.y / shape.height) * draw.height;
    if (x < left) left = x;
    if (y < top) top = y;
    if (x + 1 > right) right = x + 1;
    if (y + 1 > bottom) bottom = y + 1;
    const d = Math.hypot(x - DESIGN_CENTER, y - DESIGN_CENTER);
    if (d > maxDistance) maxDistance = d;
  }
  return {
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
    center: { x: (left + right) / 2, y: (top + bottom) / 2 },
    maxDistance,
  };
}

// 2026-11-28 起主体交叠只作记录；数字判定统一使用真实逐值字形覆盖率。

const MIXED: AttackElement[][] = [
  ['physical', 'fire', 'ice'],
  ['fire', 'physical', 'ice'],
  ['fire', 'ice', 'physical'],
  ['fire', 'coldfire', 'ice'],
  ['physical', 'fire', 'coldfire'],
  ['fire', 'ice'],
  ['ice', 'fire'],
  ['physical', 'fire'],
  ['fire', 'physical'],
];

(async () => {
  console.log('=== 混合攻击：真实 alpha 像素检查 ===');
  for (const elements of MIXED) {
    const inputs = elements.map((element, i) => ({ element, value: (i % 3) + 1 }));
    const result = genericAttackLayout(inputs);
    console.log(`\n-- ${elements.join('+')} issues=${result.issues.length ? JSON.stringify(result.issues) : '无'}`);
    if (result.issues.length) fail('存在 LayoutIssue');
    const boxes = result.boxes.map((b) => b!);
    const bounds = elements.map((element, i) => visibleBoundsOf(ATTACK_ICON[element]!, boxes[i])!);
    const parts = elements.map((element, i) => ({
      iconId: ATTACK_ICON[element]!,
      box: boxes[i],
      bounds: bounds[i],
      value: inputs[i].value,
      protectAllDigits: true,
    }));
    let maxOverlap = 0;
    let maxNumber = 0;
    for (let i = 0; i < elements.length; i += 1) {
      for (let j = i + 1; j < elements.length; j += 1) {
        const hullOverlap = shapeOverlapRatio(bounds[i], bounds[j]);
        maxOverlap = Math.max(maxOverlap, hullOverlap);
        const cij = attackGlyphCoverageOf(parts[j], parts[i]);
        const cji = attackGlyphCoverageOf(parts[i], parts[j]);
        const overlap = attackGlyphOverlapRatio(parts[i], parts[j]);
        maxNumber = Math.max(maxNumber, cij, cji, overlap);
        console.log(
          `  ${elements[i]}/${elements[j]} 凸包 ${(hullOverlap * 100).toFixed(2)}% · 数字被覆盖 ${(cij * 100).toFixed(2)}% / ${(cji * 100).toFixed(2)}%`,
        );
        if (Math.max(cij, cji, overlap) > ATTACK_NUMBER_MAX_OVERLAP + 1e-9) {
          fail(`${elements[i]}/${elements[j]} 数字字形被覆盖超过 1%`);
        }
      }
    }
    const centers = bounds.map((b) => b.center);
    for (let i = 1; i < centers.length; i += 1) {
      if (centers[i].y <= centers[i - 1].y) fail('可见中心顺序不是自上而下');
    }
    console.log(
      `  中心 ${centers.map((c) => `${c.x.toFixed(0)},${c.y.toFixed(0)}`).join(' / ')} · 最大重叠 ${(maxOverlap * 100).toFixed(2)}% · 数字最大覆盖 ${(maxNumber * 100).toFixed(2)}%`,
    );
  }

  console.log('\n=== 右侧第 1 项：真实 alpha 像素中轴检查 ===');
  const ABILITY_CASES: { label: string; icons: string[] }[] = [
    { label: '迅捷×1', icons: ['ability.fast'] },
    { label: '迅捷+残暴', icons: ['ability.fast', 'ability.brutal'] },
    { label: '迅捷+残暴+笨重', icons: ['ability.fast', 'ability.brutal', 'ability.heavy'] },
    { label: '煽动+残暴+笨重', icons: ['ability.incite', 'ability.brutal', 'ability.heavy'] },
    { label: '刺杀+偷窃+进化', icons: ['ability.assassinate', 'ability.steal', 'ability.evolve'] },
    { label: '胆小+迅捷+笨重', icons: ['ability.timid', 'ability.fast', 'ability.heavy'] },
    { label: '吸血+煽动+偷窃', icons: ['ability.vampire', 'ability.incite', 'ability.steal'] },
  ];
  for (const item of ABILITY_CASES) {
    const { placements, issues } = solveRightAbilityLayout(item.icons);
    const middle = placements[0];
    const rect = await alphaVisibleRect(middle.iconId, middle.box);
    console.log(
      `\n-- ${item.label}：angle=${middle.angle}° · 真实像素中心 y=${rect?.center.y.toFixed(2)} · issues=${issues.length ? JSON.stringify(issues) : '无'}`,
    );
    if (issues.length) fail(`${item.label} 有 LayoutIssue`);
    if (Math.abs((rect?.center.y ?? 0) - DESIGN_CENTER) > 0.5) fail(`${item.label} 中轴偏移 >0.5px`);
    for (const p of placements) {
      const r = await alphaVisibleRect(p.iconId, p.box);
      if (!r) continue;
      const gap = CUT_RADIUS - r.maxDistance;
      if (gap < 2 || gap > 4) fail(`${p.iconId} 贴边间隙异常（${gap.toFixed(2)}）`);
    }
  }

  // 单段锚点仍可复现
  const single = genericAttackLayout([{ element: 'physical', value: 1 }]);
  const singleBox = single.boxes[0]!;
  const expected = boxForVisibleCenter(ATTACK_ICON.physical!, ATTACK_REFERENCE.physical[1], { x: 93.5, y: 232.5 })!;
  if (Math.abs(singleBox.x - expected.x) > 1e-9 || Math.abs(singleBox.y - expected.y) > 1e-9) {
    fail('单段物理锚点发生变化');
  }

  console.log(failures ? `\nFAILURES: ${failures}` : '\n全部通过');
  process.exitCode = failures ? 1 : 0;
})();
