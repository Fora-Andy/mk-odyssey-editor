/**
 * 右侧全局攻击能力（2026-11-28 作者新规则）。
 *
 * 作者 2026-11-28 反馈：
 *   - 不再逐个图标缩放，三项必须使用**同一个缩放比例**（按数量整体放大/缩小）；
 *   - 第一项位置固定在穿过圆心的水平线附近（可略低于中线），第 2／3 项以**相同绝对夹角**
 *     对称放在第一项下／上；
 *   - 先预留右上（2～3 个防御）和右下（声誉／蛛网）区域，剩余右侧区域为安全区；
 *     图标尽量在安全区内，允许边缘被预留内容遮住一点点；
 *   - 图标尽量大（印刷 token 很小，缩得太小会糊）。
 *
 * 实现：固定安全区 + 倾斜的对称三槽模板。角度：
 *   φ（第一项倾斜，0…22°，略低于中线）、φ+28°（第二项下）、φ−28°（第三项上）。
 * 每个图标序列搜索一组 (scale, φ)，使三项同尺度、完整在裁切圆内、相互重叠 ≤3%，
 * 与固定安全区预留内容的遮挡 ≤6% 的面积；取最大尺度。
 * 单图标仍按“右侧正中心、原尺寸”放置；两项/三项按作者要求整体缩放。
 */

import {
  circleGap,
  circleGapOfBounds,
  DESIGN_CENTER,
  isInsideSafeCircle,
  shapeCoveredRatio,
  shapeOverlapRatio,
  solveCircleHug,
  visibleBoundsOf,
  type Box,
  type Point,
  type VisibleBounds,
} from '../../core/geometry';
import type { LayoutIssue } from './layout';

export type RightAbilitySlot = 'middle' | 'bottom' | 'top';
/**
 * 能力图标按“选择顺序”固定槽位，从 2026-12-11 起恢复作者原规则：
 * 第 1 项在 middle（中）、第 2 项在 bottom（中偏下）、第 3 项在 top（中偏上）。
 *
 * 2 项单独按 middle/bottom 两槽求解（按 2 项空间放大），不再套 3 项模板；
 * 3 项按 middle/bottom/top 三槽求解。2026-12-10 曾把顺序改成 top→middle→bottom、
 * 并用“虚拟第 3 项”让 2 项复用 3 项尺度，实测 2 项图标偏小、中间偏下，已撤销。
 */
export const RIGHT_ABILITY_SLOT_ORDER: RightAbilitySlot[] = ['middle', 'bottom', 'top'];

/** 第 2／3 项相对第一项的对称夹角（作者：“两个 ± 且绝对值相同”）。 */
export const RIGHT_ABILITY_HALF_ANGLE = 28;
/** 三个槽的角度基准：top/middle/bottom = tilt-28 / tilt / tilt+28。 */
export const RIGHT_ABILITY_TILT_DEFAULT = 8;
/** 兼容导出：默认倾斜下的三槽角度（0=右、正=下、负=上）。 */
export const RIGHT_ABILITY_ANGLES: Record<RightAbilitySlot, number> = {
  top: RIGHT_ABILITY_TILT_DEFAULT - RIGHT_ABILITY_HALF_ANGLE,
  middle: RIGHT_ABILITY_TILT_DEFAULT,
  bottom: RIGHT_ABILITY_TILT_DEFAULT + RIGHT_ABILITY_HALF_ANGLE,
};

export function rightAbilityAngle(slot: RightAbilitySlot, tilt: number): number {
  if (slot === 'top') return tilt - RIGHT_ABILITY_HALF_ANGLE;
  if (slot === 'bottom') return tilt + RIGHT_ABILITY_HALF_ANGLE;
  return tilt;
}

export const MIDDLE_AXIS_TOLERANCE = 0.5;
/** 1／2／3 项的参考整体缩放；实际值由每个图标序列的安全区搜索决定。 */
export const ABILITY_COUNT_SCALE: Record<number, number> = { 1: 1, 2: 0.92, 3: 0.85 };
/** 项与项之间允许的真实可见凸包重叠（软阴影／抗锯齿）。 */
export const ABILITY_PAIR_OVERLAP = 0.03;
/** 旧的最小面积跨区阈值；最终审计已改为“能力自身被遮挡比例”。 */
export const ABILITY_CROSS_REGION_OVERLAP = 0.03;
/** 最终画面里能力自身被护甲／防御／奖励遮住的上限（作者允许边缘被遮一点点）。 */
export const ABILITY_CONTENT_OCCLUSION = 0.1;
/** 求解器内部安全区预算：比最终审计更严，给实际内容留余量。 */
const SAFE_ZONE_OCCLUSION = 0.06;
/** 三项最大搜索尺度；最小尺度由作者“图标不能太小”决定。 */
export const RIGHT_ABILITY_MIN_SCALE = 0.55;
const SCALE_STEP = 0.01;
const TILT_MIN = 0;
const TILT_MAX = 22;

