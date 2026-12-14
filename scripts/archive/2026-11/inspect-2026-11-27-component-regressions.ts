import { ENEMIES, GHOST } from '../../../src/data/enemies';
import { buildEnemyViewModel } from '../../../src/types/enemy/adapter';
import { circleGapOfBounds, isInsideSafeCircle, shapeOverlapRatio, visibleBoundsOf } from '../../../src/core/geometry';

for (const record of ENEMIES) {
  const { vm } = buildEnemyViewModel(record);
  console.log(record.number, JSON.stringify(vm.layoutIssues));
}
const { overrides, slotIcons, decorations, ...rest } = GHOST;
const record = {
  ...rest,
  attacks: [
    { element: 'fire' as const, value: 1, abilities: [] },
    { element: 'coldfire' as const, value: 2, abilities: [] },
    { element: 'ice' as const, value: 2, abilities: [] },
  ],
};
const { vm } = buildEnemyViewModel(record);
console.log('75-auto', JSON.stringify(vm.layoutIssues));
const attacks = vm.placements.filter((p) => /^attack\.\d+$/.test(p.key));
console.log(attacks.map((p) => {
  const bounds = visibleBoundsOf(p.iconId, p)!;
  return { key: p.key, box: p, center: bounds.center, gap: circleGapOfBounds(bounds), inside: isInsideSafeCircle(bounds) };
}));
const summon = vm.placements.find((p) => p.key === 'summon.0')!;
for (const attack of attacks) {
  console.log('summon overlap', attack.key, shapeOverlapRatio(visibleBoundsOf(attack.iconId, attack)!, visibleBoundsOf(summon.iconId, summon)!));
}
