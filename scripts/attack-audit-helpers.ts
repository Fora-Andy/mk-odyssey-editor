/** 全组合验证共用的构造与检查；求解器与验收使用同一数字像素度量。 */
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { ATTACK_ICON, ATTACK_REFERENCE, GENERIC_VISIBLE_CENTERS, MIXED_ATTACK_BASE, genericAttackLayout, type AttackObstacle, type GenericAttackResult } from '../src/types/enemy/attack-geometry';
import { attackGlyphCoverageOf, attackGlyphOverlapRatio, attackNumberBoundsOf, attackNumberCoverageOf } from '../src/types/enemy/attack-collision';
import { GHOST } from '../src/data/enemies';
import { getIcon } from '../src/core/icons';
import { isInsideSafeCircle, numberBoundsOf, rectCoveredRatio, visibleBoundsOf, type Point } from '../src/core/geometry';
import { renownDigitRect } from '../src/core/renown';
import type { AttackElement, EnemyRecord } from '../src/core/types';

export const ELEMENTS: AttackElement[] = ['physical', 'fire', 'ice', 'coldfire', 'poison', 'mental'];
export const SUMMON_COUNTS = [0, 1, 2] as const;
export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export function sequences(count: number): AttackElement[][] {
  if (count === 1) return ELEMENTS.map((element) => [element]);
  return sequences(count - 1).flatMap((prefix) => ELEMENTS.map((element) => [...prefix, element]));
}

export function makeRecord(elements: AttackElement[], summons: 0 | 1 | 2, values = [2, 1, 1]): EnemyRecord {
  const record = clone(GHOST);
  delete record.overrides;
  delete record.slotIcons;
  delete record.decorations;
  record.id = `audit-${elements.join('-')}-${summons}`;
  record.name = record.id;
  record.number = record.id;
  record.attacks = elements.map((element, index) => ({ element, value: values[index], abilities: [] }));
  record.attackAbilities = ['ability.fast'];
  record.defence = { resistances: ['ice', 'fire'], abilities: [] };
  record.rewards = { renown: 2 };
  record.summons = Array.from({ length: summons }, () => ({ color: 'green' as const, count: 0 as const }));
  return record;
}

export function makeObstacles(summons: 0 | 1 | 2): AttackObstacle[] {
  const { vm } = buildEnemyViewModel(makeRecord(['physical'], summons));
  return vm.placements.flatMap((placement) => {
    if (!/^(summon\.\d+|renown|infamy)$/.test(placement.key)) return [];
    const bounds = visibleBoundsOf(placement.iconId, placement);
    if (!bounds) return [];
    const digit = placement.key === 'renown' || placement.key === 'infamy'
      ? renownDigitRect(placement.value, placement)
      : numberBoundsOf(placement.iconId, placement, placement.value ?? getIcon(placement.iconId)?.bakedValue);
    return [{
      key: placement.key,
      iconId: placement.iconId,
      box: placement,
      bounds,
      value: /^summon\.\d+$/.test(placement.key) ? getIcon(placement.iconId)?.bakedValue : undefined,
      numbers: digit ? [digit] : [],
    }];
  });
}

export function expectedBase(elements: AttackElement[]): Point[] {
  if (elements.length === 1 || elements.every((element) => element === 'physical')) {
    return GENERIC_VISIBLE_CENTERS[elements.length].map((point) => ({ ...point }));
  }
  const base = MIXED_ATTACK_BASE[elements.length];
  const points = base.x.map((x, index) => ({ x, y: base.y[index] }));
  if (elements.length === 2) {
    const x = (points[0].x + points[1].x) / 2;
    points[0].x = x;
    points[1].x = x;
  }
  return points;
}

export interface AuditResult {
  errors: string[];
  scale: number;
  maxNumberCoverage: number;
  minCircleGap: number;
  centers: Point[];
}

