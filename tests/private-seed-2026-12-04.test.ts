/**
 * 个人数据自动装载的判定逻辑（2026-12-04）：
 * 只补「没动过」的草稿——localStorage 为空、仍是内置示例或已损坏；已有编辑一律不覆盖。
 */
import { describe, expect, it } from 'vitest';
import { isUntouched, storedRecordIds, validPrivatePayload } from '../src/core/private-seed';
import { ENEMIES } from '../src/data/enemies';
import { ACTION_SAMPLES } from '../src/data/actions';
import { SPELL_SAMPLES, UNIT_SAMPLES } from '../src/core/cards/samples';

const sampleProject = JSON.stringify({ version: 1, savedAt: '2026-12-04T00:00:00.000Z', records: ENEMIES });
const privateProject = JSON.stringify({ version: 1, records: [{ ...ENEMIES[0], id: 'private-1' }] });

describe('个人数据自动装载：只补没动过的草稿', () => {
  it('localStorage 为空时可以写', () => {
    for (const kind of ['enemies', 'actions', 'spells', 'units'] as const) expect(isUntouched(kind, null)).toBe(true);
  });

  it('仍是内置示例时可以写', () => {
    expect(isUntouched('enemies', sampleProject)).toBe(true);
    expect(isUntouched('actions', JSON.stringify(ACTION_SAMPLES))).toBe(true);
    expect(isUntouched('spells', JSON.stringify(SPELL_SAMPLES))).toBe(true);
    expect(isUntouched('units', JSON.stringify(UNIT_SAMPLES))).toBe(true);
  });

  it('已有个人草稿或改动过时不覆盖', () => {
    expect(isUntouched('enemies', privateProject)).toBe(false);
    expect(isUntouched('actions', JSON.stringify([...ACTION_SAMPLES, { ...ACTION_SAMPLES[0], id: 'mine' }]))).toBe(false);
    expect(isUntouched('spells', JSON.stringify(SPELL_SAMPLES.slice(0, 3)))).toBe(false);
    expect(isUntouched('units', JSON.stringify([]))).toBe(false);
  });

  it('损坏的 JSON 视为没动过（允许用个人数据修复）', () => {
    expect(isUntouched('spells', '{oops')).toBe(true);
  });

  it('storedRecordIds 只接受对应类别的存法', () => {
    expect(storedRecordIds('enemies', sampleProject)).toEqual(ENEMIES.map((record) => record.id));
    expect(storedRecordIds('actions', JSON.stringify(ACTION_SAMPLES))).toEqual(ACTION_SAMPLES.map((record) => record.id));
    expect(storedRecordIds('enemies', JSON.stringify([{ id: 'x' }]))).toBeNull();
    expect(storedRecordIds('actions', JSON.stringify({ records: [] }))).toBeNull();
    expect(storedRecordIds('units', 'not json')).toBeNull();
  });

  it('validPrivatePayload 拒绝形态不对的数据', () => {
    expect(validPrivatePayload('enemies', JSON.stringify({ version: 1, records: [{ id: 'a' }] }))).not.toBeNull();
    expect(validPrivatePayload('enemies', JSON.stringify([{ id: 'a' }]))).toBeNull();
    expect(validPrivatePayload('actions', JSON.stringify([{ id: 'a' }]))).not.toBeNull();
    expect(validPrivatePayload('actions', JSON.stringify({ id: 'a' }))).toBeNull();
    expect(validPrivatePayload('spells', JSON.stringify([]))).toBeNull();
    expect(validPrivatePayload('units', 'not json')).toBeNull();
  });
});
