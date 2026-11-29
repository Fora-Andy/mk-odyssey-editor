/**
 * 2026-11-28 WP3：右侧能力最终画面回归（作者新规则版）。
 *
 * 全部读取 buildEnemyViewModel() 的**最终生效框**，覆盖作者同状态（2 防、刺杀→迅捷→残暴）、
 * 顶部防御 0／1／2／3、正负声誉、旧 overrides 的自动／手工边界，以及最终终审对
 * 中线偏移、上下顺序、红圈、相互碰撞和安全区遮挡的检查。
 */
import { describe, expect, it } from 'vitest';
import {
  circleGapOfBounds,
  isInsideSafeCircle,
  shapeCoveredRatio,
  shapeOverlapRatio,
  visibleBoundsOf,
} from '../src/core/geometry';
import {
  ABILITY_CONTENT_OCCLUSION,
  ABILITY_PAIR_OVERLAP,
  ABILITY_REFERENCE,
  solveRightAbilityLayout,
} from '../src/types/enemy/ability-geometry';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { GHOST } from '../src/data/enemies';
import type { EnemyRecord, Placement } from '../src/core/types';

const RESISTS = ['ice', 'fire', 'physical'];
const AUTHOR_SEQUENCE = ['ability.assassinate', 'ability.fast', 'ability.brutal'];

function record(options: {
  abilities?: string[];
  resistCount?: number;
  overrides?: EnemyRecord['overrides'];
  layoutMode?: EnemyRecord['layoutMode'];
  rewards?: EnemyRecord['rewards'];
  summons?: EnemyRecord['summons'];
  defence?: EnemyRecord['defence'];
} = {}): EnemyRecord {
  return {
    ...JSON.parse(JSON.stringify(GHOST)),
    id: 'test-right-ability',
    number: '—',
    name: 'test',
    armour: { value: 1, variant: 'none' },
    attacks: [{ element: 'physical', value: 2, abilities: [] }],
    attackAbilities: options.abilities ?? AUTHOR_SEQUENCE,
    defence: options.defence ?? {
      resistances: RESISTS.slice(0, options.resistCount ?? 2),
      abilities: [],
    },
    rewards: options.rewards ?? {},
    summons: options.summons ?? [],
    overrides: options.overrides,
    layoutMode: options.layoutMode,
    art: undefined,
  };
}

function abilitiesOf(vm: ReturnType<typeof buildEnemyViewModel>['vm']): Placement[] {
  return vm.placements
    .filter((placement) => /^attackAbility\.\d+$/.test(placement.key))
    .sort((a, b) => Number(a.key.slice('attackAbility.'.length)) - Number(b.key.slice('attackAbility.'.length)));
}

function box(placement: Placement) {
  return { x: placement.x, y: placement.y, width: placement.width, height: placement.height };
}

function expectFinalReadable(vm: ReturnType<typeof buildEnemyViewModel>['vm'], expectedCount: number) {
  const abilities = abilitiesOf(vm);
  expect(abilities).toHaveLength(expectedCount);
  const shapes = abilities.map((placement) => visibleBoundsOf(placement.iconId, placement)!);
  expect(shapes.every(Boolean)).toBe(true);
  const scales = abilities.map((placement) => placement.width / ABILITY_REFERENCE[placement.iconId].width);
  for (const scale of scales) expect(scale).toBeCloseTo(scales[0], 9);
  if (expectedCount === 1) {
    expect(Math.abs(shapes[0].center.y - 230.5)).toBeLessThanOrEqual(0.5);
    expect(scales[0]).toBeCloseTo(1, 9);
  } else {
    // 第一项允许略低于中线；第 2 项在下、第 3 项在上。
    expect(shapes[0].center.y).toBeGreaterThanOrEqual(230.5 - 0.5);
    expect(shapes[0].center.y).toBeLessThanOrEqual(280);
    if (expectedCount > 1) expect(shapes[1].center.y).toBeGreaterThan(shapes[0].center.y);
    if (expectedCount > 2) expect(shapes[2].center.y).toBeLessThan(shapes[0].center.y);
  }
  for (const shape of shapes) {
    expect(isInsideSafeCircle(shape), '完整可见轮廓应在安全圆内').toBe(true);
    expect(circleGapOfBounds(shape)).toBeGreaterThanOrEqual(2);
  }
  for (let i = 0; i < shapes.length; i += 1) {
    for (let j = i + 1; j < shapes.length; j += 1) {
      expect(shapeOverlapRatio(shapes[i], shapes[j]), `${abilities[i].iconId}×${abilities[j].iconId}`)
        .toBeLessThanOrEqual(ABILITY_PAIR_OVERLAP + 1e-9);
    }
  }
  expect(vm.layoutIssues ?? []).toHaveLength(0);
  return abilities;
}

