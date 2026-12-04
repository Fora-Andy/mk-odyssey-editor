/**
 * 召唤板块颜色（作者 2026-12-04）：只允许绿、棕、蓝三种。
 * 旧记录里的紫／灰／红／白在载入时归并到这三种。
 */
import { describe, expect, it } from 'vitest';
import { SUMMON_COLORS, SUMMON_COLOR_LABEL, normalizeSummonColor } from '../src/core/summon/types';
import { SUMMON_TILE_SAMPLES } from '../src/data/summon-tiles';

describe('召唤板块：颜色只有绿 / 棕 / 蓝', () => {
  it('可选颜色正好三种，顺序为绿、棕、蓝', () => {
    expect(SUMMON_COLORS).toEqual(['green', 'brown', 'blue']);
    expect(Object.keys(SUMMON_COLOR_LABEL)).toEqual(['green', 'brown', 'blue']);
    expect(SUMMON_COLOR_LABEL.green.zh).toBe('绿');
    expect(SUMMON_COLOR_LABEL.brown.zh).toBe('棕');
    expect(SUMMON_COLOR_LABEL.blue.zh).toBe('蓝');
    expect(SUMMON_COLOR_LABEL.green.en).toBe('Green');
    expect(SUMMON_COLOR_LABEL.brown.en).toBe('Brown');
    expect(SUMMON_COLOR_LABEL.blue.en).toBe('Blue');
  });

  it('三种正式颜色原样保留', () => {
    for (const color of SUMMON_COLORS) expect(normalizeSummonColor(color)).toBe(color);
  });

  it('旧颜色按规则归并：紫→蓝、红/灰→棕、白→绿', () => {
    expect(normalizeSummonColor('purple')).toBe('blue');
    expect(normalizeSummonColor('red')).toBe('brown');
    expect(normalizeSummonColor('gray')).toBe('brown');
    expect(normalizeSummonColor('white')).toBe('green');
  });

  it('缺省或未知颜色回落为绿色', () => {
    expect(normalizeSummonColor(undefined)).toBe('green');
    expect(normalizeSummonColor('')).toBe('green');
    expect(normalizeSummonColor('orange')).toBe('green');
  });

  it('示例数据只使用这三种颜色', () => {
    for (const sample of SUMMON_TILE_SAMPLES) {
      expect(SUMMON_COLORS as readonly string[]).toContain(sample.color);
    }
    expect(new Set(SUMMON_TILE_SAMPLES.map((sample) => sample.color)).size).toBeGreaterThanOrEqual(2);
  });
});
