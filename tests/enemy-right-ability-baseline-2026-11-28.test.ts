/**
 * 右侧能力二期基线（2026-11-28 固化）。
 *
 * 本文件把当前版本的**精确几何**固定下来：作者二期状态的三项缩放／角度／框、
 * 1／2／3 项数量策略、最终 VM 与求解器一致、以及求解缓存不会因外部修改而污染。
 * 任何布局参数（角度、安全区、尺度阈值、排序）变化都必须让本文件失败，
 * 从而提醒修改者同步更新 `docs/基线冻结_2026-11-28_右侧能力二期.md`。
 */
import { describe, expect, it } from 'vitest';
import {
  shapeCoveredRatio,
  shapeOverlapRatio,
  visibleBoundsOf,
} from '../src/core/geometry';
import {
  ABILITY_CONTENT_OCCLUSION,
  ABILITY_PAIR_OVERLAP,
  RIGHT_ABILITY_HALF_ANGLE,
  RIGHT_ABILITY_SAFE_ZONE,
  solveRightAbilityLayout,
} from '../src/types/enemy/ability-geometry';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { GHOST } from '../src/data/enemies';
import type { EnemyRecord } from '../src/core/types';

const AUTHOR_SEQUENCE = ['ability.assassinate', 'ability.fast', 'ability.brutal'];
const REFERENCE: Record<string, number> = {
  'ability.assassinate': 87,
  'ability.fast': 100,
  'ability.brutal': 118,
};

function authorRecord(count: number): EnemyRecord {
  return {
    ...JSON.parse(JSON.stringify(GHOST)),
    id: 'baseline-right-ability',
    number: '—',
    name: 'baseline',
    armour: { value: 1, variant: 'none' },
    attacks: [{ element: 'physical', value: 2, abilities: [] }],
    attackAbilities: AUTHOR_SEQUENCE.slice(0, count),
    defence: { resistances: ['ice', 'physical'], abilities: [] },
    rewards: {},
    summons: [],
    overrides: undefined,
    art: undefined,
  };
}

