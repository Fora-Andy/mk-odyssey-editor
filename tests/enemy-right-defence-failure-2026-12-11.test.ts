/**
 * 2026-12-11 第一步：右侧防御簇失败显式化（adapter 层）。
 *
 * 真实的已登记图标组合都能放下，施工单 §2.3 的失败分支只能通过合成输入触发；
 * 这里把簇求解器替换为“总是失败”，验证 adapter 不是静默保留旧框：
 *   - 报 `defence.right` + warning；
 *   - 预览兜底仍是固定 62px（`layoutRightDefenceFallback`，真实实现）；
 *   - `layoutIssues` 非空，单张/批量/PSD 三个导出入口都因此中止。
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/types/enemy/right-cluster', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/types/enemy/right-cluster')>();
  return {
    ...actual,
    layoutRightDefenceCluster: () => undefined,
  };
});

import { visibleBoundsOf } from '../src/core/geometry';
import { GHOST } from '../src/data/enemies';
import type { EnemyRecord } from '../src/core/types';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import {
  RIGHT_DEFENCE_VISIBLE_SIZE,
  layoutRightDefenceFallback,
} from '../src/types/enemy/right-cluster';

function record(patch: Partial<EnemyRecord> = {}): EnemyRecord {
  const { overrides, slotIcons, decorations, ...rest } = GHOST;
  return {
    ...JSON.parse(JSON.stringify(rest)),
    id: 'test-right-defence-failure',
    number: '—',
    name: 'test',
    armour: { value: 8, variant: 'none' },
    overrides: undefined,
    slotIcons: undefined,
    decorations: undefined,
    ...patch,
  } as EnemyRecord;
}

describe('2026-12-11 右侧防御簇失败：adapter 必须显式报错并保留 62px 兜底', () => {
  it('报 defence.right、warning，兜底仍为固定 62px', () => {
    const target = record({
      defence: { resistances: ['ice', 'physical'], abilities: [] },
      attackAbilities: ['ability.paralyse', 'ability.fast'],
    });
    const { vm, warnings } = buildEnemyViewModel(target);
    const issues = vm.layoutIssues ?? [];
    const failure = issues.find((issue) => issue.key === 'defence.right');
    expect(failure).toBeDefined();
    expect(failure!.reason).toBe(
      `右侧防御簇在固定可见尺寸 ${RIGHT_DEFENCE_VISIBLE_SIZE}px 下无法同时满足安全圆、区域和攻击能力避让`,
    );
    expect(warnings).toContain(failure!.reason);

    // 兜底位置与真实兜底函数一致，尺寸仍是 62px，不再是原始 76/85 旧锚点。
    const defence = vm.placements.filter((placement) => /^(resist\.\d+|def\.\d+)$/.test(placement.key));
    expect(defence).toHaveLength(2);
    const fallback = layoutRightDefenceFallback(
      defence.map((placement) => ({
        key: placement.key,
        iconId: placement.iconId,
        center: visibleBoundsOf(placement.iconId, placement)!.center,
      })),
    )!;
    for (const placement of defence) {
      const expected = fallback.placements.find((item) => item.key === placement.key)!;
      expect([placement.x, placement.y, placement.width, placement.height])
        .toEqual([expected.box.x, expected.box.y, expected.box.width, expected.box.height]);
      const shape = visibleBoundsOf(placement.iconId, placement)!;
      expect(Math.max(shape.rect.width, shape.rect.height)).toBeCloseTo(RIGHT_DEFENCE_VISIBLE_SIZE, 1);
    }
  });

  it('失败时攻击能力仍完全不动', () => {
    const target = record({
      defence: { resistances: ['ice', 'physical'], abilities: [] },
      attackAbilities: ['ability.paralyse', 'ability.fast'],
    });
    const control = record({
      defence: { resistances: [], abilities: [] },
      attackAbilities: ['ability.paralyse', 'ability.fast'],
    });
    const boxes = (vm: ReturnType<typeof buildEnemyViewModel>['vm']) => vm.placements
      .filter((placement) => /^attackAbility\./.test(placement.key))
      .map((placement) => [placement.x, placement.y, placement.width, placement.height]);
    expect(boxes(buildEnemyViewModel(target).vm)).toEqual(boxes(buildEnemyViewModel(control).vm));
  });
});
