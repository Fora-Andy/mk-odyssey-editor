import { describe, expect, it } from 'vitest';
import {
  deleteRecordAndRenumber,
  insertCopyBelow,
  readRecordNumberFormat,
  removeRecordById,
} from '../src/ui/record-list';

describe('记录删除后的选中位置（2026-12-21）', () => {
  const records = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

  it('删除中间记录后选中原位置的下一条', () => {
    const result = removeRecordById(records, 'b');
    expect(result.records.map((record) => record.id)).toEqual(['a', 'c']);
    expect(result.next?.id).toBe('c');
  });

  it('删除最后一条后回到上一条', () => {
    const result = removeRecordById(records, 'c');
    expect(result.records.map((record) => record.id)).toEqual(['a', 'b']);
    expect(result.next?.id).toBe('b');
  });

  it('删除第一条后选中新的第一条；只剩一条时 next 为空', () => {
    expect(removeRecordById(records, 'a').next?.id).toBe('b');
    const only = removeRecordById([{ id: 'only' }], 'only');
    expect(only.records).toEqual([]);
    expect(only.next).toBeUndefined();
  });

  it('找不到记录时不改动列表', () => {
    const result = removeRecordById(records, 'missing');
    expect(result.records.map((record) => record.id)).toEqual(['a', 'b', 'c']);
    expect(result.next).toBeUndefined();
  });

  describe('删除后连续编号', () => {
    const numbered = [
      { id: 'a', number: 'A01' },
      { id: 'b', number: 'A02' },
      { id: 'c', number: 'A03' },
      { id: 'd', number: 'A04' },
    ];

    it('中间删除后后续编号前移补位', () => {
      const result = deleteRecordAndRenumber(numbered, 'b');
      expect(result.records.map((record) => record.number)).toEqual(['A01', 'A02', 'A03']);
      expect(result.next?.number).toBe('A02');
    });

    it('删除第一条时仍保留原编号起点和前缀', () => {
      const result = deleteRecordAndRenumber(numbered, 'a');
      expect(result.records.map((record) => record.number)).toEqual(['A01', 'A02', 'A03']);
      expect(result.next?.id).toBe('b');
      expect(result.next?.number).toBe('A01');
    });

    it('已有跳号会被整理成连续编号，起点取第一张卡', () => {
      const gap = [
        { id: 'a', number: '60' },
        { id: 'b', number: '62' },
        { id: 'c', number: '64' },
      ];
      const result = deleteRecordAndRenumber(gap, 'b');
      expect(result.records.map((record) => record.number)).toEqual(['60', '61']);
      expect(result.next?.number).toBe('61');
    });

    it('复制记录插入到当前记录下方，并重新连续编号', () => {
      const copy = { id: 'copy', number: 'A02' };
      const result = insertCopyBelow(numbered, 'a', copy);
      expect(result.records.map((record) => record.id)).toEqual(['a', 'copy', 'b', 'c', 'd']);
      expect(result.records.map((record) => record.number)).toEqual(['A01', 'A02', 'A03', 'A04', 'A05']);
      expect(result.copy.number).toBe('A02');
    });

    it('编号格式提取：数字、前缀与补零宽度', () => {
      expect(readRecordNumberFormat([{ number: 'P01' }])).toEqual({ prefix: 'P', width: 2, start: 1 });
      expect(readRecordNumberFormat([{ number: '60' }])).toEqual({ prefix: '', width: 2, start: 60 });
      expect(readRecordNumberFormat([{ number: '01' }])).toEqual({ prefix: '', width: 2, start: 1 });
      expect(readRecordNumberFormat([{ number: '' }])).toBeUndefined();
    });
  });
});
