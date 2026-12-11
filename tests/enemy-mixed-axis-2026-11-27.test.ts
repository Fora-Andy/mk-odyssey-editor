/**
 * 2026-11-27 续修：混合攻击主动解叠 + 2026-11-28 作者新右侧能力规则（第一项略低于中线、±28°）。
 *
 * 施工单：docs/修改施工单_敌人Token混合攻击与中轴续修_2026-11-27.md
 *
 * 本文件先写失败用例（WP0），再实现求解器。断言口径：
 *   - 混合 2／3 段：顺序不变、可见中心自上而下、可见形状重叠 ≤20%、
 *     数字保护区被其他攻击覆盖 ≤1%、真实凸包不越安全圆；
 *     双段实际可见中心必须同 x，三段混合仍采用错位解叠；
 *   - 右侧中槽：angle=0、可见中心 y=230.5±0.5、圆内完整、贴边 2–4px；
 *   - 65：中轴优先，跨区冲突必须明确报 LayoutIssue，不得自动偏轴。
 */

import { describe, expect, it } from 'vitest';
import {
  circleGapOfBounds,
  isInsideSafeCircle,
  visibleBoundsOf,
  SAFE_RADIUS,
  type Box,
} from '../src/core/geometry';
import {
  ATTACK_ICON,
  genericAttackLayout,
  type AttackLayoutInput,
} from '../src/types/enemy/attack-geometry';
import { solveRightAbilityLayout } from '../src/types/enemy/ability-geometry';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { auditLayout } from '../scripts/attack-audit-helpers';
import { GHOST } from '../src/data/enemies';
import type { AttackElement, EnemyRecord } from '../src/core/types';

const MIXED_3: AttackElement[][] = [
  ['physical', 'fire', 'ice'],
  ['fire', 'physical', 'ice'],
  ['fire', 'ice', 'physical'],
  ['fire', 'coldfire', 'ice'],
  ['physical', 'fire', 'coldfire'],
];

const MIXED_2: AttackElement[][] = [
  ['fire', 'ice'],
  ['ice', 'fire'],
  ['physical', 'fire'],
  ['fire', 'physical'],
];

function asInputs(elements: AttackElement[]): AttackLayoutInput[] {
  return elements.map((element) => ({ element, value: 1 }));
}

function boxesOf(result: ReturnType<typeof genericAttackLayout>): Box[] {
  return result.boxes.map((box, i) => {
    expect(box, `第 ${i + 1} 段缺少框`).toBeDefined();
    return box!;
  });
}

function boundsOf(elements: AttackElement[], boxes: Box[]) {
  return elements.map((element, i) => visibleBoundsOf(ATTACK_ICON[element]!, boxes[i])!);
}

function expectMixedLayout(elements: AttackElement[]) {
  const result = genericAttackLayout(asInputs(elements));
  expect(result.issues, elements.join('+')).toEqual([]);
  const boxes = boxesOf(result);
  expect(boxes).toHaveLength(elements.length);
  const bounds = boundsOf(elements, boxes);

  // 顺序：可见中心自上而下
  const centers = bounds.map((b) => b.center);
  for (let i = 1; i < centers.length; i += 1) {
    expect(centers[i].y, `${elements.join('+')} 第 ${i + 1} 段应在下一行`).toBeGreaterThan(
      centers[i - 1].y,
    );
  }
  // 双段实际可见中心必须同 x；三段混合仍保留错位解叠。
  if (centers.length === 2) {
    expect(Math.abs(centers[0].x - centers[1].x)).toBeLessThanOrEqual(0.5);
  } else {
    expect(new Set(centers.map((c) => Math.round(c.x))).size).toBeGreaterThan(1);
  }

  // 外轮廓可以交叠；所有 0–9 的真实字形必须保持可读。
  expect(auditLayout(elements, result, []).errors).toEqual([]);

  // 左半区与真实凸包安全圆必须同时满足。
  for (const b of bounds) {
    expect(b.rect.x).toBeGreaterThanOrEqual(0);
    expect(b.rect.y).toBeGreaterThanOrEqual(60);
    expect(b.rect.x + b.rect.width).toBeLessThanOrEqual(230.5);
    expect(b.rect.y + b.rect.height).toBeLessThanOrEqual(430);
    expect(isInsideSafeCircle(b)).toBe(true);
  }
}

