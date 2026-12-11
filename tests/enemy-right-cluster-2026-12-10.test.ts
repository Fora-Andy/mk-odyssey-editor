/**
 * 护甲右侧防御簇：从 2026-12-10 的“按数量搜尺寸”改为 2026-12-11 第一步的
 * “固定可见尺寸 62px + 只整簇平移 + 失败显式化”。
 *
 * 关键约束：
 *   - 1／2／3 枚右侧防御（抗性/右防）统一可见主体最长边 62px；
 *   - **2 枚**使用与左侧镜像的切线倾斜参考中心（左上 → 右下，中心距约 39.5px）；
 *     1／3 枚仍用各自可见中心（3 枚保留作者三角）；
 *   - 只允许整簇平移，不再搜索 scale；攻击能力 `attackAbility.*` 位置/尺寸/中心完全不动；
 *   - 可移动范围只有右上角三防区域（x 248…370，y 48…172），不能拉成长链；
 *   - 固定尺寸 + 所有平移都放不下时返回 undefined，由 adapter 报 `defence.right`，
 *     兜底仍 62px，导出被阻止。
 */
import { describe, expect, it } from 'vitest';
import {
  circleGapOfBounds,
  isInsideSafeCircle,
  shapeCoveredRatio,
  shapeOverlapRatio,
  visibleBoundsOf,
} from '../src/core/geometry';
import { GHOST } from '../src/data/enemies';
import type { EnemyRecord } from '../src/core/types';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { visibleTargetBox } from '../src/types/enemy/defence-layout';
import {
  layoutRightDefenceCluster,
  RIGHT_DEFENCE_ABILITY_OVERLAP,
  RIGHT_DEFENCE_AREA,
  RIGHT_DEFENCE_PAIR_OVERLAP,
  RIGHT_DEFENCE_VISIBLE_SIZE,
} from '../src/types/enemy/right-cluster';

function record(patch: Partial<EnemyRecord> = {}): EnemyRecord {
  const { overrides, slotIcons, decorations, ...rest } = GHOST;
  return {
    ...JSON.parse(JSON.stringify(rest)),
    id: 'test-right-cluster',
    number: '—',
    name: 'test',
    armour: { value: 8, variant: 'none' },
    overrides: undefined,
    slotIcons: undefined,
    decorations: undefined,
    ...patch,
  } as EnemyRecord;
}

const defenceKeys = /^(resist\.\d+|def\.\d+)$/;
const isRightDefence = (vm: ReturnType<typeof buildEnemyViewModel>['vm']) => vm.placements
  .filter((placement) => defenceKeys.test(placement.key))
  .filter((placement) => (visibleBoundsOf(placement.iconId, placement)?.center.x ?? 0) > 230.5)
  .sort((a, b) => (visibleBoundsOf(a.iconId, a)?.center.y ?? 0) - (visibleBoundsOf(b.iconId, b)?.center.y ?? 0));

function abilityOf(vm: ReturnType<typeof buildEnemyViewModel>['vm']) {
  return vm.placements.find((placement) => placement.key === 'attackAbility.0')!;
}

function expectCompact(defence: ReturnType<typeof isRightDefence>, allowAuthorOverlap = false) {
  const shapes = defence.map((placement) => visibleBoundsOf(placement.iconId, placement)!);
  const sizes = shapes.map((shape) => Math.max(shape.rect.width, shape.rect.height));
  expect(sizes[0]).toBeCloseTo(RIGHT_DEFENCE_VISIBLE_SIZE, 1);
  for (const size of sizes) {
    expect(Math.abs(size - sizes[0])).toBeLessThanOrEqual(0.5);
  }
  for (const shape of shapes) {
    expect(isInsideSafeCircle(shape)).toBe(true);
    expect(circleGapOfBounds(shape)).toBeGreaterThanOrEqual(2);
    expect(shape.rect.x).toBeGreaterThanOrEqual(RIGHT_DEFENCE_AREA.left - 0.5);
    expect(shape.rect.x + shape.rect.width).toBeLessThanOrEqual(RIGHT_DEFENCE_AREA.right + 0.5);
    expect(shape.rect.y).toBeGreaterThanOrEqual(RIGHT_DEFENCE_AREA.top - 0.5);
    expect(shape.rect.y + shape.rect.height).toBeLessThanOrEqual(RIGHT_DEFENCE_AREA.bottom + 0.5);
  }
  for (let i = 0; i < shapes.length; i += 1) {
    for (let j = i + 1; j < shapes.length; j += 1) {
      const overlap = shapeOverlapRatio(shapes[i], shapes[j]);
      if (allowAuthorOverlap) {
        // 三防区域放不下三枚完全不重叠的主体；保持作者三角的叠压关系，不进一步加重。
        expect(overlap).toBeLessThanOrEqual(0.45);
      } else {
        expect(overlap).toBeLessThanOrEqual(RIGHT_DEFENCE_PAIR_OVERLAP + 1e-9);
      }
    }
  }
  return shapes;
}

