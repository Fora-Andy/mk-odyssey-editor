import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { ICONS } from '../src/core/icons';
import { validateEnemyRecord } from '../src/core/schema';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { GHOST } from '../src/data/enemies';
import { SUMMON_ATTACK_TYPE_LABEL } from '../src/ui/i18n';

const root = path.resolve('public/assets');

describe('2026-11-29 自毁 / 控偶 / 召唤攻击', () => {
  it('自毁与控偶使用同一张新图标，名称不再有自爆', () => {
    expect(ICONS['def.selfDestruct'].label).toBe('自毁');
    expect(ICONS['def.contraption'].label).toBe('控偶');
    expect(ICONS['def.selfDestruct'].width).toBe(108);
    expect(ICONS['def.selfDestruct'].height).toBe(105);
    expect(ICONS['def.selfDestruct'].content).toEqual({ x: 0, y: 0, width: 92, height: 94 });
    expect(ICONS['def.contraption'].width).toBe(108);
    expect(ICONS['def.contraption'].height).toBe(105);
    expect(ICONS['def.contraption'].content).toEqual({ x: 0, y: 0, width: 92, height: 94 });
    const selfDestruct = fs.readFileSync(path.join(root, ICONS['def.selfDestruct'].asset));
    const contraption = fs.readFileSync(path.join(root, ICONS['def.contraption'].asset));
    expect(selfDestruct.equals(contraption)).toBe(true);
    expect(Object.values(ICONS).some((icon) => icon.label === '自爆')).toBe(false);
  });

  it('召唤攻击的控偶与六色是同一层级的类型；非法类型拒绝', () => {
    const types = ['contraption', 'green', 'brown', 'purple', 'gray', 'red', 'white'] as const;
    for (const type of types) {
      const record = {
        ...GHOST,
        attacks: [{
          element: 'summon' as const,
          value: 0,
          abilities: [],
          summonType: type,
        }],
      };
      expect(validateEnemyRecord(record).ok, type).toBe(true);
      expect(SUMMON_ATTACK_TYPE_LABEL[type]).toBeDefined();
    }
    const invalid = {
      ...GHOST,
      attacks: [{ element: 'summon' as const, value: 0, abilities: [], summonType: 'blue' as never }],
    };
    expect(validateEnemyRecord(invalid).ok).toBe(false);
  });

  it('单段召唤攻击进入攻击槽：控偶用齿轮图标，颜色型用对应圆形图标且不打数字', () => {
    const record = {
      ...GHOST,
      attacks: [{
        element: 'summon' as const,
        value: 0,
        abilities: [],
        summonType: 'white' as const,
      }],
    };
    const { vm, warnings } = buildEnemyViewModel(record);
    expect(warnings.filter((w) => !w.includes('未标定'))).toEqual([]);
    const attack = vm.placements.find((p) => p.key === 'attack.0');
    // 白色召唤攻击 → 白色圆形图标
    expect(attack?.iconId).toBe('attack.summon.white');
    expect(attack?.value).toBe('0');

    const contraption = buildEnemyViewModel({
      ...GHOST,
      attacks: [{ element: 'summon' as const, value: 0, abilities: [], summonType: 'contraption' as const }],
    }).vm.placements.find((p) => p.key === 'attack.0');
    expect(contraption?.iconId).toBe('def.contraption');
    expect(ICONS['def.contraption'].number).toBeUndefined();
  });

  it('类型标签是控偶/绿/棕/紫/灰/红/白，不再有独立颜色字段', () => {
    expect(Object.keys(SUMMON_ATTACK_TYPE_LABEL)).toEqual([
      'contraption', 'green', 'brown', 'purple', 'gray', 'red', 'white',
    ]);
    const record = {
      ...GHOST,
      attacks: [{
        element: 'summon' as const,
        value: 0,
        abilities: [],
        summonType: 'green' as const,
      }],
    };
    expect(validateEnemyRecord(record).ok).toBe(true);
    expect(record.attacks[0]).not.toHaveProperty('summonColor');
    expect(record.attacks[0]).not.toHaveProperty('summonKind');
  });
});
