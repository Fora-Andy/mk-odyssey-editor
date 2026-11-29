/** 2026-11-27 作者返修：双段可见中心共线 + 自动攻击不得越过裁切圆。 */
import { describe, expect, it } from 'vitest';
import {
  ATTACK_ICON,
  genericAttackLayout,
  type AttackLayoutInput,
} from '../src/types/enemy/attack-geometry';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { auditLayout } from '../scripts/attack-audit-helpers';
import { GHOST } from '../src/data/enemies';
import {
  isInsideSafeCircle,
  visibleBoundsOf,
  type VisibleBounds,
} from '../src/core/geometry';
import type { AttackElement, AttackEntry, EnemyRecord } from '../src/core/types';

const DOUBLE_CASES: AttackElement[][] = [
  ['fire', 'ice'],
  ['ice', 'fire'],
  ['physical', 'fire'],
  ['fire', 'physical'],
  ['physical', 'ice'],
  ['ice', 'physical'],
  ['coldfire', 'ice'],
  ['ice', 'ice'],
];

const TRIPLE_CASES: AttackElement[][] = [
  ['physical', 'fire', 'ice'],
  ['fire', 'coldfire', 'ice'],
  ['fire', 'ice', 'physical'],
  ['physical', 'physical', 'physical'],
];

function inputs(elements: AttackElement[]): AttackLayoutInput[] {
  return elements.map((element, i) => ({ element, value: i + 1 }));
}

function genericBounds(elements: AttackElement[]): { bounds: VisibleBounds[]; issues: unknown[] } {
  const result = genericAttackLayout(inputs(elements));
  const bounds = result.boxes.map((box, i) => visibleBoundsOf(ATTACK_ICON[elements[i]]!, box!)!);
  return { bounds, issues: result.issues };
}

function expectInsideCircle(bounds: VisibleBounds[], label: string): void {
  bounds.forEach((bounds, i) => {
    expect(isInsideSafeCircle(bounds), `${label} 第 ${i + 1} 段越过红色裁切圆`).toBe(true);
  });
}

function entries(elements: AttackElement[]): AttackEntry[] {
  return elements.map((element, i) => ({ element, value: i + 1, abilities: [] }));
}

function autoRecord(elements: AttackElement[]): EnemyRecord {
  const { overrides, slotIcons, decorations, ...rest } = GHOST;
  return { ...rest, attacks: entries(elements) };
}

describe('双段攻击实际可见中心共线且完整位于安全圆', () => {
  for (const elements of DOUBLE_CASES) {
    it(elements.join('＋'), () => {
      const { bounds, issues } = genericBounds(elements);
      expect(issues).toEqual([]);
      expect(Math.abs(bounds[0].center.x - bounds[1].center.x)).toBeLessThanOrEqual(0.5);
      expect(bounds[1].center.y).toBeGreaterThan(bounds[0].center.y);
      expectInsideCircle(bounds, elements.join('＋'));
      expect(auditLayout(elements, genericAttackLayout(inputs(elements)), []).errors).toEqual([]);
    });
  }
});

describe('三段混合回归：安全圆与数字字形同时受控', () => {
  for (const elements of TRIPLE_CASES) {
    it(elements.join('＋'), () => {
      const { bounds, issues } = genericBounds(elements);
      expect(issues).toEqual([]);
      expectInsideCircle(bounds, elements.join('＋'));
      expect(auditLayout(elements, genericAttackLayout(inputs(elements)), []).errors).toEqual([]);
    });
  }
});

describe('无覆盖签名路径同样不得越过裁切圆', () => {
  const cases: { id: string; elements: AttackElement[] }[] = [
    { id: '13', elements: ['fire', 'ice'] },
    { id: '18', elements: ['physical', 'physical', 'physical'] },
    { id: '68', elements: ['fire', 'ice', 'physical'] },
    { id: '75', elements: ['fire', 'coldfire', 'ice'] },
  ];
  for (const testCase of cases) {
    it(testCase.id, () => {
      const record = autoRecord(testCase.elements);
      // 此处隔离签名几何；召唤／奖励作为障碍的情况由跨组件测试单独验证。
      record.rewards = {};
      record.summons = [];
      const { vm } = buildEnemyViewModel(record);
      const attacks = vm.placements.filter((p) => /^attack\.\d+$/.test(p.key));
      const bounds = attacks.map((p) => visibleBoundsOf(p.iconId, p)!);
      expectInsideCircle(bounds, testCase.id);
      expect(vm.layoutIssues?.filter((i) => i.key.startsWith('attack') && i.key !== 'attackAbility') ?? []).toEqual([]);
      if (bounds.length === 2) {
        expect(Math.abs(bounds[0].center.x - bounds[1].center.x)).toBeLessThanOrEqual(0.5);
      }
    });
  }

  it('59／65 的双段签名也按可见中心共线', () => {
    for (const id of ['59', '65']) {
      const record = autoRecord(id === '59' ? ['fire', 'ice'] : ['physical', 'physical']);
      if (id === '59') record.attackAbilities = ['ability.assassinate', 'ability.steal', 'ability.evolve'];
      if (id === '65') {
        record.attackAbilities = ['ability.steal'];
        record.defence = { resistances: ['fire', 'ice', 'physical'], abilities: ['def.barrier'] };
      }
      const { vm } = buildEnemyViewModel(record);
      const attacks = vm.placements.filter((p) => /^attack\.\d+$/.test(p.key));
      const bounds = attacks.map((p) => visibleBoundsOf(p.iconId, p)!);
      expect(Math.abs(bounds[0].center.x - bounds[1].center.x)).toBeLessThanOrEqual(0.5);
      expectInsideCircle(bounds, id);
    }
  });
});
