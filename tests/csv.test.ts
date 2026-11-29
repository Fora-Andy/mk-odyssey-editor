import { describe, expect, it } from 'vitest';
import { parseCsv, parseCsvTable } from '../src/core/import/csv';

describe('CSV 解析', () => {
  it('处理引号、逗号、换行与 BOM', () => {
    const text = '\uFEFFa,b,c\r\n"x,1","y\nline",z\r\n';
    expect(parseCsv(text)).toEqual([
      ['a', 'b', 'c'],
      ['x,1', 'y\nline', 'z'],
    ]);
  });

  it('转义双引号', () => {
    expect(parseCsv('"a""b",c')[0]).toEqual(['a"b', 'c']);
  });

  it('按表头映射为对象', () => {
    const table = parseCsvTable('编号,名称\n01,鬼魂\n');
    expect(table.header).toEqual(['编号', '名称']);
    expect(table.rows).toEqual([{ 编号: '01', 名称: '鬼魂' }]);
  });

  it('忽略全空行', () => {
    expect(parseCsv('a,b\n,\n1,2\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
});
