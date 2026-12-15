import { describe, expect, it } from 'vitest';
import { GHOST, HOLY_WATER_SPIDER } from '../src/data/enemies';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { ATTACK_ICON_SCALE_FACTOR } from '../src/types/enemy/attack-geometry';
import { ICONS } from '../src/core/icons';
import type { EnemyRecord } from '../src/core/types';

function recordWithAttack(attack: EnemyRecord['attacks'][number]): EnemyRecord {
  return {
    ...GHOST,
    attacks: [attack],
    attackAbilities: [],
    defence: { resistances: [], abilities: [] },
    rewards: {},
    summons: [],
    overrides: [],
    art: undefined,
  };
}

const cases = [
  ['physical', undefined],
  ['fire', 1.25],
  ['ice', 1.25],
  ['coldfire', 1.25],
  ['poison', 1.15],
  ['mental', 1.15],
  ['vokar', 1.15],
] as const;

describe('2026-12-15 作者选定的攻击图标放大', () => {
  it('固定倍率表与作者选择一致（物理保持 1.0）', () => {
    expect(ATTACK_ICON_SCALE_FACTOR).toEqual({
      fire: 1.25,
      ice: 1.25,
      coldfire: 1.25,
      summon: 1.25,
      poison: 1.15,
      mental: 1.15,
      vokar: 1.15,
    });
    expect(ATTACK_ICON_SCALE_FACTOR.physical).toBeUndefined();
  });

  it.each(cases)('%s 攻击的放置倍率', (element, expected) => {
    const attack: EnemyRecord['attacks'][number] = {
      element,
      value: element === 'vokar' ? undefined : 1,
      abilities: [],
    };
    const { vm } = buildEnemyViewModel(recordWithAttack(attack));
    const placement = vm.placements.find((p) => p.key === 'attack.0');
    expect(placement).toBeDefined();
    if (expected === undefined) expect(placement?.renderScale).toBeUndefined();
    else expect(placement?.renderScale).toBeCloseTo(expected, 6);
  });

  it('召唤攻击的 0.8 原生缩放上再乘 1.25 = 1.0（控偶与彩色召唤一致）', () => {
    for (const [element, summonType] of [
      ['summon', 'contraption'],
      ['summon', 'green'],
    ] as const) {
      const { vm } = buildEnemyViewModel(
        recordWithAttack({ element, summonType, abilities: [] }),
      );
      const placement = vm.placements.find((p) => p.key === 'attack.0');
      expect(placement?.iconId).toBe(summonType === 'green' ? 'attack.summon.green' : 'def.contraption');
      expect(placement?.renderScale).toBeCloseTo(1.0, 6);
    }
  });

  it('残骸上方攻击同样使用这些倍率', () => {
    const record = recordWithAttack({ element: 'physical', value: 1, abilities: [] });
    record.color = 'wreckage';
    record.topAttacks = [
      { element: 'fire', value: 1, abilities: [] },
      { element: 'mental', value: 1, abilities: [] },
    ];
    record.attacks = [];
    const { vm } = buildEnemyViewModel(record);
    expect(vm.placements.find((p) => p.key === 'topAttack.0')?.renderScale).toBe(1.25);
    expect(vm.placements.find((p) => p.key === 'topAttack.1')?.renderScale).toBe(1.15);
  });

  it('共享的控偶图标在 50 的装饰位上不回退/不误放大', () => {
    const { vm } = buildEnemyViewModel(HOLY_WATER_SPIDER);
    const decoration = vm.placements.find((p) => p.key === 'decor.0');
    expect(decoration?.iconId).toBe('def.contraption');
    expect(decoration?.renderScale).toBeUndefined();
    expect(ICONS['def.contraption'].renderScale).toBe(0.8);
    expect(vm.placements.find((p) => p.key === 'attack.0')?.renderScale).toBe(1.15);
  });
});
