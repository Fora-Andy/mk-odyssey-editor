import type { EnemyRecord } from '../../core/types';

/**
 * 2026-12-15 作者反馈：
 * - 敌人编辑器只保留「普通（旧称单甲）」和「遁逸」两种护甲类型；
 * - 旧项目里的 weakness（弱点）不删除，仅作读取兼容，不再提供为可选项。
 */
export const EDITABLE_ARMOUR_VARIANTS = ['none', 'escape'] as const;
export type EditableArmourVariant = (typeof EDITABLE_ARMOUR_VARIANTS)[number];

export const ARMOUR_VARIANT_LABEL: Record<EditableArmourVariant, { zh: string; en: string }> = {
  none: { zh: '普通', en: 'Normal' },
  escape: { zh: '遁逸', en: 'Escape' },
};

/** 旧数据兼容值；不在可编辑选项里。 */
export const LEGACY_ARMOUR_VARIANT: EnemyRecord['armour']['variant'] = 'weakness';
