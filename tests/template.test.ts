import { describe, expect, it } from 'vitest';
import { buildTemplateCsv, TEMPLATE_HEADERS, TEMPLATE_ROWS } from '../src/core/import/template';
import { parseCsvTable } from '../src/core/import/csv';
import { importFactTable } from '../src/core/import/factTable';

describe('标准模板', () => {
  it('带 BOM、表头与两行示例', () => {
    const csv = buildTemplateCsv();
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const table = parseCsvTable(csv);
    expect(table.header).toEqual([...TEMPLATE_HEADERS]);
    expect(table.rows).toHaveLength(TEMPLATE_ROWS.length);
    expect(table.rows[0]['名称']).toContain('示例');
  });

  it('示例行本身能通过旧表导入器（白名单自洽）', () => {
    const result = importFactTable(buildTemplateCsv());
    expect(result.records).toHaveLength(2);
    expect(result.issues).toEqual([]);
    const first = result.records[0];
    expect(first.attacks).toHaveLength(2);
    expect(first.defence.guard).toBe(2);
    expect(first.attackAbilities).toEqual(['ability.fast', 'ability.brutal']);
    expect(first.summons).toEqual([{ color: 'green', count: 0 }]);
    const second = result.records[1];
    expect(second.armour).toMatchObject({ value: 3, variant: 'escape', second: 6 });
    expect(second.rewards.sect).toBe('sect.dark');
    expect(second.rewards.spiderWebs).toBe(1);
  });
});