export const ABILITY_REFERENCE: Record<string, { width: number; height: number }> = {
  'ability.fast': { width: 100, height: 103 },
  'ability.brutal': { width: 118, height: 118 },
  'ability.assassinate': { width: 87, height: 93 },
  'ability.timid': { width: 119, height: 103 },
  'ability.poison': { width: 63, height: 99 },
  'ability.paralyse': { width: 95, height: 115 },
  'ability.evolve': { width: 86, height: 86 },
  'ability.vampire': { width: 69, height: 113 },
  'ability.steal': { width: 96, height: 96 },
  'ability.incite': { width: 92, height: 80 },
  'ability.heavy': { width: 95, height: 96 },
  'def.barrier': { width: 102, height: 98 },
  'def.nightChild': { width: 59, height: 59 },
};

export interface AbilityObstacle {
  key: string;
  bounds: VisibleBounds;
}

export interface RightAbilityOptions {
  /** 兼容旧调用；新标准布局使用固定安全区，不再按实际障碍逐个避让。 */
  obstacles?: AbilityObstacle[];
}

/** 最终生效（override 之后）的右侧能力框；索引即 0=中、1=下、2=上。 */
export interface RightAbilityFrame {
  key: string;
  iconId: string;
  index: number;
  box: Box;
}

export interface RightAbilityAuditOptions {
  obstacles?: AbilityObstacle[];
  /** 相互可见形状重叠上限；默认 3%。 */
  pairLimit?: number;
  /** 能力自身被跨区内容遮住的比例上限；默认 10%。 */
  occlusionLimit?: number;
  combination?: string;
}

export interface RightAbilityPlacement {
  iconId: string;
  slot: RightAbilitySlot | 'fan';
  index: number;
  box: Box;
  angle: number;
  center: Point;
  gap: number;
  impossible?: boolean;
  /** standard=作者固定对称模板；fan=超过三项的兜底；fallback=无解兜底。 */
  mode?: 'standard' | 'fan' | 'fallback';
}

export interface RightAbilityLayout {
  placements: RightAbilityPlacement[];
  issues: LayoutIssue[];
  scale: number;
}

/**
 * 固定安全区预留内容（作者：假设右上 2～3 个防御、右下声誉／蛛网已占位）。
 * 与实际记录无关，保证同一图标组合在所有卡面得到同一布局。
 */
const SAFE_ZONE_BOXES: { key: string; iconId: string; box: Box }[] = [
  { key: 'armour', iconId: 'armour', box: { x: 166, y: 39, width: 123, height: 118 } },
  // 右防 3 枚（三角簇）
  { key: 'resist.ice.3', iconId: 'resist.ice', box: { x: 268, y: 54, width: 77, height: 73 } },
  { key: 'resist.fire.3', iconId: 'resist.fire', box: { x: 251, y: 84, width: 69, height: 63 } },
  { key: 'resist.physical.3', iconId: 'resist.physical', box: { x: 291, y: 87, width: 63, height: 62 } },
  // 右防 2 枚：第二枚使用更大的 91×87 槽，是更靠右／更靠下的最坏情况
  { key: 'resist.ice.2', iconId: 'resist.ice', box: { x: 248, y: 64, width: 82, height: 75 } },
  { key: 'resist.physical.2', iconId: 'resist.physical', box: { x: 277, y: 79, width: 91, height: 87 } },
  { key: 'resist.fire.2', iconId: 'resist.fire', box: { x: 277, y: 79, width: 91, height: 87 } },
  { key: 'def.guard.2', iconId: 'def.guard', box: { x: 277, y: 79, width: 91, height: 87 } },
  // 底部：名望／声誉／派系／蛛网／双召唤（声誉同时保留模板槽和已登记组合槽，
  // 负声誉模板槽 (257,310) 比 (249,305) 更低更右，是更坏情况）
  { key: 'renown', iconId: 'reward.renown', box: { x: 169, y: 310, width: 119, height: 122 } },
  { key: 'reputation.template', iconId: 'reward.reputation.-1', box: { x: 268.8737, y: 318.9053, width: 70.2526, height: 77.1894 } },
  { key: 'reputation.+1', iconId: 'reward.reputation.1', box: { x: 259.8842, y: 315.8842, width: 73.221, height: 74.2105 } },
  { key: 'reputation.-1', iconId: 'reward.reputation.-1', box: { x: 260.8737, y: 313.9053, width: 70.2526, height: 77.1894 } },
  { key: 'reputation.+1.template', iconId: 'reward.reputation.1', box: { x: 267.8842, y: 320.8842, width: 73.221, height: 74.2105 } },
  { key: 'sect', iconId: 'sect.element', box: { x: 234, y: 285, width: 112, height: 112 } },
  { key: 'web', iconId: 'web', box: { x: 256, y: 345, width: 70, height: 69 } },
  { key: 'summon.0', iconId: 'summon.token.green.0', box: { x: 135, y: 309, width: 57, height: 49 } },
  { key: 'summon.1', iconId: 'summon.token.blue.1', box: { x: 135, y: 354, width: 57, height: 50 } },
];