describe('2026-11-28 右侧能力最终 VM：作者同状态', () => {
  it('2 防 + 刺杀/迅捷/残暴：三项同尺度、对称 ±角、不压主体', () => {
    const { vm } = buildEnemyViewModel(record({ abilities: AUTHOR_SEQUENCE, resistCount: 2 }));
    const abilities = expectFinalReadable(vm, 3);
    expect(abilities.map((p) => p.iconId)).toEqual(AUTHOR_SEQUENCE);
    const scales = abilities.map((p) => p.width / ABILITY_REFERENCE[p.iconId].width);
    expect(scales[0]).toBeGreaterThanOrEqual(0.8);
    // 第一项略低于中线，三项角度对称。
    const solver = solveRightAbilityLayout(AUTHOR_SEQUENCE);
    expect(solver.placements.map((p) => p.mode)).toEqual(['standard', 'standard', 'standard']);
    const tilt = solver.placements[0].angle;
    expect(solver.placements[1].angle - tilt).toBeCloseTo(28, 9);
    expect(tilt - solver.placements[2].angle).toBeCloseTo(28, 9);
    expect(abilities[0].y).toBeGreaterThanOrEqual(0);
    // 残暴与刺杀/迅捷都不允许明显主体交叠。
    for (let i = 0; i < abilities.length; i += 1) {
      for (let j = i + 1; j < abilities.length; j += 1) {
        expect(shapeOverlapRatio(
          visibleBoundsOf(abilities[i].iconId, abilities[i])!,
          visibleBoundsOf(abilities[j].iconId, abilities[j])!,
        )).toBeLessThanOrEqual(ABILITY_PAIR_OVERLAP + 1e-9);
      }
    }
    // 右侧能力图层位于防御之下。
    for (const placement of abilities) expect(placement.z).toBe(35);
  });

  it('最终 VM 与求解器在自动模式完全一致（不渲染另一套框）', () => {
    const { vm } = buildEnemyViewModel(record({ abilities: AUTHOR_SEQUENCE, resistCount: 2 }));
    const abilities = abilitiesOf(vm);
    const solver = solveRightAbilityLayout(AUTHOR_SEQUENCE);
    expect(solver.issues).toEqual([]);
    abilities.forEach((placement, index) => {
      expect(box(placement)).toEqual(solver.placements[index].box);
    });
  });
});

describe('2026-11-28 右侧能力最终 VM：顶部防御与数量', () => {
  const sequences = [
    AUTHOR_SEQUENCE,
    ['ability.steal', 'ability.evolve', 'ability.assassinate'],
    ['ability.fast', 'ability.poison', 'ability.vampire'],
    ['ability.incite', 'ability.heavy', 'def.barrier'],
  ];
  for (const icons of sequences) {
    for (const resistCount of [0, 1, 2, 3]) {
      for (const count of [1, 2, 3]) {
        it(`顶防${resistCount}｜${icons.slice(0, count).join('+')}：最终 VM 同尺度且可读`, () => {
          const { vm } = buildEnemyViewModel(record({
            abilities: icons.slice(0, count),
            resistCount,
          }));
          expectFinalReadable(vm, count);
        });
      }
    }
  }

  it('正／负声誉与顶部三抗交叉时仍不越界、不被声誉遮挡过多', () => {
    for (const reputation of [1, -1] as const) {
      const { vm } = buildEnemyViewModel(record({
        abilities: AUTHOR_SEQUENCE,
        resistCount: 3,
        rewards: { reputation },
      }));
      const abilities = expectFinalReadable(vm, 3);
      const reputationPlacement = vm.placements.find((p) => p.key === 'reputation');
      expect(reputationPlacement).toBeDefined();
      const reputationBounds = visibleBoundsOf(reputationPlacement!.iconId, reputationPlacement!)!;
      for (const placement of abilities) {
        const bounds = visibleBoundsOf(placement.iconId, placement)!;
        expect(shapeCoveredRatio(bounds, reputationBounds)).toBeLessThanOrEqual(ABILITY_CONTENT_OCCLUSION + 1e-9);
      }
    }
  });
});