export function auditLayout(
  elements: AttackElement[],
  result: GenericAttackResult,
  obstacles: AttackObstacle[],
): AuditResult {
  const errors: string[] = [];
  let maxNumberCoverage = 0;
  const inputs = elements.map((element, index) => ({ element, value: [2, 1, 1][index] }));
  if (result.issues.length) errors.push(...result.issues.map((issue) => issue.reason));
  const parts = result.boxes.map((box, index) => {
    const iconId = ATTACK_ICON[elements[index]]!;
    if (!box) { errors.push(`缺少 ${index + 1} 号框`); return undefined; }
    const bounds = visibleBoundsOf(iconId, box);
    if (!bounds) { errors.push(`缺少 ${iconId} 外轮廓`); return undefined; }
    if (!isInsideSafeCircle(bounds)) errors.push(`${index + 1} 号完整外轮廓越过安全圆`);
    return { iconId, box, bounds, value: inputs[index].value, protectAllDigits: true,
      number: attackNumberBoundsOf(iconId, box, inputs[index].value, true) };
  });
  const scales = result.boxes.map((box, index) => (box?.width ?? 0) / ATTACK_REFERENCE[elements[index]][elements.length].width);
  if (Math.max(...scales) - Math.min(...scales) > 1e-7) errors.push('图标没有整组等比缩放');
  const centers = parts.map((part) => part?.bounds.center ?? { x: 0, y: 0 });
  const base = expectedBase(elements);
  const deltas = centers.map((center, index) => ({ x: center.x - base[index].x, y: center.y - base[index].y }));
  if (deltas.some((delta) => Math.abs(delta.x - deltas[0].x) > 0.001 || Math.abs(delta.y - deltas[0].y) > 0.001)) {
    errors.push('存在单枚独立漂移，不是整组平移');
  }
  if (elements.length === 2 && Math.abs(centers[0].x - centers[1].x) > 0.001) errors.push('双段可见中心未同轴');
  for (let i = 1; i < centers.length; i++) if (centers[i].y <= centers[i - 1].y) errors.push('攻击顺序发生变化');

  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const a = parts[i];
    const b = parts[j];
    if (!a || !b) continue;
    const overlap = attackGlyphOverlapRatio(a, b);
    const forward = attackGlyphCoverageOf(a, b);
    const backward = attackGlyphCoverageOf(b, a);
    maxNumberCoverage = Math.max(maxNumberCoverage, overlap, forward, backward);
    if (overlap > 0.01001) errors.push(`${i + 1}/${j + 1} 数字字形互压 ${(overlap * 100).toFixed(2)}%`);
    if (forward > 0.01001) errors.push(`${i + 1} 图标遮住 ${j + 1} 数字 ${(forward * 100).toFixed(2)}%`);
    if (backward > 0.01001) errors.push(`${j + 1} 图标遮住 ${i + 1} 数字 ${(backward * 100).toFixed(2)}%`);
  }
  for (const [index, part] of parts.entries()) {
    if (!part) continue;
    for (const obstacle of obstacles) {
      const obstacleTarget = obstacle.iconId && obstacle.box
        ? { iconId: obstacle.iconId, box: obstacle.box, bounds: obstacle.bounds, value: obstacle.value }
        : undefined;
      const forwardCoverage = obstacleTarget && obstacle.value != null
        ? attackGlyphCoverageOf(part, obstacleTarget)
        : Math.max(0, ...(obstacle.numbers ?? []).map((digit) => attackNumberCoverageOf(part, digit)));
      maxNumberCoverage = Math.max(maxNumberCoverage, forwardCoverage);
      if (forwardCoverage > 0.01001) errors.push(`${index + 1} 图标遮住 ${obstacle.key} 数字 ${(forwardCoverage * 100).toFixed(2)}%`);
      const coverage = obstacleTarget
        ? attackGlyphCoverageOf(obstacleTarget, part)
        : part.number ? rectCoveredRatio(obstacle.bounds, part.number) : 0;
      maxNumberCoverage = Math.max(maxNumberCoverage, coverage);
      if (coverage > 0.01001) errors.push(`${obstacle.key} 遮住 ${index + 1} 数字 ${(coverage * 100).toFixed(2)}%`);
    }
  }
  return {
    errors,
    scale: Math.min(...scales),
    maxNumberCoverage,
    minCircleGap: Math.min(...parts.map((part) => part ? 190.3 - Math.max(...part.bounds.hull.map((point) => Math.hypot(point.x - 230.5, point.y - 230.5))) : -Infinity)),
    centers,
  };
}

export function solveForAudit(elements: AttackElement[], obstacles: AttackObstacle[]) {
  return genericAttackLayout(elements.map((element, index) => ({ element, value: [2, 1, 1][index] })), { obstacles });
}
