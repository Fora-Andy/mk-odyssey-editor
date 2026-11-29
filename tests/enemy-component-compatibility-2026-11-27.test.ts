/** 2026-11-27 作者反馈：攻击布局必须兼容召唤等其它组件。 */
import { describe, expect, it } from 'vitest';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { GHOST } from '../src/data/enemies';
import { circleGapOfBounds, isInsideSafeCircle, numberBoundsOf, visibleBoundsOf } from '../src/core/geometry';
import { getIcon } from '../src/core/icons';
import { renownDigitRect } from '../src/core/renown';
import { attackGlyphCoverageOf, attackNumberCoverageOf } from '../src/types/enemy/attack-collision';
import { MIXED_ATTACK_BASE } from '../src/types/enemy/attack-geometry';
import type { EnemyRecord } from '../src/core/types';

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const BOTTOM = /^(summon\.\d+|renown|infamy|reputation|sect|web)$/;

function record(summons: 0 | 1 | 2): EnemyRecord {
  const result = clone(GHOST);
  delete result.overrides;
  delete result.slotIcons;
  delete result.decorations;
  result.id = `component-physical-fire-physical-summon${summons}`;
  result.attacks = [
    { element: 'physical', value: 2, abilities: [] },
    { element: 'fire', value: 1, abilities: [] },
    { element: 'physical', value: 1, abilities: [] },
  ];
  result.attackAbilities = ['ability.fast'];
  result.defence = { resistances: ['ice', 'fire'], abilities: [] };
  result.rewards = { renown: 2 };
  result.summons = Array.from({ length: summons }, (_, i) => ({ color: 'green' as const, count: i as 0 | 1 }));
  return result;
}

function bottomOverlaps(input: EnemyRecord) {
  const { vm } = buildEnemyViewModel(input);
  const attacks = vm.placements.filter((p) => /^attack\.\d+$/.test(p.key));
  const bottom = vm.placements.filter((p) => BOTTOM.test(p.key));
  const overlaps: { attack: string; bottom: string; ratio: number }[] = [];
  for (const attack of attacks) {
    const a = visibleBoundsOf(attack.iconId, attack)!;
    expect(isInsideSafeCircle(a), `${input.id} ${attack.key} 越圆`).toBe(true);
    const target = { iconId: attack.iconId, box: attack, bounds: a, value: attack.value };
    for (const item of bottom) {
      const b = visibleBoundsOf(item.iconId, item);
      if (!b) continue;
      const value = item.value ?? getIcon(item.iconId)?.bakedValue;
      const digit = item.key === 'renown' || item.key === 'infamy'
        ? renownDigitRect(item.value, item)
        : numberBoundsOf(item.iconId, item, value);
      const coverNumber = digit ? attackNumberCoverageOf(target, digit) : 0;
      const coveredByItem = attackGlyphCoverageOf({ iconId: item.iconId, box: item, bounds: b, value }, target);
      const ratio = Math.max(coverNumber, coveredByItem);
      if (ratio > 0.01001) overlaps.push({ attack: attack.key, bottom: item.key, ratio });
    }
  }
  return { vm, overlaps };
}

describe('三段攻击随召唤数量进行跨组件避障', () => {
  it('作者反馈同类：物理＋火焰＋物理 × 名望 × 双召唤', () => {
    const { vm, overlaps } = bottomOverlaps(record(2));
    expect(overlaps).toEqual([]);
    expect(vm.layoutIssues?.filter((issue) => issue.key === 'attack') ?? []).toEqual([]);
  });

  it('单召唤也参与避障，不能只在双召唤档位打补丁', () => {
    const { vm, overlaps } = bottomOverlaps(record(1));
    expect(overlaps).toEqual([]);
    expect(vm.layoutIssues?.filter((issue) => issue.key === 'attack') ?? []).toEqual([]);
  });

  it('合法组合复用位置，真实召唤冲突才整组避让', () => {
    const position = (count: 0 | 1 | 2) => {
      const { vm } = buildEnemyViewModel(record(count));
      const third = vm.placements.find((p) => p.key === 'attack.2')!;
      return { x: third.x, y: third.y };
    };
    const empty = position(0);
    // 此组合三种召唤场景均可合法复用，不为制造差异而漂移。
    expect(position(1)).toEqual(empty);
    expect(position(2)).toEqual(empty);
    for (const count of [0, 1, 2] as const) expect(bottomOverlaps(record(count)).overlaps).toEqual([]);

    const pressureThirdBox = (count: 0 | 2) => {
      const input = record(count);
      input.attacks = [
        { element: 'poison', value: 2, abilities: [] },
        { element: 'physical', value: 1, abilities: [] },
        { element: 'poison', value: 1, abilities: [] },
      ];
      const { vm, overlaps } = bottomOverlaps(input);
      expect(overlaps).toEqual([]);
      const third = vm.placements.find((p) => p.key === 'attack.2')!;
      return { x: third.x, y: third.y, width: third.width, height: third.height };
    };
    // 瘴气＋物理＋瘴气存在真实双召唤冲突，必须整组缩放／避让。
    expect(pressureThirdBox(2)).not.toEqual(pressureThirdBox(0));
  });

  it('无召唤场景也只整组平移，保持统一三级槽位结构', () => {
    const { vm } = buildEnemyViewModel(record(0));
    const centers = vm.placements
      .filter((p) => /^attack\.\d+$/.test(p.key))
      .map((p) => visibleBoundsOf(p.iconId, p)!.center);
    const offsets = centers.map((center, i) => ({
      x: center.x - MIXED_ATTACK_BASE[3].x[i],
      y: center.y - MIXED_ATTACK_BASE[3].y[i],
    }));
    offsets.forEach((offset) => {
      expect(offset.x).toBeCloseTo(offsets[0].x, 8);
      expect(offset.y).toBeCloseTo(offsets[0].y, 8);
    });
  });
});

