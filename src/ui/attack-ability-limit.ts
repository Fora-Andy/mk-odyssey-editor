/** 敌人攻击能力（右侧图标）选择上限：最多 3 项。
 *
 * 2026-12-10 用户反馈：右侧图标最多只能排 3 枚，表单里第 4 次点击必须无反应。
 * 这里把选项清单和计数抽出来，表单与单测共用同一口径；`def.barrier` 虽然可能存在
 * `attackAbilities` 或 `defence.abilities` 任一字段里，都只算一枚。
 */

import type { EnemyRecord } from '../core/types';

export const ATTACK_ABILITY_LIMIT = 3;

/** 表单「攻击能力」区实际显示的选项；顺序即按钮顺序。 */
export const ATTACK_ABILITY_OPTIONS = [
  'ability.fast',
  'ability.assassinate',
  'ability.brutal',
  'ability.timid',
  'ability.steal',
  'ability.evolve',
  'ability.heavy',
  'ability.vampire',
  'ability.paralyse',
  'ability.incite',
  'ability.poison',
  'def.barrier',
] as const;

export type AttackAbilityId = (typeof ATTACK_ABILITY_OPTIONS)[number];

/** 当前记录里、计入右侧三槽的攻击能力（只算表单可选项，不含黑夜之子等防御归类项）。 */
export function selectedAttackAbilityIds(
  record: Pick<EnemyRecord, 'attackAbilities' | 'defence'>,
): string[] {
  const stored = new Set(record.attackAbilities);
  if (record.defence.abilities.includes('def.barrier')) stored.add('def.barrier');
  return ATTACK_ABILITY_OPTIONS.filter((id) => stored.has(id));
}

/** 是否已到 3 项上限；已选中的项仍允许取消。 */
export function attackAbilityLimitReached(
  record: Pick<EnemyRecord, 'attackAbilities' | 'defence'>,
): boolean {
  return selectedAttackAbilityIds(record).length >= ATTACK_ABILITY_LIMIT;
}

/** 点击第 4 个未选项时应静默忽略；取消已选项永远允许。 */
export function canActivateAttackAbility(
  record: Pick<EnemyRecord, 'attackAbilities' | 'defence'>,
  id: string,
): boolean {
  const stored = new Set(record.attackAbilities);
  if (record.defence.abilities.includes('def.barrier')) stored.add('def.barrier');
  if (stored.has(id)) return true;
  return selectedAttackAbilityIds(record).length < ATTACK_ABILITY_LIMIT;
}
