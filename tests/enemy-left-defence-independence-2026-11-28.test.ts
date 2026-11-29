/** 左上防御不是左侧攻击的障碍；只有底部数字区可以推动整组攻击。 */
import { describe, expect, it } from 'vitest';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { GHOST } from '../src/data/enemies';
import { isInsideSafeCircle, visibleBoundsOf } from '../src/core/geometry';
import type { AttackElement, EnemyRecord } from '../src/core/types';

const LEFT_ABILITIES = ['def.greed', 'def.selfDestruct', 'def.nightChild'];

function makeRecord(
  elements: AttackElement[],
  summons: 0 | 1 | 2,
  leftCount: 0 | 1 | 2 | 3,
  city = false,
): EnemyRecord {
  const { overrides, slotIcons, decorations, ...rest } = GHOST;
  return {
    ...JSON.parse(JSON.stringify(rest)),
    id: `left-independence-${elements.join('-')}-${summons}-${leftCount}-${city}`,
    attacks: elements.map((element, index) => ({ element, value: index === 0 ? 2 : 1, abilities: [] })),
    attackAbilities: [],
    defence: {
      resistances: [],
      abilities: city ? [] : LEFT_ABILITIES.slice(0, leftCount),
      ...(city ? { cityDefence: 1 } : {}),
    },
    rewards: { renown: 2 },
    summons: Array.from({ length: summons }, (_, index) => ({
      color: index === 0 ? 'green' as const : 'blue' as const,
      count: index as 0 | 1,
    })),
  };
}

function attackFrames(record: EnemyRecord) {
  const { vm } = buildEnemyViewModel(record);
  const attacks = vm.placements
    .filter((p) => /^attack\.\d+$/.test(p.key))
    .map((p) => ({ x: p.x, y: p.y, width: p.width, height: p.height }));
  for (const attack of vm.placements.filter((p) => /^attack\.\d+$/.test(p.key))) {
    expect(isInsideSafeCircle(visibleBoundsOf(attack.iconId, attack)!), attack.key).toBe(true);
  }
  expect(vm.layoutIssues?.filter((issue) => issue.key === 'attack') ?? []).toEqual([]);
  return attacks;
}

describe('2026-11-28 左上 0／1／2／3 防御不改变攻击列', () => {
  it.each([
    [['physical', 'physical', 'physical']],
    [['physical', 'fire', 'physical']],
  ] as AttackElement[][][])('%s × 无／单／双召唤：只随真实底部障碍变化', (elements) => {
    for (const summons of [0, 1, 2] as const) {
      const baseline = attackFrames(makeRecord(elements, summons, 0));
      for (const leftCount of [1, 2, 3] as const) {
        expect(attackFrames(makeRecord(elements, summons, leftCount)),
          `${elements.join('+')}／${summons}召唤／左防${leftCount}`).toEqual(baseline);
      }
    }
  });

  it('官方 64 同类：城防＋无召唤与无防御的攻击框完全一致', () => {
    const elements: AttackElement[] = ['physical', 'physical', 'physical'];
    expect(attackFrames(makeRecord(elements, 0, 1, true)))
      .toEqual(attackFrames(makeRecord(elements, 0, 0)));
  });
});
