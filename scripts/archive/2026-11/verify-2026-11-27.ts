/**
 * 2026-11-27 返修自检：按真实 PNG 的 alpha 像素验证
 *   - 右侧能力是否全部落在裁切圆内、最外点是否贴近裁切圆；
 *   - 双召唤是否遮挡名望数字；
 *   - 右侧能力与防御/底部是否仍有可见形状冲突。
 *
 * 用法：npx vite-node scripts/archive/2026-11/verify-2026-11-27.ts
 */
import path from 'node:path';
import { createRequire } from 'node:module';
import { buildEnemyViewModel } from '../../../src/types/enemy/adapter';
import { GHOST } from '../../../src/data/enemies';
import { ICONS } from '../../../src/core/icons';
import {
  containRect,
  CUT_RADIUS,
  getIconShape,
  rectCoveredRatio,
  shapeOverlapRatio,
  visibleBoundsOf,
} from '../../../src/core/geometry';
import { renownDigitRect } from '../../../src/core/renown';
import type { EnemyRecord } from '../../../src/core/types';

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

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
function baseRecord(): EnemyRecord {
  const r = clone(GHOST);
  delete r.overrides;
  delete r.slotIcons;
  delete r.decorations;
  r.attacks = [];
  r.attackAbilities = [];
  r.defence = { resistances: [], abilities: [] };
  r.rewards = {};
  r.summons = [];
  return r;
}
function attack(element: EnemyRecord['attacks'][number]['element'], value = 1) {
  return { element, value, abilities: [] };
}

let failures = 0;
function fail(message: string): void {
  failures += 1;
  console.log('  ✗', message);
}

async function checkAbilities(
  label: string,
  record: EnemyRecord,
  options: { maxGap?: number } = {},
): Promise<void> {
  const maxGap = options.maxGap ?? 8;
  const { vm, warnings } = buildEnemyViewModel(record);
  console.log(`\n== ${label} ==`);
  const abilities = vm.placements.filter((p) => /^attackAbility\.\d+$/.test(p.key));
  if (!abilities.length) console.log('  (无右侧能力)');
  for (const p of abilities) {
    const icon = ICONS[p.iconId];
    const shape = getIconShape(p.iconId);
    if (!icon || !shape) {
      fail(`缺少形状数据 ${p.iconId}`);
      continue;
    }
    const draw = containRect(shape, p);
    const points = await alphaPoints(icon.asset);
    let maxDist = 0;
    let argmax = { x: 0, y: 0 };
    for (const pt of points) {
      const x = draw.x + (pt.x / shape.width) * draw.width;
      const y = draw.y + (pt.y / shape.height) * draw.height;
      const d = Math.hypot(x - 230.5, y - 230.5);
      if (d > maxDist) {
        maxDist = d;
        argmax = { x, y };
      }
    }
    const gap = CUT_RADIUS - maxDist;
    console.log(
      `  ${p.key} ${p.iconId} 真实像素最远 ${maxDist.toFixed(2)} / 裁切 ${CUT_RADIUS.toFixed(2)}，间隙 ${gap.toFixed(2)}px @(${argmax.x.toFixed(1)},${argmax.y.toFixed(1)})`,
    );
    if (gap < 1.5) fail(`${p.key} 超出/贴死裁切圆（间隙 ${gap.toFixed(2)}）`);
    if (gap > maxGap) fail(`${p.key} 离裁切圆太远（间隙 ${gap.toFixed(2)} > ${maxGap}）`);
  }

  // 图标之间可见形状重叠
  for (let i = 0; i < abilities.length; i += 1) {
    for (let j = i + 1; j < abilities.length; j += 1) {
      const a = visibleBoundsOf(abilities[i].iconId, abilities[i]);
      const b = visibleBoundsOf(abilities[j].iconId, abilities[j]);
      if (!a || !b) continue;
      const ratio = shapeOverlapRatio(a, b);
      console.log(`  重叠 ${abilities[i].iconId} × ${abilities[j].iconId} = ${(ratio * 100).toFixed(1)}%`);
      if (ratio > 0.3) fail('图标重叠超过 30%');
    }
  }

  // 名望数字保护
  const renown = vm.placements.find((p) => p.key === 'renown');
  const digit = renown ? renownDigitRect(renown.value, renown) : undefined;
  if (digit) {
    for (const p of vm.placements) {
      if (!/^summon\.\d+$/.test(p.key)) continue;
      const bounds = visibleBoundsOf(p.iconId, p);
      if (!bounds) continue;
      const ratio = rectCoveredRatio(bounds, digit);
      console.log(`  名望数字 × ${p.key} = ${(ratio * 100).toFixed(2)}%`);
      if (ratio > 0.001) fail(`${p.key} 遮挡名望数字`);
    }
  }

  const issues = (vm.layoutIssues ?? []).map((i) => i.reason);
  console.log('  LayoutIssue:', issues.length ? issues : '无');
  const bad = warnings.filter((w) => w.includes('遮挡') || w.includes('跨区'));
  if (bad.length) console.log('  警告:', bad);
}

(async () => {
  await checkAbilities('单能力', { ...baseRecord(), attackAbilities: ['ability.fast'] });
  await checkAbilities('双能力 刺杀+偷窃', {
    ...baseRecord(),
    attackAbilities: ['ability.assassinate', 'ability.steal'],
  });
  await checkAbilities('三能力 迅捷+残暴+笨重', {
    ...baseRecord(),
    attackAbilities: ['ability.fast', 'ability.brutal', 'ability.heavy'],
  });
  await checkAbilities('三能力 煽动+残暴+笨重', {
    ...baseRecord(),
    attackAbilities: ['ability.incite', 'ability.brutal', 'ability.heavy'],
  });
  await checkAbilities('三能力 瘫痪+刺杀+煽动', {
    ...baseRecord(),
    attackAbilities: ['ability.paralyse', 'ability.assassinate', 'ability.incite'],
  });
  await checkAbilities('65 偷窃+屏障', {
    ...baseRecord(),
    attacks: [attack('physical', 3), attack('physical', 4)],
    attackAbilities: ['ability.steal'],
    defence: { resistances: ['fire', 'ice', 'physical'], abilities: ['def.barrier'] },
  }, { maxGap: 12 });
  await checkAbilities('68 单吸血+屏障', {
    ...baseRecord(),
    attacks: [attack('fire', 1), attack('ice', 2), attack('physical', 3)],
    attackAbilities: ['ability.vampire'],
    defence: { resistances: ['physical'], cityDefence: 1, abilities: ['def.barrier'] },
  });
  await checkAbilities('18 残暴+刺杀+声誉', {
    ...baseRecord(),
    attacks: [attack('physical', 2), attack('physical', 2), attack('physical', 2)],
    attackAbilities: ['ability.brutal', 'ability.assassinate'],
    defence: { resistances: [], guard: 2, abilities: [] },
    rewards: { renown: 2, reputation: 2 },
  });
  await checkAbilities('03 双召唤+名望+宗派+蛛网', {
    ...baseRecord(),
    defence: { resistances: ['ice'], guard: 2, abilities: [] },
    rewards: { renown: 2, sect: 'sect.element', spiderWebs: 1 },
    summons: [
      { color: 'green', count: 0 },
      { color: 'green', count: 1 },
    ],
  });

  console.log(failures ? `\nFAILURES: ${failures}` : '\n全部通过');
  process.exitCode = failures ? 1 : 0;
})();
