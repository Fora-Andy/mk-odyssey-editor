/** 左侧攻击共线与裁切圆诊断：只读当前布局，不生成正式卡面。 */
import { ATTACK_ICON, genericAttackLayout } from '../../../src/types/enemy/attack-geometry';
import { buildEnemyViewModel } from '../../../src/types/enemy/adapter';
import { GHOST } from '../../../src/data/enemies';
import {
  circleGapOfBounds,
  isInsideSafeCircle,
  shapeOverlapRatio,
  visibleBoundsOf,
} from '../../../src/core/geometry';
import type { AttackElement, EnemyRecord } from '../../../src/core/types';

const elements: AttackElement[] = ['physical', 'fire', 'ice', 'coldfire', 'poison', 'mental'];
for (const first of elements) {
  for (const second of elements) {
    const attacks = [first, second].map((element, i) => ({ element, value: i + 1 }));
    const result = genericAttackLayout(attacks);
    const bounds = attacks.map((a, i) => visibleBoundsOf(ATTACK_ICON[a.element]!, result.boxes[i]!)!);
    const overlap = shapeOverlapRatio(bounds[0], bounds[1]);
    console.log(
      `${first}+${second}: dx=${(bounds[1].center.x - bounds[0].center.x).toFixed(2)}`,
      `centers=${bounds.map((b) => `${b.center.x.toFixed(1)},${b.center.y.toFixed(1)}`).join('/')}`,
      `gap=${bounds.map((b) => circleGapOfBounds(b).toFixed(1)).join('/')}`,
      `overlap=${(overlap * 100).toFixed(1)}%`,
      `safe=${bounds.every(isInsideSafeCircle)} issues=${result.issues.length}`,
    );
  }
}

const { overrides, slotIcons, decorations, ...rest } = GHOST;
const cases: [string, AttackElement[]][] = [
  ['13', ['fire', 'ice']],
  ['18', ['physical', 'physical', 'physical']],
  ['59', ['fire', 'ice']],
  ['65', ['physical', 'physical']],
  ['68', ['fire', 'ice', 'physical']],
  ['75', ['fire', 'coldfire', 'ice']],
];
for (const [id, list] of cases) {
  const record: EnemyRecord = {
    ...rest,
    attacks: list.map((element, i) => ({ element, value: i + 1, abilities: [] })),
  };
  if (id === '59') record.attackAbilities = ['ability.assassinate', 'ability.steal', 'ability.evolve'];
  if (id === '65') {
    record.attackAbilities = ['ability.steal'];
    record.defence = { resistances: ['fire', 'ice', 'physical'], abilities: ['def.barrier'] };
  }
  const { vm } = buildEnemyViewModel(record);
  const attacks = vm.placements.filter((p) => /^attack\.\d+$/.test(p.key));
  console.log(`signature ${id}:`, attacks.map((p) => {
    const b = visibleBoundsOf(p.iconId, p)!;
    return `${p.iconId} center=${b.center.x.toFixed(2)},${b.center.y.toFixed(2)} gap=${circleGapOfBounds(b).toFixed(2)} safe=${isInsideSafeCircle(b)}`;
  }).join(' | '));
}
