/**
 * 左侧攻击统一布局求解器（2026-11-28 全组合治理）。
 *
 * 参考框、可见像素与数字保护区严格分离。1／2／3 段都只有三种稳定结构：
 *   - 单段：左侧中轴；
 *   - 双段：两个实际可见中心严格同 x；
 *   - 混合三段：中左／最左／右下级联；全物理保留已验收物理档位。
 *
 * 自适应只允许整组平移、整组等比缩放，不允许单枚图标独立漂移。数字 0–9
 * 使用 numberUnion 一次性纳入约束；当前值若是多位数，再把实际数字框并入保护区。
 * 所有自动结果必须满足安全圆、区域、顺序、解叠、数字保护及跨组件避障；
 * 找不到可行解时明确返回 LayoutIssue，不能静默输出错误卡面。
 */

import {
  boxForVisibleCenter,
  circleGapOfBounds,
  HUG_GAP_TARGET,
  intersectArea,
  isInsideSafeCircle,
  rectCoveredRatio,
  visibleBoundsOf,
  type Box,
  type Point,
} from '../../core/geometry';
import type { AttackElement } from '../../core/types';
import type { LayoutIssue } from './layout';
import {
  attackGlyphCoverageOf,
  attackGlyphOverlapRatio,
  attackNumberBoundsOf,
  attackNumberCoverageOf,
} from './attack-collision';

/**
 * 召唤攻击按类型换图标：控偶与「自毁」共用同一张图（作者裁定），其余颜色用各自圆形图标。
 * 2026-12-14：这些图标都改成从敌人 token 背面裁出的圆形图（控偶用残骸背面）。
 */
export function attackIconId(attack: { element: AttackElement; summonType?: string }): string | undefined {
  if (attack.element === 'summon') {
    return attack.summonType && attack.summonType !== 'contraption'
      ? `attack.summon.${attack.summonType}`
      : ATTACK_ICON.summon;
  }
  return ATTACK_ICON[attack.element];
}

export const ATTACK_ICON: Partial<Record<AttackElement, string>> = {
  physical: 'attack.physical',
  fire: 'attack.fire',
  ice: 'attack.ice',
  coldfire: 'attack.coldfire',
  poison: 'attack.poison',
  mental: 'attack.mental',
  summon: 'def.contraption',
  vokar: 'attack.vokar',
};

/**
 * 2026-12-15 作者按对比图选定的攻击图标放大倍率（相对当前视觉大小）。
 * 物理攻击保持 100%；瘴气 / 精神 / 沃卡里 +15%；其余非物理攻击 +25%。
 * 这是视觉倍率，布局求解器仍使用原有的参考框。
 */
export const ATTACK_ICON_SCALE_FACTOR: Partial<Record<AttackElement, number>> = {
  fire: 1.25,
  ice: 1.25,
  coldfire: 1.25,
  summon: 1.25,
  poison: 1.15,
  mental: 1.15,
  vokar: 1.15,
};

export interface AttackReferenceSize {
  width: number;
  height: number;
}

export const ATTACK_REFERENCE: Record<string, Record<number, AttackReferenceSize>> = {
  physical: {
    1: { width: 101, height: 123 },
    2: { width: 85, height: 103 },
    3: { width: 80, height: 98 },
    4: { width: 68, height: 84 },
  },
  fire: {
    1: { width: 129, height: 133 },
    2: { width: 127, height: 131 },
    3: { width: 129, height: 133 },
  },
  ice: {
    1: { width: 129, height: 133 },
    2: { width: 127, height: 131 },
    3: { width: 129, height: 133 },
  },
  coldfire: {
    1: { width: 132, height: 137 },
    2: { width: 132, height: 137 },
    3: { width: 132, height: 137 },
  },
  summon: {
    1: { width: 92, height: 94 },
    2: { width: 88, height: 90 },
    3: { width: 82, height: 84 },
  },
  vokar: {
    1: { width: 118, height: 121 },
    2: { width: 104, height: 107 },
    3: { width: 92, height: 95 },
  },
  poison: {
    1: { width: 144, height: 156 },
    2: { width: 144, height: 156 },
    3: { width: 144, height: 156 },
    4: { width: 144, height: 156 },
  },
  mental: {
    1: { width: 136, height: 135 },
    2: { width: 136, height: 135 },
    3: { width: 136, height: 135 },
  },
};

/** 通用混合攻击的可见中心槽位；双段同轴，三段保持作者级联结构。 */
export const MIXED_ATTACK_BASE: Record<number, { x: number[]; y: number[] }> = {
  2: { x: [95.5, 95.5], y: [182, 287] },
  // 全组合比较后的公共三段骨架：与三物理节奏一致，禁止按单个组合改写。
  3: { x: [107, 84, 107], y: [154, 236, 318] },
};

