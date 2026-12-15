/**
 * 2026-12-15 作者反馈：
 * - 敌人编辑器护甲类型只留 普通（旧单甲）/遁逸；
 * - “稀缺”不是能力，从右侧防御能力中删除；
 * - 耐药性图标在特殊布局下太大，整体缩小 30%（renderScale 0.7）。
 */
import { describe, expect, it } from 'vitest';
import { getIcon, ICONS } from '../src/core/icons';
import { RIGHT_DEFENCE_ABILITIES } from '../src/types/enemy/defence-layout';
import { validateEnemyRecord } from '../src/core/schema';
import { GHOST } from '../src/data/enemies';
import {
  ARMOUR_VARIANT_LABEL,
  EDITABLE_ARMOUR_VARIANTS,
  LEGACY_ARMOUR_VARIANT,
} from '../src/ui/enemy-form/armour-variants';

describe('敌人编辑器反馈（2026-12-15）', () => {
  it('护甲类型只提供 普通 / 遁逸，弱点仅保留旧数据兼容', () => {
    expect(EDITABLE_ARMOUR_VARIANTS).toEqual(['none', 'escape']);
    expect(ARMOUR_VARIANT_LABEL).toEqual({
      none: { zh: '普通', en: 'Normal' },
      escape: { zh: '遁逸', en: 'Escape' },
    });
    expect(LEGACY_ARMOUR_VARIANT).toBe('weakness');
    // 旧项目里的 weakness 记录仍可被 schema 读取，不会因编辑器选项移除而损坏。
    expect(
      validateEnemyRecord({ ...GHOST, armour: { value: 3, variant: 'weakness', second: 6 } }).ok,
    ).toBe(true);
  });

  it('稀缺从右侧防御能力与图标注册中删除', () => {
    expect(RIGHT_DEFENCE_ABILITIES).not.toContain('def.scarcity');
    expect(ICONS['def.scarcity']).toBeUndefined();
    expect(getIcon('def.scarcity')).toBeUndefined();
  });

  it('耐药性整体缩小 30%（renderScale 0.7）', () => {
    expect(getIcon('def.resistant')?.renderScale).toBe(0.7);
  });
});