describe('双段共线规则与跨组件避障同时成立', () => {
  it('火焰＋物理 × 双召唤：同 x、圆内且不压底部组件', () => {
    const input = record(2);
    input.attacks = [
      { element: 'fire', value: 1, abilities: [] },
      { element: 'physical', value: 1, abilities: [] },
    ];
    const { vm, overlaps } = bottomOverlaps(input);
    expect(overlaps).toEqual([]);
    const attacks = vm.placements.filter((p) => /^attack\.\d+$/.test(p.key));
    const centers = attacks.map((p) => visibleBoundsOf(p.iconId, p)!.center);
    expect(Math.abs(centers[0].x - centers[1].x)).toBeLessThanOrEqual(0.5);
    expect(vm.layoutIssues?.filter((issue) => issue.key === 'attack') ?? []).toEqual([]);
  });
});


describe('跨组件复杂组合与旧卡手工通道', () => {
  it('75 三枚大攻击 × 单召唤：整体避让后自动可行且不压底部组件', () => {
    const input = record(1);
    input.attacks = [
      { element: 'fire', value: 1, abilities: [] },
      { element: 'coldfire', value: 2, abilities: [] },
      { element: 'ice', value: 2, abilities: [] },
    ];
    const { vm, overlaps } = bottomOverlaps(input);
    expect(overlaps).toEqual([]);
    expect(vm.layoutIssues?.filter((issue) => issue.key === 'attack') ?? []).toEqual([]);
  });

  it('50 的完整作者攻击覆盖不被自动避障警告误阻止', async () => {
    const { HOLY_WATER_SPIDER } = await import('../src/data/enemies');
    const { vm } = buildEnemyViewModel(HOLY_WATER_SPIDER);
    expect(vm.layoutIssues?.filter((issue) => issue.key === 'attack') ?? []).toEqual([]);
    const attack = vm.placements.find((p) => p.key === 'attack.0');
    expect([attack?.x, attack?.y, attack?.width, attack?.height]).toEqual([35, 114, 145, 155]);
  });
});


it.each([1, 2] as const)('大寒冰第三段 × %s 召唤：避障后仍贴圆，不挤入中央角色画面', (summons) => {
  const input = record(summons);
  input.attacks = [
    { element: 'physical', value: 2, abilities: [] },
    { element: 'fire', value: 1, abilities: [] },
    { element: 'ice', value: 1, abilities: [] },
  ];
  const { vm, overlaps } = bottomOverlaps(input);
  expect(overlaps).toEqual([]);
  expect(vm.layoutIssues?.filter((issue) => issue.key === 'attack') ?? []).toEqual([]);
  const gaps = vm.placements
    .filter((p) => /^attack\.\d+$/.test(p.key))
    .map((p) => circleGapOfBounds(visibleBoundsOf(p.iconId, p)!));
  // 同组不同形状的自然间隙允许不同；最靠圆的一枚贴圆即可，所有图标已分别验圆。
  expect(Math.min(...gaps)).toBeLessThanOrEqual(12);
});


it('真正无解时返回圆内安全回退并明确报告，而不是退回越圆原始框', async () => {
  const { genericAttackLayout } = await import('../src/types/enemy/attack-geometry');
  const rect = { x: 0, y: 85, width: 230.5, height: 320 };
  const cover = {
    rect,
    center: { x: 115.25, y: 245 },
    hull: [
      { x: 0, y: 85 },
      { x: 230.5, y: 85 },
      { x: 230.5, y: 405 },
      { x: 0, y: 405 },
    ],
  };
  const result = genericAttackLayout(
    [{ element: 'physical', value: 1 }],
    { obstacles: [{ key: 'test-cover', bounds: cover }] },
  );
  expect(result.issues).toHaveLength(1);
  expect(isInsideSafeCircle(visibleBoundsOf('attack.physical', result.boxes[0]!)!)).toBe(true);
});