/** 单段、双物理与三物理的已验收可见中心槽位。 */
export const GENERIC_VISIBLE_CENTERS: Record<number, Point[]> = {
  1: [{ x: 93.5, y: 232.5 }],
  2: [
    { x: 95.5, y: 182 },
    { x: 95.5, y: 287 },
  ],
  3: [
    { x: 107.4210526316, y: 154.4210526316 },
    { x: 84.4210526316, y: 236.4210526316 },
    { x: 113.4210526316, y: 318.4210526316 },
  ],
};

/** 数字字形覆盖容差仅吸收采样误差；主体外轮廓交叠不设缩小阈值。 */
export const ATTACK_NUMBER_MAX_OVERLAP = 0.01;
/** 左侧攻击允许区域；圆界另外按真实凸包检查，不能用此矩形代替。 */
export const GENERIC_ATTACK_REGION = { left: 0, top: 85, right: 230.5, bottom: 405 };

export const ATTACK_MIN_GROUP_SCALE = 0.5;
const ATTACK_SCALE_STEP = 0.02;
const GLOBAL_OFFSET_LIMIT = 36;
const GLOBAL_OFFSET_STEP = 3;
const HUG_SLACK_TOLERANCE = HUG_GAP_TARGET * 4;

export interface AttackLayoutInput {
  element: AttackElement;
  value?: number | string;
}

export interface AttackObstacle {
  key: string;
  bounds: NonNullable<ReturnType<typeof visibleBoundsOf>>;
  /** 有原始图标度量时启用真实像素避让；合成测试障碍可只给 bounds。 */
  iconId?: string;
  box?: Box;
  /** 召唤等烘焙障碍的实际数字；名望仍使用 renownDigitRect 的专用数字区。 */
  value?: string | number;
  numbers?: Box[];
}

export interface AttackLayoutOptions {
  obstacles?: AttackObstacle[];
}

export interface GenericAttackResult {
  boxes: (Box | undefined)[];
  issues: LayoutIssue[];
}

interface OffsetOption {
  dx: number;
  dy: number;
  cost: number;
}

const GLOBAL_OFFSETS: OffsetOption[] = (() => {
  const list: OffsetOption[] = [];
  for (let dx = -GLOBAL_OFFSET_LIMIT; dx <= GLOBAL_OFFSET_LIMIT; dx += GLOBAL_OFFSET_STEP) {
    for (let dy = -GLOBAL_OFFSET_LIMIT; dy <= GLOBAL_OFFSET_LIMIT; dy += GLOBAL_OFFSET_STEP) {
      list.push({ dx, dy, cost: (Math.abs(dx) + Math.abs(dy)) / GLOBAL_OFFSET_STEP });
    }
  }
  return list.sort((a, b) => a.cost - b.cost || a.dx - b.dx || a.dy - b.dy);
})();
const ZERO_OFFSET: OffsetOption = { dx: 0, dy: 0, cost: 0 };

type MeasuredBounds = NonNullable<ReturnType<typeof visibleBoundsOf>>;

interface PartCandidate {
  iconId: string;
  box: Box;
  bounds: MeasuredBounds;
  value?: string | number;
  protectAllDigits: boolean;
  number?: Box;
}

interface GroupCandidate {
  parts: PartCandidate[];
  numberCoverage: number;
  right: number;
  hugSlack: number;
}

const stable = (value: number) => Math.round(value * 1e9) / 1e9;

function buildBox(
  attack: AttackLayoutInput,
  count: number,
  center: Point,
  preferredSize?: AttackReferenceSize,
): Box | undefined {
  const iconId = attackIconId(attack);
  const reference = preferredSize ?? ATTACK_REFERENCE[attack.element]?.[count];
  if (!iconId || !reference) return undefined;
  const box = boxForVisibleCenter(iconId, reference, center);
  if (!box) return undefined;
  return { ...box, x: stable(box.x), y: stable(box.y) };
}

