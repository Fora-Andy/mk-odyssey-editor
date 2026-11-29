import { describe, expect, it } from 'vitest';
import { ENEMIES, GHOST } from '../src/data/enemies';
import { validateEnemyCollection, validateEnemyRecord } from '../src/core/schema';

describe('schema 技术校验', () => {
  it('01 鬼魂通过校验', () => {
    const result = validateEnemyRecord(GHOST);
    expect(result.ok).toBe(true);
  });

  it('遁逸缺第二值被拒绝', () => {
    const bad = { ...GHOST, armour: { value: 6, variant: 'escape' } };
    const result = validateEnemyRecord(bad);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.some((i) => i.message.includes('第二个护甲值'))).toBe(true);
    }
  });

  it('允许无攻击段（纯触发/地点类敌人）', () => {
    const record = { ...GHOST, attacks: [] };
    expect(validateEnemyRecord(record).ok).toBe(true);
  });

  it('id / 编号重复被集合校验捕获', () => {
    const issues = validateEnemyCollection([GHOST, { ...GHOST }]);
    expect(issues.map((i) => i.message).join()).toContain('id 重复');
    expect(issues.map((i) => i.message).join()).toContain('编号重复');
  });

  it('显式 0 合法（召唤 0）', () => {
    const result = validateEnemyRecord(GHOST);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.summons[0].count).toBe(0);
  });

  it('四张黄金样本全部通过校验，且 id/编号不重复', () => {
    for (const record of ENEMIES) {
      const result = validateEnemyRecord(record);
      expect(result.ok, `${record.name}: ${result.ok ? '' : JSON.stringify(result.issues)}`).toBe(true);
    }
    expect(validateEnemyCollection(ENEMIES)).toEqual([]);
  });
});
