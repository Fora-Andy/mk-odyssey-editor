/** 左侧攻击全组合验收：每个召唤场景独立成测试文件，便于 Vitest 多 worker 并行。 */
import { expect, it } from 'vitest';
import { auditLayout, makeObstacles, sequences } from '../scripts/attack-audit-helpers';
import { genericAttackLayout } from '../src/types/enemy/attack-geometry';

const inputs = (elements: ReturnType<typeof sequences>[number]) =>
  elements.map((element, index) => ({ element, value: [2, 1, 1][index] }));

export function defineExhaustiveScenario(summons: 0 | 1 | 2): void {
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
