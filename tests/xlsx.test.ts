import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { buildTemplateXlsx } from '../src/core/import/xlsx';
import { importXlsx } from '../src/core/import/xlsx-import';
import { TEMPLATE_HEADERS, TEMPLATE_ROWS } from '../src/core/import/template';
import { parseCsvTable } from '../src/core/import/csv';

describe('XLSX 标准模板', () => {
  it('包含两个工作表与必要部件', async () => {
    const data = await buildTemplateXlsx();
    const zip = await JSZip.loadAsync(data);
    const names = Object.keys(zip.files);
    expect(names).toContain('xl/workbook.xml');
    expect(names).toContain('xl/worksheets/sheet1.xml');
    expect(names).toContain('xl/worksheets/sheet2.xml');
    expect(names).toContain('xl/styles.xml');
    const workbook = await zip.file('xl/workbook.xml')!.async('string');
    expect(workbook).toContain('name="敌人"');
    expect(workbook).toContain('name="字典与填写说明"');
  });

  it('SheetJS 能读出表头与示例行', async () => {
    const data = await buildTemplateXlsx();
    const wb = XLSX.read(data, { type: 'array' });
    expect(wb.SheetNames).toEqual(['敌人', '字典与填写说明']);
    const rows = XLSX.utils.sheet_to_json<string[]>(wb.Sheets['敌人'], { header: 1 });
    expect(rows[0]).toEqual([...TEMPLATE_HEADERS]);
    expect(rows[1][1]).toContain('示例');
    expect(rows).toHaveLength(1 + TEMPLATE_ROWS.length);
    const dict = XLSX.utils.sheet_to_json<string[]>(wb.Sheets['字典与填写说明'], { header: 1 });
    expect(dict[0]).toEqual(['字段', '允许值', '说明']);
    expect(dict.length).toBeGreaterThan(5);
  });

  it('导出的数值列是数字而不是文本', async () => {
    const data = await buildTemplateXlsx();
    const wb = XLSX.read(data, { type: 'array' });
    const sheet = wb.Sheets['敌人'];
    const cell = sheet['E2']; // 护甲 = 4
    expect(cell && cell.t).toBe('n');
    expect(cell && cell.v).toBe(4);
  });

  it('模板 CSV 与 XLSX 的表头一致', async () => {
    const data = await buildTemplateXlsx();
    const wb = XLSX.read(data, { type: 'array' });
    const rows = XLSX.utils.sheet_to_json<string[]>(wb.Sheets['敌人'], { header: 1 });
    expect(rows[0]).toEqual([...TEMPLATE_HEADERS]);
    expect(parseCsvTable('\uFEFF' + rows.map((r) => r.join(',')).join('\n')).header).toEqual([
      ...TEMPLATE_HEADERS,
    ]);
  });

  it('XLSX 导入器能直接吃这份模板', async () => {
    const data = await buildTemplateXlsx();
    const result = importXlsx(data);
    expect(result.total).toBe(TEMPLATE_ROWS.length);
    expect(result.records).toHaveLength(TEMPLATE_ROWS.length);
    expect(result.issues).toEqual([]);
    expect(result.records[0].attacks).toHaveLength(2);
    expect(result.records[1].armour).toMatchObject({ variant: 'escape', second: 6 });
  });
});