describe('2026-12-10 右侧防御簇：紧凑排布，不碰攻击能力', () => {
  it('2 抗 + 单能力：与左侧镜像的切线倾斜排布；能力位置/尺寸完全不变', () => {
    const target = record({
      defence: { resistances: ['ice', 'physical'], abilities: [] },
      attackAbilities: ['ability.paralyse'],
    });
    const control = record({
      defence: { resistances: [], abilities: [] },
      attackAbilities: ['ability.paralyse'],
    });
    const vm = buildEnemyViewModel(target).vm;
    const controlVm = buildEnemyViewModel(control).vm;
    const defence = isRightDefence(vm);
    expect(defence).toHaveLength(2);
    expect(defence.map((placement) => placement.key)).toEqual(['resist.0', 'resist.1']);
    const shapes = expectCompact(defence, true);

    // 2026-12-11：两枚防御沿右侧切线自然倾斜（左上 → 右下），与左侧两枚镜像一致。
    const [first, second] = shapes.map((shape) => shape.center);
    expect(second.y).toBeGreaterThan(first.y);
    expect(second.x).toBeGreaterThan(first.x);
    expect((second.y - first.y) / (second.x - first.x)).toBeGreaterThan(0.45);
    expect((second.y - first.y) / (second.x - first.x)).toBeLessThan(0.8);
    const leftRecord = record({
      defence: { resistances: [], abilities: ['def.greed', 'def.selfDestruct'] },
    });
    const leftVm = buildEnemyViewModel(leftRecord).vm;
    const leftDefence = leftVm.placements
      .filter((placement) => /^(resist\.\d+|def\.\d+)$/.test(placement.key))
      .map((placement) => visibleBoundsOf(placement.iconId, placement)!)
      .filter((shape) => shape.center.x < 230.5)
      .sort((a, b) => a.center.y - b.center.y);
    expect(leftDefence).toHaveLength(2);
    leftDefence.forEach((shape, index) => {
      expect(461 - shape.center.x).toBeCloseTo(shapes[index].center.x, 1);
      expect(shape.center.y).toBeCloseTo(shapes[index].center.y, 1);
    });

    // “放一起”：两枚的可见外接框必须相交。
    const [a, b] = shapes.map((shape) => shape.rect);
    expect(Math.min(a.x + a.width, b.x + b.width)).toBeGreaterThan(Math.max(a.x, b.x));
    expect(Math.min(a.y + a.height, b.y + b.height)).toBeGreaterThan(Math.max(a.y, b.y));
    expect(Math.hypot(a.x + a.width / 2 - (b.x + b.width / 2), a.y + a.height / 2 - (b.y + b.height / 2)))
      .toBeLessThanOrEqual(48);

    // 核心约束：攻击能力图标完全不动（框和可见中心都与无抗性时一致）。
    const ability = abilityOf(vm);
    const controlAbility = abilityOf(controlVm);
    expect([ability.x, ability.y, ability.width, ability.height])
      .toEqual([controlAbility.x, controlAbility.y, controlAbility.width, controlAbility.height]);
    expect(visibleBoundsOf(ability.iconId, ability)!.center)
      .toEqual(visibleBoundsOf(controlAbility.iconId, controlAbility)!.center);
    expect(vm.layoutIssues ?? []).toEqual([]);
  });

  it('2 抗紧凑的高度不超过右上角区域，不再拉成长链', () => {
    const vm = buildEnemyViewModel(record({
      defence: { resistances: ['ice', 'fire'], abilities: [] },
      attackAbilities: ['ability.fast'],
    })).vm;
    const defence = isRightDefence(vm);
    const shapes = defence.map((placement) => visibleBoundsOf(placement.iconId, placement)!);
    const minY = Math.min(...shapes.map((shape) => shape.rect.y));
    const maxY = Math.max(...shapes.map((shape) => shape.rect.y + shape.rect.height));
    // 作者 2 防区域约 100px 高；这里允许到三防区域底 172，但决不允许沿右侧拉长。
    expect(maxY - minY).toBeLessThanOrEqual(RIGHT_DEFENCE_AREA.bottom - RIGHT_DEFENCE_AREA.top + 1);
    expect(maxY).toBeLessThanOrEqual(RIGHT_DEFENCE_AREA.bottom + 0.5);
  });

  it('三枚防御（无能力）：保持作者三角的三个中心，只统一主体尺寸', () => {
    const vm = buildEnemyViewModel(record({
      defence: { resistances: ['ice', 'fire', 'physical'], abilities: [] },
      attackAbilities: [],
    })).vm;
    const defence = isRightDefence(vm);
    expect(defence).toHaveLength(3);
    expectCompact(defence, true);
    expect(vm.layoutIssues ?? []).toEqual([]);
  });

  it('三枚防御 + 单能力：三枚防御统一，攻击能力仍完全不动', () => {
    const target = record({
      defence: { resistances: ['ice', 'fire', 'physical'], abilities: [] },
      attackAbilities: ['ability.paralyse'],
    });
    const control = record({
      defence: { resistances: [], abilities: [] },
      attackAbilities: ['ability.paralyse'],
    });
    const vm = buildEnemyViewModel(target).vm;
    const defence = isRightDefence(vm);
    expect(defence).toHaveLength(3);
    expectCompact(defence, true);

    const ability = abilityOf(vm);
    const controlAbility = abilityOf(buildEnemyViewModel(control).vm);
    expect([ability.x, ability.y, ability.width, ability.height])
      .toEqual([controlAbility.x, controlAbility.y, controlAbility.width, controlAbility.height]);
  });

  it('1／2／3 枚防御统一 62px（无能力）', () => {
    const cases = [
      ['ice'],
      ['ice', 'fire'],
      ['ice', 'fire', 'physical'],
    ];
    for (const resistances of cases) {
      const vm = buildEnemyViewModel(record({
        defence: { resistances, abilities: [] },
        attackAbilities: [],
      })).vm;
      const defence = isRightDefence(vm);
      expect(defence).toHaveLength(resistances.length);
      expectCompact(defence, true);
      expect(vm.layoutIssues ?? []).toEqual([]);
    }
  });

  it('1 枚防御 + 2 能力：尺寸仍 62，攻击能力完全不动', () => {
    const abilities = ['ability.paralyse', 'ability.fast'];
    const target = record({
      defence: { resistances: ['ice'], abilities: [] },
      attackAbilities: abilities,
    });
    const control = record({
      defence: { resistances: [], abilities: [] },
      attackAbilities: abilities,
    });
    const vm = buildEnemyViewModel(target).vm;
    const controlVm = buildEnemyViewModel(control).vm;
    const defence = isRightDefence(vm);
    expect(defence).toHaveLength(1);
    expectCompact(defence, true);
    expect(vm.layoutIssues ?? []).toEqual([]);
    const boxes = vm.placements.filter((p) => /^attackAbility\./.test(p.key))
      .map((p) => [p.x, p.y, p.width, p.height]);
    const controlBoxes = controlVm.placements.filter((p) => /^attackAbility\./.test(p.key))
      .map((p) => [p.x, p.y, p.width, p.height]);
    expect(boxes).toEqual(controlBoxes);
  });

  it('2 枚防御 + 2 能力：仍为 62，不缩尺寸，攻击能力完全不动', () => {
    const abilities = ['ability.paralyse', 'ability.fast'];
    const target = record({
      defence: { resistances: ['ice', 'physical'], abilities: [] },
      attackAbilities: abilities,
    });
    const control = record({
      defence: { resistances: [], abilities: [] },
      attackAbilities: abilities,
    });
    const vm = buildEnemyViewModel(target).vm;
    const controlVm = buildEnemyViewModel(control).vm;
    const defence = isRightDefence(vm);
    expect(defence).toHaveLength(2);
    expectCompact(defence, true);
    expect(vm.layoutIssues ?? []).toEqual([]);
    const boxes = vm.placements.filter((p) => /^attackAbility\./.test(p.key))
      .map((p) => [p.x, p.y, p.width, p.height]);
    const controlBoxes = controlVm.placements.filter((p) => /^attackAbility\./.test(p.key))
      .map((p) => [p.x, p.y, p.width, p.height]);
    expect(boxes).toEqual(controlBoxes);
  });

  it('3 枚防御 + 2 能力：仍为 62，不出现 71.9/57.8/60.1', () => {
    const abilities = ['ability.paralyse', 'ability.fast'];
    const target = record({
      defence: { resistances: ['ice', 'fire', 'physical'], abilities: [] },
      attackAbilities: abilities,
    });
    const control = record({
      defence: { resistances: [], abilities: [] },
      attackAbilities: abilities,
    });
    const vm = buildEnemyViewModel(target).vm;
    const controlVm = buildEnemyViewModel(control).vm;
    const defence = isRightDefence(vm);
    expect(defence).toHaveLength(3);
    expectCompact(defence, true);
    expect(vm.layoutIssues ?? []).toEqual([]);
    const boxes = vm.placements.filter((p) => /^attackAbility\./.test(p.key))
      .map((p) => [p.x, p.y, p.width, p.height]);
    const controlBoxes = controlVm.placements.filter((p) => /^attackAbility\./.test(p.key))
      .map((p) => [p.x, p.y, p.width, p.height]);
    expect(boxes).toEqual(controlBoxes);
  });

  it('参考位置压到能力、平移后能避开时：只平移不缩放', () => {
    // 真实的已登记组合在参考位置已无重叠；这里合成一个“参考位置被能力压住”的场景，
    // 证明求解器确实会整簇平移，而不是只试偏移 0 就失败/改尺寸。
    const iconId = 'resist.ice';
    const reference = { x: 289.63, y: 102.76 };
    const ability = visibleBoundsOf('ability.fast', { x: 290, y: 40, width: 100, height: 100 })!;
    const referenceBounds = visibleBoundsOf(iconId, visibleTargetBox(iconId, reference, RIGHT_DEFENCE_VISIBLE_SIZE))!;
    expect(shapeCoveredRatio(ability, referenceBounds)).toBeGreaterThan(RIGHT_DEFENCE_ABILITY_OVERLAP);

    const layout = layoutRightDefenceCluster(
      [{ key: 'resist.0', iconId, center: reference }],
      { abilities: [{ key: 'attackAbility.0', bounds: ability }] },
    );
    expect(layout).toBeDefined();
    const shape = layout!.placements[0].bounds;
    expect(shape.center).not.toEqual(reference);
    expect(Math.max(shape.rect.width, shape.rect.height)).toBeCloseTo(RIGHT_DEFENCE_VISIBLE_SIZE, 1);
    expect(shapeCoveredRatio(ability, shape)).toBeLessThanOrEqual(RIGHT_DEFENCE_ABILITY_OVERLAP + 1e-9);
    expect(isInsideSafeCircle(shape)).toBe(true);
    expect(circleGapOfBounds(shape)).toBeGreaterThanOrEqual(2);
    expect(shape.rect.x).toBeGreaterThanOrEqual(RIGHT_DEFENCE_AREA.left - 0.5);
    expect(shape.rect.x + shape.rect.width).toBeLessThanOrEqual(RIGHT_DEFENCE_AREA.right + 0.5);
    expect(shape.rect.y).toBeGreaterThanOrEqual(RIGHT_DEFENCE_AREA.top - 0.5);
    expect(shape.rect.y + shape.rect.height).toBeLessThanOrEqual(RIGHT_DEFENCE_AREA.bottom + 0.5);
  });

  it('防御与攻击能力实际形状重叠超过 1% 时失败，不再缩尺寸', () => {
    const abilityBounds = visibleBoundsOf('ability.fast', {
      x: 270, y: 80, width: 100, height: 103,
    })!;
    const result = layoutRightDefenceCluster(
      [{ key: 'resist.0', iconId: 'resist.ice', center: { x: 300, y: 110 } }],
      { abilities: [{ key: 'attackAbility.0', bounds: abilityBounds }] },
    );
    expect(result).toBeUndefined();
  });

  it('手工布局不参与自动紧凑排布，显式坐标保留', () => {
    const manual = record({
      defence: { resistances: ['ice', 'physical'], abilities: [] },
      attackAbilities: ['ability.paralyse'],
      layoutMode: 'manual',
      overrides: [
        { key: 'resist.0', x: 252, y: 86, width: 63, height: 58 },
        { key: 'resist.1', x: 297, y: 85, width: 63, height: 62 },
      ],
    });
    const { vm } = buildEnemyViewModel(manual);
    const ice = vm.placements.find((placement) => placement.key === 'resist.0')!;
    expect([ice.x, ice.y, ice.width, ice.height]).toEqual([252, 86, 63, 58]);
  });
});
