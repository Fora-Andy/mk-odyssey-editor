/**
 * 右侧能力（2026-11-28 作者新规则，2026-12-11 顺序/数量修正）：
 *   - 三项使用同一整体缩放，不逐个缩放；
 *   - 顺序 middle → bottom → top：第 1 项中、第 2 项中偏下、第 3 项中偏上；
 *   - 2 项按 middle/bottom 两槽独立放大（第 1 项严格 y=230.5），不套 3 项模板；
 *   - 单图标仍为 100%、右侧正中心；全部在固定安全区内；
 *   - 安全区边缘允许被防御／奖励遮住一点点。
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
  RIGHT_ABILITY_HALF_ANGLE,
  RIGHT_ABILITY_SAFE_ZONE,
  solveRightAbilityLayout,
} from '../src/types/enemy/ability-geometry';

const SEQUENCES = [
  ['ability.fast', 'ability.assassinate', 'ability.brutal'],
  ['ability.steal', 'ability.evolve', 'ability.assassinate'],
  ['ability.brutal', 'ability.heavy', 'ability.incite'],
  ['ability.fast', 'ability.poison', 'ability.vampire'],
];

function scaleOf(iconId: string, width: number): number {
  return width / ABILITY_REFERENCE[iconId].width;
}

function contentOcclusion(bounds: ReturnType<typeof visibleBoundsOf>, obstacles = RIGHT_ABILITY_SAFE_ZONE): number {
  if (!bounds) return 0;
  return Math.max(0, ...obstacles.map((obstacle) => shapeCoveredRatio(bounds, obstacle.bounds)));
}

describe('2026-11-28 右侧能力固定对称模板', () => {
  for (const icons of SEQUENCES) {
    for (const count of [1, 2, 3]) {
      it(`${icons.slice(0, count).join(' + ')}：全组同尺度、固定对称角、安全区可读`, () => {
        const result = solveRightAbilityLayout(icons.slice(0, count));
        expect(result.issues, icons.slice(0, count).join('+')).toEqual([]);
        expect(result.placements).toHaveLength(count);
        const scales = result.placements.map((p) => scaleOf(p.iconId, p.box.width));
        for (const scale of scales) expect(scale).toBeCloseTo(scales[0], 9);
        if (count === 1) {
          expect(scales[0]).toBeCloseTo(1, 9);
          expect(result.placements[0].angle).toBe(0);
          expect(result.placements[0].center.y).toBeCloseTo(230.5, 6);
        } else {
          expect(scales[0]).toBeGreaterThanOrEqual(0.55 - 1e-9);
          expect(scales[0]).toBeLessThanOrEqual(1 + 1e-9);
          // 2026-12-11：槽位按选择顺序 middle → bottom → top（中/下/上）。
          const tilt = result.placements[0].angle;
          expect(tilt).toBeGreaterThanOrEqual(0);
          expect(tilt).toBeLessThanOrEqual(22);
          expect(result.placements[1].angle - result.placements[0].angle).toBeCloseTo(RIGHT_ABILITY_HALF_ANGLE, 9);
          if (count === 3) expect(result.placements[0].angle - result.placements[2].angle).toBeCloseTo(RIGHT_ABILITY_HALF_ANGLE, 9);
          expect(result.placements[1].center.y).toBeGreaterThan(result.placements[0].center.y);
          if (count === 3) expect(result.placements[2].center.y).toBeLessThan(result.placements[0].center.y);
        }
        const shapes = result.placements.map((p) => visibleBoundsOf(p.iconId, p.box)!);
        for (const shape of shapes) {
          expect(isInsideSafeCircle(shape)).toBe(true);
          expect(circleGapOfBounds(shape)).toBeCloseTo(3, 1);
          expect(contentOcclusion(shape)).toBeLessThanOrEqual(0.06 + 1e-9);
        }
        for (let i = 0; i < shapes.length; i += 1) {
          for (let j = i + 1; j < shapes.length; j += 1) {
            expect(shapeOverlapRatio(shapes[i], shapes[j]), `${result.placements[i].iconId}×${result.placements[j].iconId}`)
              .toBeLessThanOrEqual(ABILITY_PAIR_OVERLAP + 1e-9);
          }
        }
      });
    }
  }

  it('2 项独立按两槽放大：比 3 项大，第 1 项在中线附近，第 2 项在中偏下', () => {
    const two = solveRightAbilityLayout(['ability.fast', 'ability.assassinate']);
    const three = solveRightAbilityLayout(['ability.fast', 'ability.assassinate', 'ability.brutal']);
    expect(two.issues).toEqual([]);
    expect(two.placements).toHaveLength(2);
    expect(two.placements.map((p) => p.slot)).toEqual(['middle', 'bottom']);
    // 2026-12-11：2 项不再套 3 项模板，按两槽独立求解、整体更大。
    expect(two.scale).toBeGreaterThan(three.scale);
    // 第 1 项仍在中线附近（大图标允许略低），不再被 3 项模板整体下移。
    expect(two.placements[0].center.y).toBeGreaterThanOrEqual(230.5 - 1e-6);
    expect(two.placements[0].center.y).toBeLessThanOrEqual(260);
    expect(two.placements[1].center.y).toBeGreaterThan(two.placements[0].center.y);
    const scales = two.placements.map((p) => scaleOf(p.iconId, p.box.width));
    expect(scales[0]).toBeCloseTo(scales[1], 9);
  });

  it('作者反馈同状态（2 防、刺杀→迅捷→残暴）：三项同尺度且不压主体', () => {
    const result = solveRightAbilityLayout(['ability.assassinate', 'ability.fast', 'ability.brutal']);
    expect(result.issues).toEqual([]);
    expect(result.scale).toBeGreaterThanOrEqual(0.8);
    const shapes = result.placements.map((p) => visibleBoundsOf(p.iconId, p.box)!);
    for (let i = 0; i < shapes.length; i += 1) {
      for (let j = i + 1; j < shapes.length; j += 1) {
        expect(shapeOverlapRatio(shapes[i], shapes[j])).toBeLessThanOrEqual(ABILITY_PAIR_OVERLAP + 1e-9);
      }
    }
    for (const shape of shapes) expect(contentOcclusion(shape)).toBeLessThanOrEqual(ABILITY_CONTENT_OCCLUSION + 1e-9);
  });
});