/** 固定安全区（求解器与最终审计共用）。缺素材时跳过该项。 */
export const RIGHT_ABILITY_SAFE_ZONE: AbilityObstacle[] = SAFE_ZONE_BOXES.flatMap((item) => {
  const bounds = visibleBoundsOf(item.iconId, item.box);
  return bounds ? [{ key: item.key, bounds }] : [];
});

function contentOcclusion(shape: VisibleBounds, obstacles: AbilityObstacle[]): number {
  let max = 0;
  for (const obstacle of obstacles) {
    max = Math.max(max, shapeCoveredRatio(shape, obstacle.bounds));
  }
  return max;
}

/**
 * 最终生效框的统一终审（2026-11-28 WP1，2026-11-28 作者新规则更新）。
 *
 * 自动模式的最终框由标准模板产生；手工模式可能来自 overrides。两者都必须复检：
 *   - 完整可见轮廓在裁切红圈内；
 *   - 第 1 项在中线附近（单图标严格 y=230.5；多图标允许略低于中线）；
 *   - 第 2 项在下、第 3 项在上；
 *   - 项与项真实可见凸包重叠 ≤3%；
 *   - 能力自身被护甲／防御／奖励遮住 ≤10%（作者允许边缘被遮一点点）。
 */
export function auditRightAbilityFrames(
  frames: RightAbilityFrame[],
  options: RightAbilityAuditOptions = {},
): LayoutIssue[] {
  const sorted = [...frames].sort((a, b) => a.index - b.index);
  const combination = options.combination ?? sorted.map((frame) => frame.iconId).join('+');
  const pairLimit = options.pairLimit ?? ABILITY_PAIR_OVERLAP;
  const occlusionLimit = options.occlusionLimit ?? ABILITY_CONTENT_OCCLUSION;
  const issues: LayoutIssue[] = [];
  const shapes = new Map<number, VisibleBounds>();

  for (const frame of sorted) {
    const bounds = visibleBoundsOf(frame.iconId, frame.box);
    if (!bounds) {
      issues.push({
        key: frame.key,
        iconId: frame.iconId,
        reason: `右侧能力 ${frame.iconId} 缺少可见形状，无法终审`,
        combination,
      });
      continue;
    }
    shapes.set(frame.index, bounds);
    const gap = circleGapOfBounds(bounds);
    if (gap < -1e-6) {
      issues.push({
        key: frame.key,
        iconId: frame.iconId,
        reason: `右侧能力 ${frame.iconId} 越出裁切红圈（最外点超出 ${(-gap).toFixed(1)}px）`,
        combination,
      });
    }
  }

  const middle = shapes.get(0);
  if (middle) {
    const single = sorted.length === 1;
    if (single && Math.abs(middle.center.y - DESIGN_CENTER) > MIDDLE_AXIS_TOLERANCE) {
      issues.push({
        key: 'attackAbility',
        reason: `单项右侧能力偏离水平中轴（可见中心 y=${middle.center.y.toFixed(2)}）`,
        combination,
      });
    } else if (!single && (middle.center.y < DESIGN_CENTER - MIDDLE_AXIS_TOLERANCE || middle.center.y > DESIGN_CENTER + 50)) {
      issues.push({
        key: 'attackAbility',
        reason: `第一项偏离水平中线（可见中心 y=${middle.center.y.toFixed(2)}，期望 230.5…280）`,
        combination,
      });
    }
  }
  // 2026-12-11：恢复作者顺序——第 1 项 middle、第 2 项 bottom（下）、第 3 项 top（上）。
  const bottom = shapes.get(1);
  const top = shapes.get(2);
  if (middle && bottom && !(bottom.center.y > middle.center.y)) {
    issues.push({
      key: 'attackAbility',
      reason: `槽位次序异常（期望 下>中>上）：${[0, 1, 2].map((i) => shapes.get(i)?.center.y.toFixed(0) ?? '—').join('/')}`,
      combination,
    });
  }
  if (middle && top && !(top.center.y < middle.center.y)) {
    issues.push({
      key: 'attackAbility',
      reason: `槽位次序异常（期望 下>中>上）：${[0, 1, 2].map((i) => shapes.get(i)?.center.y.toFixed(0) ?? '—').join('/')}`,
      combination,
    });
  }

  for (let i = 0; i < sorted.length; i += 1) {
    const a = sorted[i];
    const boundsA = shapes.get(a.index);
    if (!boundsA) continue;
    for (let j = i + 1; j < sorted.length; j += 1) {
      const b = sorted[j];
      const boundsB = shapes.get(b.index);
      if (!boundsB) continue;
      const overlap = shapeOverlapRatio(boundsA, boundsB);
      if (overlap <= pairLimit + 1e-9) continue;
      issues.push({
        key: a.key,
        iconId: a.iconId,
        reason: `右侧能力 ${a.iconId} 与 ${b.iconId} 可见形状重叠过多（${(overlap * 100).toFixed(2)}% > ${(pairLimit * 100).toFixed(0)}%）`,
        combination,
      });
    }
    const occlusion = contentOcclusion(boundsA, options.obstacles ?? []);
    if (occlusion > occlusionLimit + 1e-9) {
      const worst = (options.obstacles ?? [])
        .map((obstacle) => ({ key: obstacle.key, value: shapeCoveredRatio(boundsA, obstacle.bounds) }))
        .sort((x, y) => y.value - x.value)[0];
      issues.push({
        key: a.key,
        iconId: a.iconId,
        reason: `右侧能力 ${a.iconId} 被 ${worst?.key ?? '预留内容'} 遮挡过多（${(occlusion * 100).toFixed(1)}% > ${(occlusionLimit * 100).toFixed(0)}%）`,
        combination,
      });
    }
  }

  return issues;
}