/** 单枚仅检查完整外轮廓红圈与数字保护；位置变化由外层统一组变换给出。 */
function buildPart(
  attack: AttackLayoutInput,
  count: number,
  center: Point,
  offset: OffsetOption,
  preferredSize: AttackReferenceSize | undefined,
  obstacles: AttackObstacle[],
  protectAllDigits: boolean,
): PartCandidate | undefined {
  const box = buildBox(
    attack,
    count,
    { x: center.x + offset.dx, y: center.y + offset.dy },
    preferredSize,
  );
  const iconId = attackIconId(attack);
  const bounds = box && iconId ? visibleBoundsOf(iconId, box) : undefined;
  if (!box || !bounds || !iconId || !isInsideSafeCircle(bounds)) return undefined;
  const rect = bounds.rect;
  if (
    rect.x < GENERIC_ATTACK_REGION.left ||
    rect.y < GENERIC_ATTACK_REGION.top ||
    rect.x + rect.width > GENERIC_ATTACK_REGION.right ||
    rect.y + rect.height > GENERIC_ATTACK_REGION.bottom
  ) return undefined;

  // 障碍的主体也允许交叠，但其数字必须完整可读；双向检查防止漏掉任一方。
  const number = attackNumberBoundsOf(iconId, box, attack.value, protectAllDigits);
  const part = { iconId, box, bounds, value: attack.value, protectAllDigits, number };
  for (const obstacle of obstacles) {
    const obstacleTarget = obstacle.iconId && obstacle.box
      ? { iconId: obstacle.iconId, box: obstacle.box, bounds: obstacle.bounds, value: obstacle.value }
      : undefined;
    // 召唤用真实烘焙字形；名望等无普通字形表的组件继续走专用数字矩形。
    const forwardCoverage = obstacleTarget && obstacle.value != null
      ? attackGlyphCoverageOf(part, obstacleTarget)
      : Math.max(0, ...(obstacle.numbers ?? []).map((target) => attackNumberCoverageOf(part, target)));
    if (forwardCoverage > ATTACK_NUMBER_MAX_OVERLAP + 1e-9) return undefined;
    if (obstacleTarget) {
      if (attackGlyphCoverageOf(obstacleTarget, part) > ATTACK_NUMBER_MAX_OVERLAP + 1e-9) return undefined;
    } else if (number && intersectArea(obstacle.bounds.rect, number) > 0 &&
      rectCoveredRatio(obstacle.bounds, number) > ATTACK_NUMBER_MAX_OVERLAP + 1e-9) return undefined;
  }
  return part;
}

/** 只按可见中心排序及数字遮挡筛选，不用完整外轮廓交叠来缩小图标。 */
function evaluateGroup(parts: PartCandidate[]): GroupCandidate | undefined {
  let maxNumberCoverage = 0;
  for (let i = 0; i < parts.length; i += 1) {
    for (let j = i + 1; j < parts.length; j += 1) {
      const a = parts[i];
      const b = parts[j];
      if (b.bounds.center.y <= a.bounds.center.y) return undefined;
      const digitOverlap = attackGlyphOverlapRatio(a, b);
      if (digitOverlap > ATTACK_NUMBER_MAX_OVERLAP + 1e-9) return undefined;
      for (const [target, cover] of [[a, b], [b, a]] as const) {
        if (!target.number || intersectArea(cover.bounds.rect, target.number) <= 0) continue;
        const coverage = attackGlyphCoverageOf(cover, target);
        if (coverage > ATTACK_NUMBER_MAX_OVERLAP + 1e-9) return undefined;
        maxNumberCoverage = Math.max(maxNumberCoverage, coverage, digitOverlap);
      }
    }
  }
  return {
    parts,
    numberCoverage: maxNumberCoverage,
    right: Math.max(...parts.map((part) => part.bounds.rect.x + part.bounds.rect.width)),
    hugSlack: parts.reduce((sum, part) =>
      sum + Math.max(0, circleGapOfBounds(part.bounds) - HUG_SLACK_TOLERANCE), 0),
  };
}

/**
 * 尺寸优先的统一组求解：每个尺度内先找最小整组位移；该尺度完全无解才同步收小。
 * 因而各图标相对槽位永不改变，双段同轴和三级联不会被避障逻辑破坏。
 */
