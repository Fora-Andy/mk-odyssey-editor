import { describe, expect, it } from 'vitest';
import { importFactTable } from '../src/core/import/factTable';
import { validateEnemyRecord } from '../src/core/schema';

const HEADER =
  '编号,名称,颜色,数量,护甲,双甲类型,双甲高值,攻击段,名望,有效名望,声誉,防御能力列表,攻击能力列表,召唤类型,召唤敌人,派系,蜘蛛网,备注,源PSD';

const rows = [
  '01,鬼魂,绿,2,5,,,物理2,3,3,0,冰抗、火抗,迅捷,绿0,—,—,否,双抗,01鬼魂.psd',
  '44,雾中花,棕,1,6,遁逸,12,精神2,3,3,0,遁逸6/12,—,—,—,—,否,双甲,44雾中花.psd',
  '26,圣诞小偷,绿,1,2,,,物理2,1,1,-1,—,—,—,—,—,否,负声誉,26圣诞小偷.psd',
  '25,雷霆守卫,绿,1,2,,,物理2,1,1,0,—（卡面既无城防也无虚设城防图标）,—,—,—,—,否,备注型空值,25雷霆守卫.psd',
];

const csv = [HEADER, ...rows].join('\n');

describe('旧表导入', () => {
  const result = importFactTable(csv);

  it('可解析行全部产出且通过 schema', () => {
    expect(result.total).toBe(4);
    expect(result.records).toHaveLength(4);
    expect(result.issues).toEqual([]);
    for (const record of result.records) {
      const v = validateEnemyRecord(record);
      expect(v.ok, `${record.name}: ${v.ok ? '' : JSON.stringify(v.issues)}`).toBe(true);
    }
  });

  it('单甲/攻击/抗性/迅捷/召唤被正确映射', () => {
    const ghost = result.records.find((r) => r.number === '01')!;
    expect(ghost.armour).toEqual({ value: 5, variant: 'none', second: undefined });
    expect(ghost.attacks).toEqual([{ element: 'physical', value: 2, abilities: [], modifier: undefined }]);
    expect(ghost.defence.resistances).toEqual(['ice', 'fire']);
    expect(ghost.attackAbilities).toEqual(['ability.fast']);
    expect(ghost.summons).toEqual([{ color: 'green', count: 0 }]);
    expect(ghost.rewards.renown).toBe(3);
  });

  it('遁逸双甲与负声誉', () => {
    const flower = result.records.find((r) => r.number === '44')!;
    expect(flower.armour).toMatchObject({ value: 6, variant: 'escape', second: 12 });
    const thief = result.records.find((r) => r.number === '26')!;
    expect(thief.rewards.reputation).toBe(-1);
  });

  it('“—（说明）”视为无防御能力', () => {
    const guard = result.records.find((r) => r.number === '25')!;
    expect(guard.defence).toMatchObject({ resistances: [], abilities: [] });
  });
});

describe('旧表导入：需要人工整理的语法', () => {
  const bad = [
    HEADER,
    '03,寒冰蜘蛛,绿,2,2,,,控偶,2,3,0,冰抗、守卫2,—,绿0+绿1,—,元素,是,控偶攻击,03寒冰蜘蛛.psd',
    '28,恐惧毒行者,绿,1,2,,,物理3,1,1,0,遁逸2/4,迅捷,—,—,议会?,否,派系存疑,28恐惧毒行者.psd',
    '80,驯兽师,灰,1,2,,,物理2,1,1,0,—,召唤攻击（绿圆饼）×2,—,—,—,否,召唤攻击,80驯兽师.psd',
  ].join('\n');

  const result = importFactTable(bad);

  it('控偶作为召唤攻击导入，其余问题行不产生记录', () => {
    expect(result.total).toBe(3);
    expect(result.records).toHaveLength(1);
    expect(result.issues.map((i) => i.field)).toEqual(['派系', '攻击能力列表']);
    expect(result.records[0].number).toBe('03');
    expect(result.records[0].attacks).toEqual([{
      element: 'summon',
      value: 0,
      abilities: [],
      summonType: 'contraption',
    }]);
  });

  it('保留原始值用于人工整理', () => {
    expect(result.issues[0].value).toBe('议会?');
    expect(result.issues[1].value).toBe('召唤攻击（绿圆饼）×2');
  });
});

describe('旧表导入：缺图标只告警', () => {
  const withMissing = [HEADER, '33,心灵蜘蛛,绿,1,2,,,精神2,1,1,0,点燃,—,—,—,—,否,缺图标,33心灵蜘蛛.psd'].join('\n');

  it('记录仍导入，但列出未提取图标', () => {
    const result = importFactTable(withMissing);
    expect(result.records).toHaveLength(1);
    expect(result.issues).toEqual([]);
    expect(result.warnings.some((w) => w.value === 'def.ignite')).toBe(true);
  });
});

describe('旧表导入：编号重复', () => {
  it('第二行同编号被拒绝', () => {
    const dup = [HEADER, rows[0], rows[0]].join('\n');
    const result = importFactTable(dup);
    expect(result.records).toHaveLength(1);
    expect(result.issues.some((i) => i.message === '编号重复')).toBe(true);
  });
});