function makeBasePlacement(
  iconId: string,
  index: number,
  slot: RightAbilitySlot,
  scale: number,
  angle: number,
  mode: RightAbilityPlacement['mode'],
): RightAbilityPlacement | undefined {
  const reference = ABILITY_REFERENCE[iconId];
  if (!reference) return undefined;
  const result = solveCircleHug(iconId, {
    width: reference.width * scale,
    height: reference.height * scale,
  }, angle);
  if (!result || 'impossible' in result) return undefined;
  const bounds = visibleBoundsOf(iconId, result.box);
  if (!bounds) return undefined;
  return {
    iconId,
    slot,
    index,
    box: result.box,
    angle,
    center: bounds.center,
    gap: circleGap(iconId, result.box) ?? 0,
    mode,
  };
}

interface StandardSolution {
  placements: RightAbilityPlacement[];
  scale: number;
  tilt: number;
  occlusion: number;
}

/** 2 项与 3 项各自独立求解；2 项只占 middle/bottom 两槽，不套 3 项尺度。 */

/** 固定安全区 + 对称角搜索：取最大整体尺度，再取遮挡最小、倾斜最接近默认值的一组。 */
function solveStandardGroup(icons: string[]): StandardSolution | undefined {
  const count = icons.length;
  if (count === 0) return { placements: [], scale: 1, tilt: 0, occlusion: 0 };
  if (count === 1) {
    const single = makeBasePlacement(icons[0], 0, 'middle', 1, 0, 'standard');
    if (!single) return undefined;
    const bounds = visibleBoundsOf(single.iconId, single.box);
    return {
      placements: [single],
      scale: 1,
      tilt: 0,
      occlusion: bounds ? contentOcclusion(bounds, RIGHT_ABILITY_SAFE_ZONE) : 0,
    };
  }

  const slots: RightAbilitySlot[] = RIGHT_ABILITY_SLOT_ORDER.slice(0, count);
  for (let scale = 1; scale >= RIGHT_ABILITY_MIN_SCALE - 1e-9; scale -= SCALE_STEP) {
    let best: StandardSolution | undefined;
    for (let tilt = TILT_MIN; tilt <= TILT_MAX; tilt += 1) {
      const angles = slots.map((slot) => rightAbilityAngle(slot, tilt));
      const placements = icons.map((iconId, index) => makeBasePlacement(
        iconId,
        index,
        slots[index],
        scale,
        angles[index],
        'standard',
      ));
      if (placements.some((placement) => !placement)) continue;
      const list = placements as RightAbilityPlacement[];
      const shapes = list.map((placement) => visibleBoundsOf(placement.iconId, placement.box)!);
      if (shapes.some((shape) => !isInsideSafeCircle(shape))) continue;
      let pair = 0;
      for (let i = 0; i < list.length; i += 1) {
        for (let j = i + 1; j < list.length; j += 1) {
          pair = Math.max(pair, shapeOverlapRatio(shapes[i], shapes[j]));
        }
      }
      if (pair > ABILITY_PAIR_OVERLAP + 1e-9) continue;
      const occlusion = Math.max(...shapes.map((shape) => contentOcclusion(shape, RIGHT_ABILITY_SAFE_ZONE)));
      if (occlusion > SAFE_ZONE_OCCLUSION + 1e-9) continue;
      if (!best
        || occlusion < best.occlusion - 1e-9
        || (Math.abs(occlusion - best.occlusion) <= 1e-9
          && Math.abs(tilt - RIGHT_ABILITY_TILT_DEFAULT) < Math.abs(best.tilt - RIGHT_ABILITY_TILT_DEFAULT))) {
        best = { placements: list, scale, tilt, occlusion };
      }
    }
    if (best) return best;
  }
  return undefined;
}