describe('2026-11-27 续修：混合攻击主动解叠', () => {
  for (const elements of MIXED_3) {
    it(`三段 ${elements.join('+')}：主动错位后满足重叠与数字保护`, () => {
      expectMixedLayout(elements);
    });
  }

  for (const elements of MIXED_2) {
    it(`双段 ${elements.join('+')}：可见中心同 x、圆内且重叠受控`, () => {
      expectMixedLayout(elements);
    });
  }

  it('68 签名路径保留各段尺寸并满足安全圆', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = {
      ...rest,
      attacks: [
        { element: 'fire' as const, value: 1, abilities: [] },
        { element: 'ice' as const, value: 1, abilities: [] },
        { element: 'physical' as const, value: 1, abilities: [] },
      ],
    };
    const { vm } = buildEnemyViewModel(record);
    const attacks = vm.placements.filter((p) => /^attack\.\d+$/.test(p.key));
    expect(attacks.map((p) => [p.width, p.height])).toEqual([
      [129, 133],
      [129, 133],
      [85, 103],
    ]);
    for (const p of attacks) expect(isInsideSafeCircle(visibleBoundsOf(p.iconId, p)!)).toBe(true);
  });

  it('75 签名路径保留各段尺寸并满足安全圆', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = {
      ...rest,
      // 本例只验证攻击签名几何；底部组件兼容性由专门测试覆盖。
      rewards: {},
      summons: [],
      attacks: [
        { element: 'fire' as const, value: 1, abilities: [] },
        { element: 'coldfire' as const, value: 2, abilities: [] },
        { element: 'ice' as const, value: 2, abilities: [] },
      ],
    };
    const { vm } = buildEnemyViewModel(record);
    const attacks = vm.placements.filter((p) => /^attack\.\d+$/.test(p.key));
    expect(attacks.map((p) => [p.width, p.height])).toEqual([
      [132, 137],
      [132, 137],
      [132, 137],
    ]);
    for (const p of attacks) expect(isInsideSafeCircle(visibleBoundsOf(p.iconId, p)!)).toBe(true);
  });

  it('三物理与 13 双属性签名保留尺寸、共线及圆界规则', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const three = buildEnemyViewModel({
      ...rest,
      attacks: [
        { element: 'physical' as const, value: 1, abilities: [] },
        { element: 'physical' as const, value: 1, abilities: [] },
        { element: 'physical' as const, value: 1, abilities: [] },
      ],
    }).vm;
    const physical = three.placements.filter((p) => /^attack\.\d+$/.test(p.key));
    expect(physical.map((p) => [p.width, p.height])).toEqual([[80, 98], [80, 98], [80, 98]]);
    for (const p of physical) expect(isInsideSafeCircle(visibleBoundsOf(p.iconId, p)!)).toBe(true);

    const two = buildEnemyViewModel({
      ...rest,
      attacks: [
        { element: 'fire' as const, value: 1, abilities: [] },
        { element: 'ice' as const, value: 1, abilities: [] },
      ],
    }).vm;
    const mixed = two.placements.filter((p) => /^attack\.\d+$/.test(p.key));
    expect(mixed.map((p) => [p.width, p.height])).toEqual([[127, 131], [127, 131]]);
    const bounds = mixed.map((p) => visibleBoundsOf(p.iconId, p)!);
    expect(Math.abs(bounds[0].center.x - bounds[1].center.x)).toBeLessThanOrEqual(0.5);
    for (const b of bounds) expect(isInsideSafeCircle(b)).toBe(true);
  });
});

