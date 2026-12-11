/**
 * 2026-12-10：烘焙贴图（图标+数字整图）不能再按原始图标 visible 尺寸放大。
 *
 * 这里用守卫的历史尺寸（烘焙 208×248、原始图标 52×62）做通用回归；
 * 守卫的错误烘焙版已于 2026-12-10 删除，但护甲/攻击等其它烘焙贴图仍走同一函数。
 */
import { describe, expect, it } from 'vitest';
import { bakedIconDrawRect } from '../src/core/renderer';
import { getIcon } from '../src/core/icons';
import type { Placement } from '../src/core/types';

const placement: Placement = {
  key: 'def.guard.2',
  iconId: 'def.guard',
  x: 277,
  y: 79,
  width: 91,
  height: 87,
  value: '2',
  z: 20,
};

describe('烘焙图标尺寸（2026-12-10）', () => {
  it('守卫烘焙图 208×248 按 placement 整体缩放，而不是按 52×62 可见区放大', () => {
    const rect = bakedIconDrawRect(208, 248, placement, getIcon('def.guard'));
    expect(rect.width).toBeCloseTo(73, 0);
    expect(rect.height).toBeCloseTo(87, 0);
    expect(rect.width).toBeLessThan(100);
    expect(rect.height).toBeLessThan(100);
  });

  it('无 renderScale 时居中放进 placement', () => {
    const rect = bakedIconDrawRect(208, 248, placement, undefined);
    expect(rect.x + rect.width / 2).toBeCloseTo(placement.x + placement.width / 2, 3);
    expect(rect.y + rect.height / 2).toBeCloseTo(placement.y + placement.height / 2, 3);
  });
});