const CACHE = new Map<string, RightAbilityLayout>();
const cloneLayout = (layout: RightAbilityLayout): RightAbilityLayout => ({
  ...layout,
  placements: layout.placements.map((placement) => ({ ...placement, box: { ...placement.box }, center: { ...placement.center } })),
  issues: layout.issues.map((issue) => ({ ...issue })),
});

/** 无解时的最小重叠兜底：保留最大尺度，按真实可见重叠选最小冲突。 */
function bestEffortGroup(icons: string[]): RightAbilityLayout {
  const issues: LayoutIssue[] = [];
  const combination = icons.join('+');
  let best: StandardSolution | undefined;
  let bestViolation = Infinity;
  for (let scale = 1; scale >= RIGHT_ABILITY_MIN_SCALE - 1e-9; scale -= 0.02) {
    for (let tilt = TILT_MIN; tilt <= TILT_MAX; tilt += 2) {
      const slots: RightAbilitySlot[] = RIGHT_ABILITY_SLOT_ORDER.slice(0, Math.min(3, icons.length));
      const angles = slots.map((slot) => rightAbilityAngle(slot, tilt));
      const placements = icons.slice(0, 3).map((iconId, index) => makeBasePlacement(iconId, index, slots[index], scale, angles[index], 'fallback'));
      if (placements.some((placement) => !placement)) continue;
      const list = placements as RightAbilityPlacement[];
      const shapes = list.map((placement) => visibleBoundsOf(placement.iconId, placement.box)!);
      let pair = 0;
      for (let i = 0; i < list.length; i += 1) {
        for (let j = i + 1; j < list.length; j += 1) pair = Math.max(pair, shapeOverlapRatio(shapes[i], shapes[j]));
      }
      const occlusion = Math.max(...shapes.map((shape) => contentOcclusion(shape, RIGHT_ABILITY_SAFE_ZONE)));
      const violation = Math.max(pair - ABILITY_PAIR_OVERLAP, occlusion - SAFE_ZONE_OCCLUSION, 0);
      if (violation < bestViolation - 1e-9) {
        bestViolation = violation;
        best = { placements: list, scale, tilt, occlusion };
      }
    }
  }
  if (!best) {
    return {
      placements: icons.map((iconId, index) => {
        const fallback = makeBasePlacement(iconId, index, RIGHT_ABILITY_SLOT_ORDER[index], 1, 0, 'fallback');
        return fallback ?? {
          iconId,
          slot: RIGHT_ABILITY_SLOT_ORDER[index],
          index,
          box: { x: DESIGN_CENTER + 50, y: DESIGN_CENTER - 40, width: 80, height: 80 },
          angle: 0,
          center: { x: DESIGN_CENTER + 80, y: DESIGN_CENTER },
          gap: 0,
          impossible: true,
          mode: 'fallback' as const,
        };
      }),
      issues: [{
        key: 'attackAbility',
        reason: '右侧能力在 55% 尺度下限内无可行布局，需手工布局',
        combination,
      }],
      scale: RIGHT_ABILITY_MIN_SCALE,
    };
  }
  issues.push({
    key: 'attackAbility',
    reason: `右侧能力在 55% 尺度下限内无完全可行布局，已使用最小重叠兜底（超出约 ${(bestViolation * 100).toFixed(1)}%），需人工确认`,
    combination,
  });
  issues.push(...auditRightAbilityFrames(best.placements.map((placement) => ({
    key: `attackAbility.${placement.index}`,
    iconId: placement.iconId,
    index: placement.index,
    box: placement.box,
  })), { obstacles: RIGHT_ABILITY_SAFE_ZONE, combination }));
  return { placements: best.placements, issues, scale: best.scale };
}