describe('2026-11-28 右侧能力最终 VM：overrides 自动／手工边界', () => {
  const legacy = [{ key: 'attackAbility.0', x: 311, y: 237, width: 100, height: 103 }];

  it('自动模式忽略旧能力坐标，最终框 = 求解框，并明确告警', () => {
    const { vm, warnings } = buildEnemyViewModel(record({ overrides: legacy }));
    const abilities = abilitiesOf(vm);
    expect(box(abilities[0])).not.toEqual({ x: 311, y: 237, width: 100, height: 103 });
    expect(warnings.some((w) => w.includes('自动布局忽略'))).toBe(true);
    expect(vm.layoutIssues ?? []).toHaveLength(0);
    expectFinalReadable(vm, 3);
  });

  it('手工模式保留旧坐标，但按最终框终审并报告中线偏移与重叠', () => {
    const { vm, warnings } = buildEnemyViewModel(record({
      overrides: legacy,
      layoutMode: 'manual',
    }));
    const abilities = abilitiesOf(vm);
    expect(box(abilities[0])).toEqual({ x: 311, y: 237, width: 100, height: 103 });
    const reasons = (vm.layoutIssues ?? []).map((issue) => issue.reason);
    expect(reasons.some((reason) => reason.includes('第一项偏离水平中线'))).toBe(true);
    expect(reasons.some((reason) => reason.includes('重叠过多'))).toBe(true);
    expect(warnings.some((w) => w.includes('手工布局'))).toBe(true);
  });

  it('手工模式把第一项移出红圈会被最终终审捕获', () => {
    const { vm } = buildEnemyViewModel(record({
      overrides: [{ key: 'attackAbility.0', x: 430, y: 30, width: 100, height: 103 }],
      layoutMode: 'manual',
    }));
    const reasons = (vm.layoutIssues ?? []).map((issue) => issue.reason);
    expect(reasons.some((reason) => reason.includes('越出裁切红圈'))).toBe(true);
  });

  it('手工模式打乱上下顺序会被最终终审捕获', () => {
    const { vm } = buildEnemyViewModel(record({
      overrides: [{ key: 'attackAbility.1', x: 325, y: 100, width: 87, height: 93 }],
      layoutMode: 'manual',
    }));
    const reasons = (vm.layoutIssues ?? []).map((issue) => issue.reason);
    expect(reasons.some((reason) => reason.includes('槽位次序异常'))).toBe(true);
  });

  it('最终终审覆盖底部奖励：手工能力压到蛛网上会报遮挡过多', () => {
    const base = buildEnemyViewModel(record({
      abilities: ['ability.fast'],
      resistCount: 0,
      rewards: { renown: 2, sect: 'sect.element', spiderWebs: 1 },
    })).vm;
    const web = base.placements.find((p) => p.key === 'web')!;
    const { vm } = buildEnemyViewModel(record({
      abilities: ['ability.fast'],
      resistCount: 0,
      rewards: { renown: 2, sect: 'sect.element', spiderWebs: 1 },
      overrides: [{ key: 'attackAbility.0', x: web.x, y: web.y, width: web.width, height: web.height }],
      layoutMode: 'manual',
    }));
    const reasons = (vm.layoutIssues ?? []).map((issue) => issue.reason);
    expect(reasons.some((reason) => reason.includes('遮挡过多'))).toBe(true);
  });
});
