/**
 * 护甲两侧的三角防御簇（2026-11-27 防御三角与遁逸返修）。
 *
 * - 左侧只允许城防／无城防／贪婪／自爆／黑夜之子；其余防御只能在右侧。
 * - 右侧抗性、守卫、其它防御共享一个队列和容量，不再各自排一套位置。
 * - 普通状态右側最多 3 项，遁逸最多 2 项；左侧最多 3 项。
 * - 三枚时使用作者 65 三抗的“上一下二”三角关系，左侧按画布中轴镜像。
 * - 遁逸使用作者 50 的双图标关系并整体右移，给第二护甲数字留位；左簇反向左移。
 * - 屏障不是顶部防御；旧数据中的 def.barrier 由适配器归一到全局攻击能力。
 */

import {
  boxForVisibleCenter,
  isInsideSafeCircle,
  rectCoveredRatio,
  visibleBoundsOf,
  type Box,
} from '../../core/geometry';
import type { EnemyRecord } from '../../core/types';
import { normalizeResistances } from '../../core/resistance';
import { RESIST_ANCHORS, type LayoutIssue } from './layout';

interface ProtectedNumberBoxes {
  left?: Box[];
  right?: Box[];
}

export interface DefenceLayoutOptions {
  armourVariant?: EnemyRecord['armour']['variant'];
  protectedNumbers?: ProtectedNumberBoxes;
}

/** 保留三角簇内部关系，在安全圆与护甲数字区约束下求最小整体平移。 */
function fitCluster(
  placements: DefenceSlotPlacement[],
  side: DefenceSide,
  protectedNumbers: Box[] = [],
): { placements: DefenceSlotPlacement[]; possible: boolean } {
  const valid = (dx: number, dy: number) => placements.every((placement) => {
    const bounds = visibleBoundsOf(placement.iconId, {
      ...placement.box,
      x: placement.box.x + dx,
      y: placement.box.y + dy,
    });
    if (!bounds) return true;
    return isInsideSafeCircle(bounds)
      && protectedNumbers.every((rect) => rectCoveredRatio(bounds, rect) <= 0.01);
  });
  if (valid(0, 0)) return { placements, possible: true };

  // 曼哈顿距离从小到大；只允许向下或向左右微调，避免把顶部图标继续推出圆。
  for (let distance = 1; distance <= 80; distance += 1) {
    for (let dy = distance; dy >= 0; dy -= 1) {
      const magnitude = distance - dy;
      const directions = magnitude === 0
        ? [0]
        : side === 'left' ? [magnitude, -magnitude] : [-magnitude, magnitude];
      for (const dx of directions) {
        if (!valid(dx, dy)) continue;
        return {
          placements: placements.map((placement) => ({
            ...placement,
            box: { ...placement.box, x: placement.box.x + dx, y: placement.box.y + dy },
          })),
          possible: true,
        };
      }
    }
  }
  return { placements, possible: false };
}

export const LEFT_DEFENCE_ABILITIES = [
  'def.greed',
  'def.selfDestruct',
  'def.nightChild',
] as const;

export const RIGHT_DEFENCE_ABILITIES = [
  'def.perseverance',
  'def.sense',
  'def.scarcity',
  'def.arcaneImmunity',
  'def.resistant',
  'def.sharedFate',
] as const;

export type DefenceSide = 'left' | 'right';

export interface DefenceSlotPlacement {
  key: string;
  iconId: string;
  box: Box;
  value?: string;
  side: DefenceSide;
  /** 本侧三角簇内的顺序：上 → 下；三枚时上 → 左下 → 右下。 */
  slot: number;
  z: number;
}

interface RightItem {
  key: string;
  iconId: string;
  value?: string;
  resistance: boolean;
  guard: boolean;
}

const RESIST_ICON: Record<string, string> = {
  ice: 'resist.ice',
  fire: 'resist.fire',
  physical: 'resist.physical',
  arcane: 'resist.arcane',
};

const mirror = (box: Box): Box => ({ ...box, x: 461 - box.x - box.width });
const shifted = (boxes: Box[], dx: number): Box[] => boxes.map((box) => ({ ...box, x: box.x + dx }));

const mirroredTriple = RESIST_ANCHORS[3].map(mirror);
const LEFT_PROFILES: Record<number, Box[]> = {
  1: RESIST_ANCHORS[1].map(mirror),
  2: RESIST_ANCHORS[2].map(mirror),
  // 左侧同样按“上 → 左下 → 右下”选择，不把第二枚放到镜像右下。
  3: [mirroredTriple[0], mirroredTriple[2], mirroredTriple[1]],
};