/**
 * 右侧能力统一求解入口。
 *
 * 三项以内使用作者固定对称模板（倾斜第一项 + ±28°）；超过三项走旧的扇形兜底并报告。
 * 结果只取决于图标序列，与实际护甲／防御／奖励无关（作者要求“无论上下方是否有图标”）。
 */
export function solveRightAbilityLayout(
  icons: string[],
  _options: RightAbilityOptions = {},
): RightAbilityLayout {
  const key = icons.join('+');
  const cached = CACHE.get(key);
  if (cached) return cloneLayout(cached);

  const combination = icons.join('+');
  let layout: RightAbilityLayout;
  if (icons.length > RIGHT_ABILITY_SLOT_ORDER.length) {
    layout = {
      placements: solveFan(icons),
      issues: [{
        key: 'attackAbility',
        reason: `攻击能力 ${icons.length} 项：超出中/下/上三槽位，未标定`,
        combination,
      }],
      scale: 1,
    };
  } else {
    const solution = solveStandardGroup(icons);
    if (solution) {
      const audit = auditRightAbilityFrames(solution.placements.map((placement) => ({
        key: `attackAbility.${placement.index}`,
        iconId: placement.iconId,
        index: placement.index,
        box: placement.box,
      })), { obstacles: RIGHT_ABILITY_SAFE_ZONE, combination });
      const issues: LayoutIssue[] = [...audit];
      solution.placements.forEach((placement) => {
        if (placement.impossible) {
          issues.push({
            key: `attackAbility.${placement.index}`,
            iconId: placement.iconId,
            reason: `攻击能力 ${placement.iconId} 无法完整放入裁切圆`,
            combination,
          });
        }
        if (!ABILITY_REFERENCE[placement.iconId]) {
          issues.push({
            key: `attackAbility.${placement.index}`,
            iconId: placement.iconId,
            reason: `攻击能力 ${placement.iconId} 缺少参考尺寸`,
            combination,
          });
        }
      });
      layout = { placements: solution.placements, issues, scale: solution.scale };
    } else {
      layout = bestEffortGroup(icons);
    }
  }
  CACHE.set(key, cloneLayout(layout));
  return layout;
}

function solveFan(icons: string[]): RightAbilityPlacement[] {
  const count = icons.length;
  return icons.map((iconId, index) => {
    const angle = count <= 1 ? 0 : -26 + (96 * index) / (count - 1);
    const placement = makeBasePlacement(iconId, index, RIGHT_ABILITY_SLOT_ORDER[index] ?? 'top', 1, angle, 'fan');
    if (placement) return placement;
    return {
      iconId,
      slot: 'fan' as const,
      index,
      box: { x: DESIGN_CENTER + 50, y: DESIGN_CENTER - 40, width: 80, height: 80 },
      angle,
      center: { x: DESIGN_CENTER + 80, y: DESIGN_CENTER },
      gap: 0,
      impossible: true,
      mode: 'fan' as const,
    };
  });
}
