/** 2026-12-15：英文界面补全的防回归检查。 */
import { describe, expect, it } from 'vitest';
import { ACTION_CHARACTER_LABEL } from '../src/core/action/template';
import { INLINE_ICONS } from '../src/core/cards/inline-icons';
import { UNIT_TIER_LABEL } from '../src/core/cards/template';
import { ICONS } from '../src/core/icons';
import { FIELD_DICTIONARY } from '../src/core/import/template';
import { localizeEnemyDiagnostic } from '../src/ui/enemy-i18n';
import { ICON_LABEL_EN, STRINGS, iconLabel } from '../src/ui/i18n';

describe('英文界面补全（2026-12-15）', () => {
  it('i18n 字典中英文键集合一致且英文没有空值', () => {
    const zhKeys = Object.keys(STRINGS.zh);
    const enKeys = Object.keys(STRINGS.en);
    expect(new Set(zhKeys)).toEqual(new Set(enKeys));
    for (const key of zhKeys) {
      expect(STRINGS.en[key]?.trim().length, `missing English text for ${key}`).toBeGreaterThan(0);
    }
  });

  it('界面数据中的英文：内联图标 / 行动角色提示 / 字段字典 / 敌人抗性标签', () => {
    for (const icon of INLINE_ICONS) {
      expect(icon.en.trim().length, `missing English inline-icon label: ${icon.id}`).toBeGreaterThan(0);
    }
    for (const [id, data] of Object.entries(ACTION_CHARACTER_LABEL)) {
      expect(data.hintEn.trim().length, `missing English character hint: ${id}`).toBeGreaterThan(0);
    }
    for (const entry of FIELD_DICTIONARY) {
      expect(entry.fieldEn.trim().length, `missing English field: ${entry.field}`).toBeGreaterThan(0);
      expect(entry.valuesEn.trim().length, `missing English values: ${entry.field}`).toBeGreaterThan(0);
    }
    for (const id of ['resist.ice', 'resist.fire', 'resist.physical'] as const) {
      expect(iconLabel(ICONS[id], 'en')).not.toMatch(/[\u4e00-\u9fff]/);
      expect(ICON_LABEL_EN[id]?.length).toBeGreaterThan(0);
    }
    expect(UNIT_TIER_LABEL.basic).toEqual({ zh: '普通部队', en: 'Regular Unit' });
    expect(UNIT_TIER_LABEL.advanced).toEqual({ zh: '精英部队', en: 'Elite Unit' });
  });

  it('敌人诊断/布局原因有英文翻译，中文界面保持原文', () => {
    const messages = [
      '自动布局忽略 attackAbility.* 的显式坐标（需要旧卡坐标请在表单勾选手工布局）',
      '手工布局：右侧能力使用 attackAbility.* 显式坐标，未经过自动避障求解',
      '护甲左侧防御 4 项，超出三个三角槽位',
      '右侧能力 ability.fast 缺少可见形状，无法终审',
      '攻击 2 段组合未标定',
      'PSD 导出中止：未标定布局（攻击 2 段组合未标定）',
    ];
    for (const message of messages) {
      const en = localizeEnemyDiagnostic(message, 'en');
      expect(en, message).not.toMatch(/[\u4e00-\u9fff]/);
      expect(localizeEnemyDiagnostic(message, 'zh')).toBe(message);
    }
  });
});