/** 作者 50 的双右图标关系整体右移 18px，避开遁逸第二护甲的数字区。 */
const ESCAPE_RIGHT_PROFILE: Box[] = shifted([
  { x: 279, y: 81, width: 66, height: 64 },
  { x: 308, y: 84, width: 67, height: 67 },
], 18);
const ESCAPE_LEFT_SHIFT = -18;

function centeredBox(slot: Box, width: number, height: number): Box {
  return {
    x: slot.x + (slot.width - width) / 2,
    y: slot.y + (slot.height - height) / 2,
    width,
    height,
  };
}

/** 城防/无城防共用的可见外接框目标：夹在旧城防（偏小）与旧无城防（偏大）之间。 */
export const CITY_NO_CITY_VISIBLE_MAX = 70;

/** 按可见内容而不是整张画布归一尺寸，并让可见中心落在指定点。 */
export function visibleTargetBox(
  iconId: string,
  center: { x: number; y: number },
  targetMax = CITY_NO_CITY_VISIBLE_MAX,
): Box {
  const probe = 100;
  const visible = visibleBoundsOf(iconId, { x: 0, y: 0, width: probe, height: probe });
  if (!visible) {
    return { x: center.x - targetMax / 2, y: center.y - targetMax / 2, width: targetMax, height: targetMax };
  }
  const scale = targetMax / Math.max(visible.rect.width, visible.rect.height);
  const size = probe * scale;
  return boxForVisibleCenter(iconId, { width: size, height: size }, center)
    ?? { x: center.x - size / 2, y: center.y - size / 2, width: size, height: size };
}

function slotCenter(slot: Box): { x: number; y: number } {
  return { x: slot.x + slot.width / 2, y: slot.y + slot.height / 2 };
}

/** 同一槽位锁住“可见中心”，按素材透明边距校准视觉大小。 */
function regularBox(iconId: string, slot: Box): Box {
  const center = { x: slot.x + slot.width / 2, y: slot.y + slot.height / 2 };
  const initial = { x: 0, y: 0, width: 70, height: 70 };
  const visible = visibleBoundsOf(iconId, initial);
  if (!visible) return centeredBox(slot, 70, 70);
  const currentMax = Math.max(visible.rect.width, visible.rect.height);
  // 稀缺是横扁双沙漏，若也限制为 62px 宽会只剩约 26px 高，需保留更大的宽度。
  const targetMax = iconId === 'def.scarcity' ? 72 : 62;
  const scale = targetMax / currentMax;
  const size = { width: 70 * scale, height: 70 * scale };
  return boxForVisibleCenter(iconId, size, center)
    ?? centeredBox(slot, size.width, size.height);
}

function isLeftAbility(id: string): boolean {
  return (LEFT_DEFENCE_ABILITIES as readonly string[]).includes(id);
}

function isRightAbility(id: string): boolean {
  return (RIGHT_DEFENCE_ABILITIES as readonly string[]).includes(id);
}

export function defenceRightLimit(variant: EnemyRecord['armour']['variant']): number {
  return variant === 'escape' ? 2 : 3;
}

/** 左／右已占槽数；右侧包含全部抗性、守卫和其它右防御。 */
export function defenceSelectionCounts(defence: EnemyRecord['defence']): {
  left: number;
  right: number;
} {
  const city = defence.cityDefence != null || !!defence.fakeCityDefence ? 1 : 0;
  return {
    left: city + defence.abilities.filter(isLeftAbility).length,
    right: normalizeResistances(defence.resistances).length
      + (defence.guard != null && defence.guard !== 0 ? 1 : 0)
      + defence.abilities.filter(isRightAbility).length,
  };
}