describe('2026-12-11 能力槽：按选择顺序 middle / bottom / top', () => {
  const CASES: string[][] = [
    ['ability.fast'],
    ['ability.fast', 'ability.brutal'],
    ['ability.fast', 'ability.brutal', 'ability.heavy'],
    ['ability.incite', 'ability.brutal', 'ability.heavy'],
    ['ability.assassinate', 'ability.steal', 'ability.evolve'],
    ['ability.timid', 'ability.fast', 'ability.heavy'],
    ['ability.vampire', 'ability.incite', 'ability.steal'],
  ];

  for (const icons of CASES) {
    it(`${icons.join('+')}：上/中/下固定槽位、完整在圆内`, () => {
      const { placements, issues } = solveRightAbilityLayout(icons);
      expect(issues).toEqual([]);
      if (icons.length === 1) {
        expect(placements[0].slot).toBe('middle');
        expect(placements[0].angle).toBe(0);
        expect(Math.abs(placements[0].center.y - 230.5)).toBeLessThanOrEqual(0.5);
      } else {
        // 2026-12-11：第 1 项固定 middle，第 2 项 bottom，第 3 项 top；相邻各差 28°。
        expect(placements[0].slot).toBe('middle');
        expect(placements[1].slot).toBe('bottom');
        expect(placements[1].angle - placements[0].angle).toBeCloseTo(28, 6);
        if (placements.length > 2) {
          expect(placements[2].slot).toBe('top');
          expect(placements[0].angle - placements[2].angle).toBeCloseTo(28, 6);
        }
        expect(placements[1].center.y).toBeGreaterThan(placements[0].center.y);
        if (placements.length > 2) expect(placements[2].center.y).toBeLessThan(placements[0].center.y);
      }

      // 完整轮廓在裁切圆内并贴安全圆。
      for (const p of placements) {
        const bounds = visibleBoundsOf(p.iconId, p.box)!;
        expect(Math.abs(bounds.center.y - p.center.y)).toBeLessThanOrEqual(0.01);
        for (const pt of bounds.hull) {
          expect(Math.hypot(pt.x - 230.5, pt.y - 230.5)).toBeLessThanOrEqual(SAFE_RADIUS + 1e-6);
        }
        expect(circleGapOfBounds(bounds)).toBeGreaterThanOrEqual(2);
        expect(circleGapOfBounds(bounds)).toBeLessThanOrEqual(4);
      }
      const ys = placements.map((p) => visibleBoundsOf(p.iconId, p.box)!.center.y);
      if (ys.length >= 2) expect(ys[1]).toBeGreaterThan(ys[0]);
      if (ys.length >= 3) expect(ys[2]).toBeLessThan(ys[0]);
    });
  }

  it('65 单偷窃＋屏障：两项都走攻击能力槽，第 1 项在中、屏障在下', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record: EnemyRecord = {
      ...rest,
      attacks: [
        { element: 'physical', value: 3, abilities: [] },
        { element: 'physical', value: 4, abilities: [] },
      ],
      attackAbilities: ['ability.steal'],
      defence: { resistances: ['fire', 'ice', 'physical'], abilities: ['def.barrier'] },
    };
    const { vm, warnings } = buildEnemyViewModel(record);
    const steal = vm.placements.find((p) => p.key === 'attackAbility.0');
    expect(steal).toBeDefined();
    const stealBounds = visibleBoundsOf(steal!.iconId, steal!)!;
    // 两项：第 1 项（偷窃）在 middle，第 2 项（屏障）在 bottom。
    const barrier = vm.placements.find((p) => p.key === 'attackAbility.1')!;
    expect(stealBounds.center.y).toBeLessThan(visibleBoundsOf(barrier.iconId, barrier)!.center.y);
    // 屏障已从顶部防御迁入攻击能力，不能再把同一组件的旧位置当成冲突。
    const abilities = vm.placements.filter((p) => /^attackAbility\.\d+$/.test(p.key));
    expect(abilities.map((p) => p.iconId)).toEqual(['ability.steal', 'def.barrier']);
    expect(vm.placements.some((p) => /^def\./.test(p.key) && p.iconId === 'def.barrier')).toBe(false);
    expect(vm.layoutIssues?.some((i) => i.reason.includes('跨区重叠'))).toBe(false);
    expect(warnings.some((w) => w.includes('跨区重叠'))).toBe(false);
    for (const p of abilities) {
      const bounds = visibleBoundsOf(p.iconId, p)!;
      for (const pt of bounds.hull) {
        expect(Math.hypot(pt.x - 230.5, pt.y - 230.5)).toBeLessThanOrEqual(SAFE_RADIUS + 1e-6);
      }
      expect(circleGapOfBounds(bounds)).toBeGreaterThanOrEqual(2);
      expect(circleGapOfBounds(bounds)).toBeLessThanOrEqual(4);
    }
  });
});
