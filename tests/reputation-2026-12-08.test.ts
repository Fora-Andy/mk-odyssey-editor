/**
 * 2026-12-08 声誉图标：-3 / -2 / -1 / +1 / +2 / +3，没有 0。
 *
 * 覆盖：取值范围/旧数据归一化、图标素材、schema、adapter 放置、项目载入。
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GHOST } from '../src/data/enemies';
import { getIcon, ICONS } from '../src/core/icons';
import {
  formatReputation,
  normalizeRecordReputation,
  normalizeReputation,
  REPUTATION_VALUES,
} from '../src/core/reputation';
import { enemyRecordSchema, validateEnemyRecord } from '../src/core/schema';
import { migrateEnemyRecord, parseProject, serializeProject } from '../src/core/storage';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';

function withReputation(value: number | undefined) {
  return {
    ...GHOST,
    rewards: { ...GHOST.rewards, ...(value === undefined ? {} : { reputation: value }) },
  };
}

describe('声誉取值：-3..+3，没有 0', () => {
  it('normalizeReputation：0 → 无；±1..±3 保留；越界夹到边界', () => {
    expect(REPUTATION_VALUES).toEqual([-3, -2, -1, 1, 2, 3]);
    expect(normalizeReputation(0)).toBeUndefined();
    expect(normalizeReputation(undefined)).toBeUndefined();
    expect(normalizeReputation('2')).toBeUndefined();
    for (const value of REPUTATION_VALUES) expect(normalizeReputation(value)).toBe(value);
    expect(normalizeReputation(4)).toBe(3);
    expect(normalizeReputation(-4)).toBe(-3);
    expect(normalizeReputation(1.4)).toBe(1);
    expect(formatReputation(3)).toBe('+3');
    expect(formatReputation(-3)).toBe('-3');
  });

  it('normalizeRecordReputation 把旧数据 0 清掉、越界夹到边界', () => {
    expect(normalizeRecordReputation(withReputation(0))).toMatchObject({ rewards: {} });
    expect((normalizeRecordReputation(withReputation(0)) as typeof GHOST).rewards.reputation).toBeUndefined();
    expect((normalizeRecordReputation(withReputation(7)) as typeof GHOST).rewards.reputation).toBe(3);
    expect((normalizeRecordReputation(withReputation(-7)) as typeof GHOST).rewards.reputation).toBe(-3);
  });

  it('schema 直接校验拒绝 0；validateEnemyRecord 先归一化再通过', () => {
    expect(enemyRecordSchema.safeParse(withReputation(0)).success).toBe(false);
    const validated = validateEnemyRecord(withReputation(0));
    expect(validated.ok).toBe(true);
    if (validated.ok) expect(validated.value.rewards.reputation).toBeUndefined();
    const clamped = validateEnemyRecord(withReputation(9));
    expect(clamped.ok).toBe(true);
    if (clamped.ok) expect(clamped.value.rewards.reputation).toBe(3);
  });

  it('项目载入 / 保存会清掉 0，不把 0 留回 localStorage', () => {
    const raw = JSON.stringify({ version: 1, savedAt: new Date().toISOString(), records: [withReputation(0)] });
    const parsed = parseProject(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.project.records[0].rewards.reputation).toBeUndefined();
    const migrated = migrateEnemyRecord(withReputation(0));
    expect(migrated.rewards.reputation).toBeUndefined();
    const saved = JSON.parse(serializeProject([withReputation(0)]));
    expect(saved.records[0].rewards.reputation).toBeUndefined();
  });
});

describe('六个声誉图标：素材与放置', () => {
  it('图标定义齐全，素材存在且尺寸与新图一致', () => {
    for (const value of REPUTATION_VALUES) {
      const icon = getIcon(`reward.reputation.${value}`);
      expect(icon, `reward.reputation.${value}`).toBeTruthy();
      expect(icon!.asset).toBe(
        `enemy/icons/reputation_${value > 0 ? 'plus' : 'minus'}${Math.abs(value)}.png`,
      );
      expect(icon!.width).toBe(75);
      expect(icon!.height).toBe(value > 0 ? 77 : 82);
      const file = path.join('public/assets', icon!.asset);
      expect(fs.existsSync(file), file).toBe(true);
    }
    expect(ICONS['reward.reputation']).toBeTruthy();
  });

  it('adapter：±1..±3 使用对应图片，0 不产生声誉 placement', () => {
    for (const value of REPUTATION_VALUES) {
      const { vm, warnings } = buildEnemyViewModel(withReputation(value));
      const rep = vm.placements.find((p) => p.key === 'reputation');
      expect(rep, `reputation ${value}`).toBeTruthy();
      expect(rep!.iconId).toBe(`reward.reputation.${value}`);
      expect(rep!.value).toBe(String(value));
      expect(warnings.some((w) => w.includes('声誉'))).toBe(false);
    }
    const zero = buildEnemyViewModel(withReputation(0));
    expect(zero.vm.placements.some((p) => p.key === 'reputation')).toBe(false);
  });
});
