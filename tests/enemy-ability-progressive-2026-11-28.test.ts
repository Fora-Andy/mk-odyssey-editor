/**
 * 右侧能力（2026-11-28 作者新规则）：
 *   - 三项使用同一整体缩放，不逐个缩放；
 *   - 第一项略低于中线，第二／三项相对第一项 ±28°，全部在固定安全区内；
 *   - 单图标仍为 100%、右侧正中心；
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
          const tilt = result.placements[0].angle;
          expect(tilt).toBeGreaterThanOrEqual(0);
          expect(tilt).toBeLessThanOrEqual(22);
          expect(result.placements[1].angle - tilt).toBeCloseTo(RIGHT_ABILITY_HALF_ANGLE, 9);
          if (count === 3) expect(tilt - result.placements[2].angle).toBeCloseTo(RIGHT_ABILITY_HALF_ANGLE, 9);
          expect(result.placements[0].center.y).toBeGreaterThanOrEqual(230.5 - 0.5);
          expect(result.placements[0].center.y).toBeLessThanOrEqual(270);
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

  it('三项按数量整体缩放：第 2／3 项尺度和角度由同一组参数决定，不逐个缩放', () => {
    const two = solveRightAbilityLayout(['ability.fast', 'ability.assassinate']);
    const three = solveRightAbilityLayout(['ability.fast', 'ability.assassinate', 'ability.brutal']);
    expect(two.placements.map((p) => scaleOf(p.iconId, p.box.width))[0])
      .toBeCloseTo(scaleOf(two.placements[1].iconId, two.placements[1].box.width), 9);
    expect(three.placements.map((p) => scaleOf(p.iconId, p.box.width))[0])
      .toBeCloseTo(scaleOf(three.placements[2].iconId, three.placements[2].box.width), 9);
    // 两项通常可比三项更大（作者选择“按数量放大”）。
    expect(scaleOf(two.placements[0].iconId, two.placements[0].box.width))
      .toBeGreaterThanOrEqual(scaleOf(three.placements[0].iconId, three.placements[0].box.width) - 1e-9);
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
