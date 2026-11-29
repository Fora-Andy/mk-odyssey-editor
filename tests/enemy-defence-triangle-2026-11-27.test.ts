import { describe, expect, it } from 'vitest';
import {
  buildDefenceLayout,
  defenceRightLimit,
  defenceSelectionCounts,
} from '../src/types/enemy/defence-layout';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { GHOST, HOLY_WATER_SPIDER } from '../src/data/enemies';
import {
  isInsideSafeCircle,
  numberBoundsOf,
  rectCoveredRatio,
  visibleBoundsOf,
} from '../src/core/geometry';
import type { EnemyRecord } from '../src/core/types';

const clean = (): EnemyRecord => {
  const { overrides, slotIcons, decorations, ...rest } = GHOST;
  return JSON.parse(JSON.stringify(rest)) as EnemyRecord;
};

const rightOf = (placements: ReturnType<typeof buildDefenceLayout>['placements']) =>
  placements.filter((placement) => placement.side === 'right');

describe('2026-11-27 防御三角簇与共享容量', () => {
  it('抗性→守卫→其它右防御进入同一队列，共享三个槽位', () => {
    const result = buildDefenceLayout({
      resistances: ['fire'],
      guard: 2,
      abilities: ['def.sense'],
    });
    expect(result.issues).toEqual([]);
    expect(rightOf(result.placements).map((p) => [p.key, p.iconId, p.slot])).toEqual([
      ['resist.0', 'resist.fire', 0],
      ['def.0', 'def.guard', 1],
      ['def.1', 'def.sense', 2],
    ]);
    expect(defenceSelectionCounts({
      resistances: ['fire', 'ice'],
      guard: 2,
      abilities: ['def.sense'],
    })).toEqual({ left: 0, right: 4 });
  });

  it('纯三抗保留作者 65 三角几何，仅允许安全圆所需的整体平移', () => {
    const result = buildDefenceLayout({
      resistances: ['fire', 'ice', 'physical'],
      abilities: [],
    });
    const reference = [
      { x: 268, y: 54, width: 77, height: 73 },
      { x: 251, y: 84, width: 69, height: 63 },
      { x: 291, y: 87, width: 63, height: 62 },
    ];
    const actual = rightOf(result.placements);
    const dx = actual[0].box.x - reference[0].x;
    const dy = actual[0].box.y - reference[0].y;
    expect(dx).toBe(0);
    expect(dy).toBeGreaterThanOrEqual(0);
    actual.forEach((placement, index) => {
      expect(placement.box).toEqual({
        ...reference[index],
        x: reference[index].x + dx,
        y: reference[index].y + dy,
      });
      expect(isInsideSafeCircle(visibleBoundsOf(placement.iconId, placement.box)!)).toBe(true);
    });
  });

  it('抗性、守卫和右防御合计第四项必须明确阻止自动导出', () => {
    const result = buildDefenceLayout({
      resistances: ['fire', 'ice'],
      guard: 2,
      abilities: ['def.sense'],
    });
    expect(result.issues.some((issue) => issue.key === 'defence.right'
      && issue.reason.includes('共有 4 项'))).toBe(true);
    expect(rightOf(result.placements)).toHaveLength(3);
  });

  it('遁逸右侧容量独立降为二，三项旧数据不会被静默放行', () => {
    expect(defenceRightLimit('none')).toBe(3);
    expect(defenceRightLimit('weakness')).toBe(3);
    expect(defenceRightLimit('escape')).toBe(2);
    const result = buildDefenceLayout({
      resistances: ['fire'],
      guard: 2,
      abilities: ['def.sense'],
    }, { armourVariant: 'escape' });
    expect(result.issues.some((issue) => issue.reason.includes('遁逸时最多 2 项'))).toBe(true);
    expect(rightOf(result.placements)).toHaveLength(2);
  });

  it.each([
    { label: '火抗＋守卫', resistances: ['fire'], guard: 2, abilities: [] },
    { label: '火抗＋耐药性', resistances: ['fire'], abilities: ['def.resistant'] },
    { label: '冰抗＋感知', resistances: ['ice'], abilities: ['def.sense'] },
  ])('遁逸＋$label：右移双槽不遮第二护甲数字', ({ resistances, guard, abilities }) => {
    const { vm } = buildEnemyViewModel({
      ...clean(),
      armour: { value: 5, variant: 'escape', second: 12 },
      defence: { resistances, guard, abilities },
      attackAbilities: [],
    });
    expect(vm.layoutIssues ?? []).toEqual([]);
    const second = vm.placements.find((p) => p.key === 'armour.second')!;
    const number = numberBoundsOf(second.iconId, second, second.value)!;
    const right = vm.placements.filter((p) => /^resist\.|^def\./.test(p.key)
      && visibleBoundsOf(p.iconId, p)!.center.x > 230.5);
    expect(right).toHaveLength(2);
    for (const placement of right) {
      expect(rectCoveredRatio(visibleBoundsOf(placement.iconId, placement)!, number))
        .toBeLessThanOrEqual(0.01);
      expect(isInsideSafeCircle(visibleBoundsOf(placement.iconId, placement)!)).toBe(true);
    }
  });

  it('遁逸左侧仍按上→左下→右下，且不遮主甲数字', () => {
    const { vm } = buildEnemyViewModel({
      ...clean(),
      armour: { value: 5, variant: 'escape', second: 12 },
      defence: {
        resistances: [],
        abilities: ['def.greed', 'def.selfDestruct', 'def.nightChild'],
      },
      attackAbilities: [],
    });
    expect(vm.layoutIssues ?? []).toEqual([]);
    const left = vm.placements.filter((placement) => /^def\./.test(placement.key));
    const centers = left.map((placement) => visibleBoundsOf(placement.iconId, placement)!.center);
    expect(centers[0].y).toBeLessThan(centers[1].y);
    expect(centers[0].y).toBeLessThan(centers[2].y);
    expect(centers[1].x).toBeLessThan(centers[0].x);
    expect(centers[2].x).toBeGreaterThan(centers[0].x);
    const armour = vm.placements.find((placement) => placement.key === 'armour')!;
    const number = numberBoundsOf(armour.iconId, armour, armour.value)!;
    left.forEach((placement, index) => {
      const bounds = visibleBoundsOf(placement.iconId, placement)!;
      expect(bounds.center.x).toBeLessThan(230.5);
      expect(isInsideSafeCircle(bounds)).toBe(true);
      expect(rectCoveredRatio(bounds, number)).toBeLessThanOrEqual(0.01);
      expect(index).toBeLessThan(3);
    });
  });

  it('作者 50 的显式遁逸／双右图标坐标保持原样', () => {
    const { vm } = buildEnemyViewModel(HOLY_WATER_SPIDER);
    const second = vm.placements.find((p) => p.key === 'armour.second')!;
    const resist = vm.placements.find((p) => p.key === 'resist.0')!;
    const resistant = vm.placements.find((p) => p.key === 'def.0')!;
    expect([second.x, second.y, second.width, second.height]).toEqual([224, 64, 84, 81]);
    expect([resist.x, resist.y, resist.width, resist.height]).toEqual([279, 81, 66, 64]);
    expect([resistant.x, resistant.y, resistant.width, resistant.height]).toEqual([308, 84, 67, 67]);
  });
});
