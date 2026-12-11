/** 2026-12-10：敌人攻击能力（右侧图标）最多 3 项，第 4 次点击无反应。 */
import { describe, expect, it } from 'vitest';
import { GHOST } from '../src/data/enemies';
import type { EnemyRecord } from '../src/core/types';
import {
  ATTACK_ABILITY_LIMIT,
  attackAbilityLimitReached,
  canActivateAttackAbility,
  selectedAttackAbilityIds,
} from '../src/ui/attack-ability-limit';

function record(patch: Partial<EnemyRecord>): EnemyRecord {
  return JSON.parse(JSON.stringify({ ...GHOST, ...patch })) as EnemyRecord;
}

describe('2026-12-10 攻击能力上限 3', () => {
  it('已选 3 项时第 4 项不可激活，已选项仍可取消', () => {
    const target = record({ attackAbilities: ['ability.fast', 'ability.brutal', 'ability.steal'] });
    expect(ATTACK_ABILITY_LIMIT).toBe(3);
    expect(attackAbilityLimitReached(target)).toBe(true);
    expect(canActivateAttackAbility(target, 'ability.fast')).toBe(true);
    expect(canActivateAttackAbility(target, 'ability.paralyse')).toBe(false);
    expect(selectedAttackAbilityIds(target)).toEqual(['ability.fast', 'ability.brutal', 'ability.steal']);
  });

  it('屏障无论存在哪个字段都只算一枚', () => {
    const inAttack = record({ attackAbilities: ['ability.fast', 'def.barrier'], defence: { resistances: [], abilities: [] } });
    const inDefence = record({ attackAbilities: ['ability.fast'], defence: { resistances: [], abilities: ['def.barrier'] } });
    expect(selectedAttackAbilityIds(inAttack)).toEqual(['ability.fast', 'def.barrier']);
    expect(selectedAttackAbilityIds(inDefence)).toEqual(['ability.fast', 'def.barrier']);
    expect(attackAbilityLimitReached(inAttack)).toBe(false);
    expect(attackAbilityLimitReached(inDefence)).toBe(false);
  });

  it('只有 2 项时仍可继续选第 3 项', () => {
    const target = record({ attackAbilities: ['ability.fast', 'ability.brutal'] });
    expect(attackAbilityLimitReached(target)).toBe(false);
    expect(canActivateAttackAbility(target, 'ability.paralyse')).toBe(true);
  });

  it('黑夜之子归防御、不占用攻击能力三槽', () => {
    const target = record({
      attackAbilities: ['ability.fast', 'ability.brutal', 'ability.steal', 'def.nightChild'],
    });
    expect(selectedAttackAbilityIds(target)).toEqual(['ability.fast', 'ability.brutal', 'ability.steal']);
    expect(attackAbilityLimitReached(target)).toBe(true);
  });
});
