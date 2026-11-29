/** 作者规则：先规整、再尽可能大；只保护数字，完整外轮廓必须留在安全圆。 */
import { describe, expect, it } from 'vitest';
import { auditLayout, makeObstacles, sequences, SUMMON_COUNTS } from '../scripts/attack-audit-helpers';
import { genericAttackLayout } from '../src/types/enemy/attack-geometry';
import { attackGlyphCoverageOf, attackGlyphOverlapRatio } from '../src/types/enemy/attack-collision';
import { boxForVisibleCenter, visibleBoundsOf } from '../src/core/geometry';

const inputs = (elements: ReturnType<typeof sequences>[number]) =>
  elements.map((element, index) => ({ element, value: [2, 1, 1][index] }));

describe('左侧攻击全组合：258 组 × 三种召唤场景', () => {
  for (const summons of SUMMON_COUNTS) {
    it(`${summons} 召唤：全部有序元素组合通过统一结构、红圈及数字检查`, () => {
      const obstacles = makeObstacles(summons);
      const failures: { combination: string; errors: string[] }[] = [];
      let checked = 0;
      for (const count of [1, 2, 3]) for (const elements of sequences(count)) {
        const result = genericAttackLayout(inputs(elements), { obstacles });
        const audit = auditLayout(elements, result, obstacles);
        if (audit.errors.length) failures.push({ combination: elements.join('+'), errors: audit.errors });
        checked++;
      }
      expect(checked).toBe(258);
      expect(failures).toEqual([]);
    }, 180_000);
  }
});

describe('数字像素坐标回归', () => {
  const at = (iconId: string, x: number, y: number) => {
    const box = boxForVisibleCenter(iconId, { width: 129, height: 133 }, { x, y })!;
    return { iconId, box, bounds: visibleBoundsOf(iconId, box)!, value: 7, protectAllDigits: false };
  };

  it('不同位置与缩放必须换算到同一设计画布，禁止同索引误比', () => {
    const fire = at('attack.fire', 100, 150);
    const nearIce = at('attack.ice', 85, 245);
    const farIce = at('attack.ice', 330, 320);
    expect(attackGlyphCoverageOf(fire, farIce)).toBe(0);
    expect(attackGlyphOverlapRatio(fire, farIce)).toBe(0);
    expect(attackGlyphCoverageOf(fire, nearIce)).toBeLessThanOrEqual(0.01001);
    const coincident = at('attack.fire', 100, 150);
    expect(attackGlyphOverlapRatio(fire, coincident)).toBeGreaterThan(0.99);
    expect(attackGlyphCoverageOf(fire, coincident)).toBeGreaterThan(0.99);
  });

  it('召唤障碍必须声明实际烘焙值，并命中真实字形而非空表', () => {
    const summon = makeObstacles(1).find((obstacle) => obstacle.key === 'summon.0');
    expect(summon?.iconId).toBe('summon.token.green.0');
    expect(summon?.value).toBe('0');
    expect(summon?.box).toBeDefined();
    const target = {
      iconId: summon!.iconId!,
      box: summon!.box!,
      bounds: summon!.bounds,
      value: summon!.value,
    };
    expect(attackGlyphCoverageOf(target, target)).toBeGreaterThan(0.99);
  });
});
