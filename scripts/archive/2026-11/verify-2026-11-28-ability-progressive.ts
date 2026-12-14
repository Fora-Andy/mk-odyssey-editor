/**
 * 右侧能力全组合（2026-11-28 作者新规则）。
 *
 *   - 求解器矩阵：12 图标 × 1／2／3 项，检查全组同尺度、对称 ±28°、第一项略低于中线、
 *     完整在裁切圆内、相互交叠 ≤3%、安全区遮挡 ≤6%；
 *   - 最终 VM 矩阵：顶部防御 0／1／2／3 × 底部 3 种 × 1／2／3 项，全部经
 *     buildEnemyViewModel() 读取最终生效框，检查同一套规则及实际内容遮挡 ≤10%；
 *   - 作者新规则不再要求 1→2→3 前序尺寸不变（按数量整体缩放），因此不比较前缀；
 *     同一序列的布局与实际防御／奖励无关，必须可重复。
 *
 * 用法：npx vite-node scripts/archive/2026-11/verify-2026-11-28-ability-progressive.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  circleGapOfBounds,
  isInsideSafeCircle,
  shapeCoveredRatio,
  shapeOverlapRatio,
  visibleBoundsOf,
} from '../../../src/core/geometry';
import {
  ABILITY_CONTENT_OCCLUSION,
  ABILITY_PAIR_OVERLAP,
  ABILITY_REFERENCE,
  RIGHT_ABILITY_SAFE_ZONE,
  solveRightAbilityLayout,
  type RightAbilityLayout,
} from '../../../src/types/enemy/ability-geometry';
import { buildEnemyViewModel } from '../../../src/types/enemy/adapter';
import { GHOST } from '../../../src/data/enemies';
import type { EnemyRecord } from '../../../src/core/types';

const OUT = path.resolve('docs/00_冲压预览/2026-11-28_右侧能力续修施工/03_修复后');
fs.mkdirSync(OUT, { recursive: true });
const icons = Object.keys(ABILITY_REFERENCE).filter((id) => id !== 'def.nightChild');

function sequences(length: number): string[][] {
  const result: string[][] = [];
  const walk = (current: string[]) => {
    if (current.length === length) { result.push(current); return; }
    for (const icon of icons) if (!current.includes(icon)) walk([...current, icon]);
  };
  walk([]);
  return result;
}
function signature(layout: RightAbilityLayout): string {
  return JSON.stringify(layout.placements.map((p) => [p.box.x, p.box.y, p.box.width, p.box.height].map((n) => Math.round(n * 1e6) / 1e6)));
}
function scaleOf(iconId: string, width: number): number {
  return width / ABILITY_REFERENCE[iconId].width;
}
function contentOcclusion(bounds: ReturnType<typeof visibleBoundsOf>): number {
  if (!bounds) return 0;
  return Math.max(0, ...RIGHT_ABILITY_SAFE_ZONE.map((obstacle) => shapeCoveredRatio(bounds, obstacle.bounds)));
}

function checkLayout(layout: RightAbilityLayout, combination: string): string[] {
  const reasons: string[] = [];
  if (layout.issues.length) reasons.push(...layout.issues.map((issue) => issue.reason));
  const scales = layout.placements.map((p) => scaleOf(p.iconId, p.box.width));
  for (const scale of scales) {
    if (Math.abs(scale - scales[0]) > 1e-6) reasons.push('同一组图标使用了不同缩放比例');
  }
  if (layout.placements.length === 1) {
    if (layout.placements[0].angle !== 0) reasons.push('单图标未在水平中轴方向');
    if (Math.abs(layout.placements[0].center.y - 230.5) > 0.5) reasons.push('单图标偏离水平中轴');
    if (Math.abs(scales[0] - 1) > 1e-9) reasons.push('单图标未使用原尺寸');
  } else {
    if (scales[0] < 0.55 - 1e-9) reasons.push(`整体尺度过小 ${scales[0]}`);
    const tilt = layout.placements[0].angle;
    if (tilt < -1e-9 || tilt > 22 + 1e-9) reasons.push(`第一项倾斜角越界 ${tilt}`);
    if (layout.placements[0].center.y < 230.5 - 0.5 || layout.placements[0].center.y > 280 + 1e-9) reasons.push('第一项偏离中线附近');
    if (Math.abs(layout.placements[1].angle - tilt - 28) > 1e-6) reasons.push('第二项不对称');
    if (layout.placements.length > 2 && Math.abs(tilt - layout.placements[2].angle - 28) > 1e-6) reasons.push('第三项不对称');
    if (layout.placements[1].center.y <= layout.placements[0].center.y) reasons.push('第二项不在下侧');
    if (layout.placements.length > 2 && layout.placements[2].center.y >= layout.placements[0].center.y) reasons.push('第三项不在上侧');
  }
  const shapes = layout.placements.map((p) => visibleBoundsOf(p.iconId, p.box)!);
  for (let i = 0; i < shapes.length; i += 1) {
    if (!shapes[i] || !isInsideSafeCircle(shapes[i])) reasons.push(`${layout.placements[i].iconId} 越出安全圆`);
    if (shapes[i] && circleGapOfBounds(shapes[i]) > 4 + 1e-6) reasons.push(`${layout.placements[i].iconId} 未贴安全圆`);
    if (contentOcclusion(shapes[i]) > 0.06 + 1e-9) reasons.push(`${layout.placements[i].iconId} 安全区遮挡过多`);
    for (let j = i + 1; j < shapes.length; j += 1) {
      if (shapeOverlapRatio(shapes[i], shapes[j]) > ABILITY_PAIR_OVERLAP + 1e-9) reasons.push(`${layout.placements[i].iconId} 与 ${layout.placements[j].iconId} 相互碰撞`);
    }
  }
  if (reasons.length) reasons.push(`组合 ${combination}`);
  return reasons;
}

const failures: { scenario: string; combination: string; reasons: string[] }[] = [];
const scaleStats = new Map<string, { min: number; max: number; count: number }>();
let checked = 0;
for (const length of [1, 2, 3]) {
  for (const sequence of sequences(length)) {
    const key = sequence.join('+');
    const result = solveRightAbilityLayout(sequence);
    checked += 1;
    const reasons = checkLayout(result, key);
    const scale = result.scale;
    const stat = scaleStats.get(`length${length}`) ?? { min: 1, max: 0, count: 0 };
    stat.min = Math.min(stat.min, scale);
    stat.max = Math.max(stat.max, scale);
    stat.count += 1;
    scaleStats.set(`length${length}`, stat);
    // 同一序列布局必须可重复，且与记录内容无关（缓存不应破坏确定性）。
    const again = solveRightAbilityLayout(sequence);
    if (signature(result) !== signature(again)) reasons.push('同一序列两次求解不一致');
    if (reasons.length) failures.push({ scenario: 'solver', combination: key, reasons: [...new Set(reasons)] });
  }
}
const solverReport = {
  icons,
  checked,
  failures,
  scaleStats: Object.fromEntries(scaleStats),
  limits: { pair: ABILITY_PAIR_OVERLAP, contentOcclusion: ABILITY_CONTENT_OCCLUSION, solverOcclusion: 0.06 },
};
fs.writeFileSync(path.join(OUT, '能力全组合_求解器矩阵.json'), JSON.stringify(solverReport, null, 2));

// ---- 最终 VM 矩阵：顶部防御 × 底部代表场景 × 1／2／3 项 ----
const RESISTS = ['ice', 'fire', 'physical'];
const BOTTOMS: { name: string; apply: (record: EnemyRecord) => void }[] = [
  { name: '无底部', apply: () => {} },
  { name: '负声誉', apply: (record) => { record.rewards = { reputation: -1 }; } },
  {
    name: '名望2＋双召唤',
    apply: (record) => {
      record.rewards = { renown: 2 };
      record.summons = [
        { color: 'green', count: 0 },
        { color: 'blue', count: 1 },
      ];
    },
  },
];
function vmRecord(sequence: string[], resistCount: number, bottom: (typeof BOTTOMS)[number]): EnemyRecord {
  const record: EnemyRecord = {
    ...JSON.parse(JSON.stringify(GHOST)),
    id: 'verify-right-ability',
    number: '—',
    name: 'verify',
    armour: { value: 1, variant: 'none' },
    attacks: [{ element: 'physical', value: 2, abilities: [] }],
    attackAbilities: sequence,
    defence: { resistances: RESISTS.slice(0, resistCount), abilities: [] },
    rewards: {},
    summons: [],
    overrides: undefined,
    art: undefined,
  };
  bottom.apply(record);
  return record;
}
const vmFailures: { scenario: string; combination: string; reasons: string[] }[] = [];
let vmChecked = 0;
let maxScale = 0;
let minScale = 1;
let vmIssues = 0;
for (let resistCount = 0; resistCount <= 3; resistCount += 1) {
  for (const bottom of BOTTOMS) {
    const scenario = `顶防${resistCount}｜${bottom.name}`;
    for (const length of [1, 2, 3]) {
      for (const sequence of sequences(length)) {
        const key = sequence.join('+');
        const { vm } = buildEnemyViewModel(vmRecord(sequence, resistCount, bottom));
        vmChecked += 1;
        const reasons: string[] = [];
        const abilities = vm.placements
          .filter((p) => /^attackAbility\.\d+$/.test(p.key))
          .sort((a, b) => Number(a.key.slice(14)) - Number(b.key.slice(14)));
        if (abilities.length !== length) reasons.push(`最终 VM 能力数量 ${abilities.length} ≠ ${length}`);
        const scales = abilities.map((p) => scaleOf(p.iconId, p.width));
        for (const scale of scales) {
          if (Math.abs(scale - scales[0]) > 1e-6) reasons.push('最终 VM 全组尺度不一致');
        }
        minScale = Math.min(minScale, scales[0]);
        maxScale = Math.max(maxScale, scales[0]);
        const shapes = abilities.map((p) => visibleBoundsOf(p.iconId, p));
        if (shapes.some((shape) => !shape)) reasons.push('缺少可见形状');
        else {
          if (Math.abs(scales[0] - 1) < 1e-9 && abilities.length === 1) {
            if (Math.abs(shapes[0].center.y - 230.5) > 0.5) reasons.push('单图标偏离水平中轴');
          } else {
            if (shapes[0].center.y < 230.5 - 0.5 || shapes[0].center.y > 280 + 1e-9) reasons.push('第一项偏离中线附近');
            if (length > 1 && !(shapes[1].center.y > shapes[0].center.y)) reasons.push('第二项不在下侧');
            if (length > 2 && !(shapes[2].center.y < shapes[0].center.y)) reasons.push('第三项不在上侧');
          }
          for (const shape of shapes) if (!isInsideSafeCircle(shape)) reasons.push('越出安全圆');
          for (let i = 0; i < shapes.length; i += 1) {
            for (let j = i + 1; j < shapes.length; j += 1) {
              if (shapeOverlapRatio(shapes[i], shapes[j]) > ABILITY_PAIR_OVERLAP + 1e-9) reasons.push(`${abilities[i].iconId} 与 ${abilities[j].iconId} 相互碰撞`);
            }
          }
          const crossTargets = vm.placements.filter((p) => /^(?:armour(?:\.second)?|def\.\d+|fakeCity\..+|resist\.\d+|renown|infamy|reputation|sect|web)$/.test(p.key));
          for (const shape of shapes) {
            for (const target of crossTargets) {
              const targetBounds = visibleBoundsOf(target.iconId, target);
              if (targetBounds && shapeCoveredRatio(shape, targetBounds) > ABILITY_CONTENT_OCCLUSION + 1e-9) {
                reasons.push(`被 ${target.key} 遮挡过多`);
              }
            }
          }
        }
        if ((vm.layoutIssues ?? []).length) {
          vmIssues += 1;
          reasons.push(...(vm.layoutIssues ?? []).map((issue) => issue.reason));
        }
        if (reasons.length) vmFailures.push({ scenario, combination: key, reasons: [...new Set(reasons)] });
      }
    }
  }
}
const vmReport = {
  icons,
  scenarios: BOTTOMS.flatMap((bottom) => [0, 1, 2, 3].map((count) => `顶防${count}｜${bottom.name}`)),
  checked: vmChecked,
  failures: vmFailures,
  minScale,
  maxScale,
  layoutIssueRecords: vmIssues,
  limits: { pair: ABILITY_PAIR_OVERLAP, contentOcclusion: ABILITY_CONTENT_OCCLUSION },
};
fs.writeFileSync(path.join(OUT, '能力全组合_最终VM矩阵.json'), JSON.stringify(vmReport, null, 2));

console.log(JSON.stringify({
  solver: { checked, failures: failures.length, firstFailures: failures.slice(0, 6), scaleStats: Object.fromEntries(scaleStats) },
  finalVm: {
    checked: vmChecked,
    failures: vmFailures.length,
    firstFailures: vmFailures.slice(0, 6),
    minScale,
    maxScale,
    layoutIssueRecords: vmIssues,
  },
  output: OUT,
}, null, 2));
process.exitCode = failures.length || vmFailures.length ? 1 : 0;