export function buildDefenceLayout(
  defence: EnemyRecord['defence'],
  options: DefenceLayoutOptions = {},
): {
  placements: DefenceSlotPlacement[];
  issues: LayoutIssue[];
} {
  const placements: DefenceSlotPlacement[] = [];
  const issues: LayoutIssue[] = [];
  const isEscape = options.armourVariant === 'escape';
  const rightLimit = defenceRightLimit(options.armourVariant ?? 'none');
  const left = defence.abilities.filter(isLeftAbility);
  const rightAbilities = defence.abilities.filter(isRightAbility);
  const resistances = normalizeResistances(defence.resistances);
  const leftCount = defenceSelectionCounts(defence).left;
  const rightCount = defenceSelectionCounts(defence).right;

  // 固定类别顺序，避免分别存储的字段导致同一份记录每次排版顺序不稳定。
  const right: RightItem[] = [
    ...resistances.map((resistance, index) => ({
      key: `resist.${index}`,
      iconId: RESIST_ICON[resistance] ?? resistance,
      resistance: true,
      guard: false,
    })),
    ...(defence.guard != null && defence.guard !== 0 ? [{
      key: '',
      iconId: 'def.guard',
      value: String(defence.guard),
      resistance: false,
      guard: true,
    }] : []),
    ...rightAbilities.map((iconId) => ({
      key: '',
      iconId,
      resistance: false,
      guard: false,
    })),
  ];

  if (leftCount > 3) {
    issues.push({
      key: 'defence.left',
      reason: `护甲左侧防御 ${leftCount} 项，超出三个三角槽位`,
      combination: [
        defence.cityDefence != null ? 'def.city' : null,
        defence.fakeCityDefence ? 'def.noCity' : null,
        ...left,
      ].filter(Boolean).join('+'),
    });
  }
  if (rightCount > rightLimit) {
    issues.push({
      key: 'defence.right',
      reason: `护甲右侧共有 ${rightCount} 项（含抗性、守卫、其它防御），${isEscape ? '遁逸时' : ''}最多 ${rightLimit} 项`,
      combination: right.map((item) => item.iconId).join('+'),
    });
  }
  if (defence.cityDefence != null && defence.fakeCityDefence) {
    issues.push({
      key: 'defence.left',
      reason: '城防与无城防互斥，不能同时占用左槽',
      combination: 'def.city+def.noCity',
    });
  }

  let defIndex = 0;
  let leftSlot = 0;
  const leftSlots = shifted(LEFT_PROFILES[Math.min(leftCount, 3)] ?? [], isEscape ? ESCAPE_LEFT_SHIFT : 0);
  if (defence.cityDefence != null && leftSlot < 3) {
    const slot = leftSlots[leftSlot];
    placements.push({
      key: `def.${defIndex++}`,
      iconId: 'def.city',
      box: visibleTargetBox('def.city', slotCenter(slot)),
      side: 'left',
      slot: leftSlot++,
      z: 40,
    });
  }
  if (defence.fakeCityDefence && leftSlot < 3) {
    const slot = leftSlots[leftSlot];
    placements.push({
      key: 'fakeCity.noCity',
      iconId: 'def.noCity',
      box: visibleTargetBox('def.noCity', slotCenter(slot)),
      side: 'left',
      slot: leftSlot++,
      z: 40,
    });
  }
  for (const iconId of left) {
    if (leftSlot >= 3) break;
    placements.push({
      key: `def.${defIndex++}`,
      iconId,
      box: regularBox(iconId, leftSlots[leftSlot]),
      side: 'left',
      slot: leftSlot++,
      z: 40,
    });
  }

  const rightSlots = isEscape
    ? ESCAPE_RIGHT_PROFILE
    : RESIST_ANCHORS[Math.min(rightCount, 3)] ?? [];
  right.slice(0, rightLimit).forEach((item, slotIndex) => {
    const slot = rightSlots[slotIndex];
    // 抗性沿用作者参考框；其它素材按可见中心进入同一槽位，避免透明边距改变三角关系。
    const box = item.resistance
      ? { ...slot }
      : item.guard
        ? centeredBox(slot, 48, 62)
        : regularBox(item.iconId, slot);
    placements.push({
      key: item.key || `def.${defIndex++}`,
      iconId: item.iconId,
      box,
      value: item.value,
      side: 'right',
      slot: slotIndex,
      // 整个右簇使用同层并按队列顺序绘制：上图标在后，两枚下图标依次覆盖。
      z: 40,
    });
  });

  // 左右分别整簇求解：槽间距离、宽高与叠放次序不变，只允许整体平移。
  // 不能用缩小图标或删除安全圆断言来“通过”拥挤组合。
  const fittedLeft = fitCluster(
    placements.filter((placement) => placement.side === 'left'),
    'left',
    options.protectedNumbers?.left,
  );
  const fittedRight = fitCluster(
    placements.filter((placement) => placement.side === 'right'),
    'right',
    options.protectedNumbers?.right,
  );
  for (const [side, fitted] of [['left', fittedLeft], ['right', fittedRight]] as const) {
    if (fitted.possible || !fitted.placements.length) continue;
    issues.push({
      key: `defence.${side}`,
      reason: `护甲${side === 'left' ? '左' : '右'}侧三角簇无法同时满足安全圆与护甲数字保护`,
      combination: fitted.placements.map((placement) => placement.iconId).join('+'),
    });
  }
  return { placements: [...fittedLeft.placements, ...fittedRight.placements], issues };
}