function solveLayout(
  attacks: AttackLayoutInput[],
  base: Point[],
  preferredSizes?: AttackReferenceSize[],
  obstacles: AttackObstacle[] = [],
): GenericAttackResult {
  const count = attacks.length;
  const combination = attacks.map((attack) => attack.element).join('+');
  const normalizedBase = base.map((point) => ({ ...point }));
  if (count === 2) {
    const commonX = (normalizedBase[0].x + normalizedBase[1].x) / 2;
    normalizedBase[0].x = commonX;
    normalizedBase[1].x = commonX;
  }
  const protectAllDigits = !preferredSizes;

  for (let percent = 100; percent >= ATTACK_MIN_GROUP_SCALE * 100; percent -= ATTACK_SCALE_STEP * 100) {
    const scale = percent / 100;
    const sizes = attacks.map((attack, index) => {
      const reference = preferredSizes?.[index] ?? ATTACK_REFERENCE[attack.element]?.[count];
      return reference ? { width: reference.width * scale, height: reference.height * scale } : undefined;
    });
    const buildGroup = (offset: OffsetOption): GroupCandidate | undefined => {
      const parts = attacks.map((attack, index) =>
        buildPart(attack, count, normalizedBase[index], offset, sizes[index], obstacles, protectAllDigits));
      if (parts.some((part) => !part)) return undefined;
      return evaluateGroup(parts as PartCandidate[]);
    };

    // 作者签名或无冲突基线保持原样，避免无意义的布局漂移。
    const original = buildGroup(ZERO_OFFSET);
    if (original) return { boxes: original.parts.map((part) => part.box), issues: [] };

    let best: { candidate: GroupCandidate; offset: OffsetOption; score: number } | undefined;
    for (const offset of GLOBAL_OFFSETS) {
      if (offset.cost === 0) continue;
      const candidate = buildGroup(offset);
      if (!candidate) continue;
      const score = offset.cost + candidate.numberCoverage * 10 + candidate.hugSlack / 12;
      if (!best || score < best.score ||
        (score === best.score && candidate.right < best.candidate.right) ||
        (score === best.score && candidate.right === best.candidate.right &&
          (offset.dx < best.offset.dx || (offset.dx === best.offset.dx && offset.dy < best.offset.dy)))) {
        best = { candidate, offset, score };
      }
    }
    // 当前尺度已有可行解，不再用更小图标换取更少位移。
    if (best) return { boxes: best.candidate.parts.map((part) => part.box), issues: [] };
  }

  const issue: LayoutIssue = {
    key: 'attack',
    reason: `攻击 ${count} 段（${combination}）在统一槽位、整组平移与整组缩放后仍无法满足安全圆、解叠、数字保护或组件避让`,
    combination,
  };
  if (obstacles.length) {
    const safeFallback = solveLayout(attacks, normalizedBase, preferredSizes);
    return { boxes: safeFallback.boxes, issues: [issue] };
  }
  const fallback = normalizedBase.map((center, index) => {
    const reference = preferredSizes?.[index] ?? ATTACK_REFERENCE[attacks[index].element]?.[count];
    const size = reference ? {
      width: reference.width * ATTACK_MIN_GROUP_SCALE,
      height: reference.height * ATTACK_MIN_GROUP_SCALE,
    } : undefined;
    return buildBox(attacks[index], count, center, size);
  });
  return { boxes: fallback, issues: [issue] };
}

/** 未命中作者签名的 1／2／3 段自动布局。 */
export function genericAttackLayout(
  attacks: AttackLayoutInput[],
  options: AttackLayoutOptions = {},
): GenericAttackResult {
  const count = attacks.length;
  const combination = attacks.map((attack) => attack.element).join('+');
  if (!GENERIC_VISIBLE_CENTERS[count]) {
    return {
      boxes: attacks.map(() => undefined),
      issues: [{ key: 'attack', reason: `攻击 ${count} 段通用布局未标定`, combination }],
    };
  }
  const allPhysical = attacks.every((attack) => attack.element === 'physical');
  const base = count === 1 || allPhysical
    ? GENERIC_VISIBLE_CENTERS[count]
    : MIXED_ATTACK_BASE[count].x.map((x, index) => ({ x, y: MIXED_ATTACK_BASE[count].y[index] }));
  return solveLayout(attacks, base, undefined, options.obstacles);
}

/** 作者签名只提供槽位和起始尺寸；安全校正同样整组进行，不允许逐枚漂移。 */
export function fitAttackLayoutToCircle(
  attacks: AttackLayoutInput[],
  preferredBoxes: (Box | undefined)[],
  options: AttackLayoutOptions = {},
): GenericAttackResult {
  const count = attacks.length;
  const combination = attacks.map((attack) => attack.element).join('+');
  if (count < 1 || count > 3 || preferredBoxes.length < count) {
    return {
      boxes: preferredBoxes,
      issues: [{ key: 'attack', reason: `攻击 ${count} 段安全校正不适用`, combination }],
    };
  }

  const centers: Point[] = [];
  const sizes: AttackReferenceSize[] = [];
  for (let index = 0; index < count; index += 1) {
    const box = preferredBoxes[index];
    const iconId = attackIconId(attacks[index]);
    const bounds = box && iconId ? visibleBoundsOf(iconId, box) : undefined;
    if (!box || !bounds) {
      return {
        boxes: preferredBoxes,
        issues: [{ key: `attack.${index}`, iconId, reason: `攻击段 ${index + 1} 缺少安全校正度量`, combination }],
      };
    }
    centers.push(bounds.center);
    sizes.push({ width: box.width, height: box.height });
  }
  return solveLayout(attacks, centers, sizes, options.obstacles);
}