describe('2026-11-28 二期基线：作者状态精确几何（2026-12-11 恢复固定槽位 middle/bottom/top）', () => {
  it('两项：90%、0°/28°、精确框与中心（第 1 项严格在中线）', () => {
    const result = solveRightAbilityLayout(AUTHOR_SEQUENCE.slice(0, 2));
    expect(result.issues).toEqual([]);
    expect(result.scale).toBeCloseTo(0.9, 9);
    expect(result.placements.map((p) => p.angle)).toEqual([0, 28]);
    expect(result.placements[0].center.y).toBeCloseTo(230.5, 6);
    const expected = [
      { iconId: 'ability.assassinate', x: 340.5471, y: 186.8169, width: 78.3, height: 83.7, cx: 381.6612, cy: 230.5 },
      { iconId: 'ability.fast', x: 317.0307, y: 253.0337, width: 90, height: 92.7, cx: 361.552, cy: 300.1816 },
    ];
    result.placements.forEach((placement, index) => {
      const target = expected[index];
      expect(placement.iconId).toBe(target.iconId);
      expect(placement.box.x).toBeCloseTo(target.x, 2);
      expect(placement.box.y).toBeCloseTo(target.y, 2);
      expect(placement.box.width).toBeCloseTo(target.width, 2);
      expect(placement.box.height).toBeCloseTo(target.height, 2);
      expect(placement.center.x).toBeCloseTo(target.cx, 2);
      expect(placement.center.y).toBeCloseTo(target.cy, 2);
      expect(placement.gap).toBeCloseTo(3, 1);
    });
  });

  it('三项：85%、8°/36°/−20°、精确框与中心', () => {
    const result = solveRightAbilityLayout(AUTHOR_SEQUENCE);
    expect(result.issues).toEqual([]);
    expect(result.scale).toBeCloseTo(0.85, 9);
    expect(result.placements.map((p) => p.angle)).toEqual([8, 36, -20]);
    expect(result.placements.map((p) => p.mode)).toEqual(['standard', 'standard', 'standard']);

    const expected = [
      { iconId: 'ability.assassinate', x: 346.977, y: 211.0707, width: 73.95, height: 79.05, cx: 385.807, cy: 252.327 },
      { iconId: 'ability.fast', x: 311.571, y: 275.4225, width: 85, height: 87.55, cx: 353.6188, cy: 319.9511 },
      { iconId: 'ability.brutal', x: 323.0428, y: 127.5796, width: 100.3, height: 100.3, cx: 375.4854, cy: 177.7296 },
    ];
    result.placements.forEach((placement, index) => {
      const target = expected[index];
      expect(placement.iconId).toBe(target.iconId);
      expect(placement.box.x).toBeCloseTo(target.x, 2);
      expect(placement.box.y).toBeCloseTo(target.y, 2);
      expect(placement.box.width).toBeCloseTo(target.width, 2);
      expect(placement.box.height).toBeCloseTo(target.height, 2);
      expect(placement.center.x).toBeCloseTo(target.cx, 2);
      expect(placement.center.y).toBeCloseTo(target.cy, 2);
      expect(placement.gap).toBeCloseTo(3, 1);
    });
  });

  it('三项按 middle/bottom/top 各差 28°，组内同尺度，项间与安全区遮挡在预算内', () => {
    const result = solveRightAbilityLayout(AUTHOR_SEQUENCE);
    expect(result.placements[1].angle - result.placements[0].angle).toBe(RIGHT_ABILITY_HALF_ANGLE);
    expect(result.placements[0].angle - result.placements[2].angle).toBe(RIGHT_ABILITY_HALF_ANGLE);
    const scales = result.placements.map((p) => p.box.width / REFERENCE[p.iconId]);
    for (const scale of scales) expect(scale).toBeCloseTo(scales[0], 9);

    const shapes = result.placements.map((p) => visibleBoundsOf(p.iconId, p.box)!);
    expect(RIGHT_ABILITY_SAFE_ZONE.length).toBeGreaterThan(0);
    for (let i = 0; i < shapes.length; i += 1) {
      for (let j = i + 1; j < shapes.length; j += 1) {
        expect(shapeOverlapRatio(shapes[i], shapes[j])).toBeLessThanOrEqual(ABILITY_PAIR_OVERLAP + 1e-9);
      }
      for (const obstacle of RIGHT_ABILITY_SAFE_ZONE) {
        expect(shapeCoveredRatio(shapes[i], obstacle.bounds)).toBeLessThanOrEqual(0.06 + 1e-9);
      }
    }
  });

  it('最终 VM：三项同 85%、z=35、框与求解器完全一致、无布局问题', () => {
    const { vm } = buildEnemyViewModel(authorRecord(3));
    const abilities = vm.placements
      .filter((p) => /^attackAbility\.\d+$/.test(p.key))
      .sort((a, b) => Number(a.key.slice(14)) - Number(b.key.slice(14)));
    expect(abilities).toHaveLength(3);
    expect(abilities.map((p) => p.z)).toEqual([35, 35, 35]);
    for (const placement of abilities) {
      expect(placement.width / REFERENCE[placement.iconId]).toBeCloseTo(0.85, 9);
    }
    const solver = solveRightAbilityLayout(AUTHOR_SEQUENCE);
    abilities.forEach((placement, index) => {
      expect(placement.x).toBeCloseTo(solver.placements[index].box.x, 3);
      expect(placement.y).toBeCloseTo(solver.placements[index].box.y, 3);
      expect(placement.width).toBeCloseTo(solver.placements[index].box.width, 3);
      expect(placement.height).toBeCloseTo(solver.placements[index].box.height, 3);
    });
    expect(vm.layoutIssues ?? []).toHaveLength(0);
    expect(ABILITY_CONTENT_OCCLUSION).toBe(0.1);
  });

  it('数量策略：1 项 100%/0°；2 项独立两槽 90%、0°/28°；3 项 85%、8°/36°/−20°', () => {
    const one = solveRightAbilityLayout(AUTHOR_SEQUENCE.slice(0, 1));
    const two = solveRightAbilityLayout(AUTHOR_SEQUENCE.slice(0, 2));
    const three = solveRightAbilityLayout(AUTHOR_SEQUENCE);
    expect(one.scale).toBeCloseTo(1, 9);
    expect(one.placements[0].angle).toBe(0);
    expect(one.placements[0].center.y).toBeCloseTo(230.5, 6);
    // 2026-12-11：2 项不再套 3 槽模板，按 middle/bottom 两槽独立放大。
    expect(two.scale).toBeCloseTo(0.9, 9);
    expect(two.placements.map((p) => p.angle)).toEqual([0, 28]);
    expect(two.placements[0].center.y).toBeCloseTo(230.5, 6);
    expect(two.scale).toBeGreaterThan(three.scale);
    expect(two.placements[0].box).not.toEqual(three.placements[0].box);
    expect(two.placements[1].box).not.toEqual(three.placements[1].box);
    expect(three.scale).toBeCloseTo(0.85, 9);
    expect(three.placements.map((p) => p.angle)).toEqual([8, 36, -20]);
  });

  it('求解缓存是隔离的：修改上一次结果不会污染下一次', () => {
    const first = solveRightAbilityLayout(AUTHOR_SEQUENCE);
    const original = { ...first.placements[0].box };
    first.placements[0].box.x = -999;
    first.placements[0].center.y = -999;
    first.issues.push({ key: 'mutated', reason: 'mutated', combination: 'x' });
    const second = solveRightAbilityLayout(AUTHOR_SEQUENCE);
    expect(second.placements[0].box).toEqual(original);
    expect(second.placements[0].center.y).toBeCloseTo(252.327, 2);
    expect(second.issues).toEqual([]);
  });
});
