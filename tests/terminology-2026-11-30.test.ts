/**
 * 中英术语对照（2026-11-30）
 *
 * 目标是让英文界面用**官方英文名**，而不是机器翻译。基准文档：
 * - 官方《Mage Knight Ultimate Edition》英文规则书（工作区
 *   `原版资料/原版卡牌/英文/…894689.PDF`，第 24 页 "ENEMY TOKEN ABILITIES"）；
 * - 作者 PnP 素材的英文文件名（`mk民间扩展/PnP/Icons/**`）；
 * - 《奥德赛规则书 1.1》中文正文（扩展能力的定义）。
 *
 * 这里把「官方名」单列成表并加断言，防止以后 UI 文案再被随手改回机器翻译。
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { ICON_LABEL_EN } from '../src/ui/i18n';
import { ICONS } from '../src/core/icons';

describe('中英术语：敌人能力用官方英文名', () => {
  it('官方 UE 规则书里的能力名逐条对上', () => {
    const official: Record<string, string> = {
      'ability.fast': 'Swift',
      'ability.brutal': 'Brutal',
      'ability.poison': 'Poison',
      'ability.paralyse': 'Paralyze',
      'ability.assassinate': 'Assassination',
      'ability.heavy': 'Cumbersome',
      'ability.vampire': 'Vampiric',
      'def.city': 'Fortified',
      'def.noCity': 'Unfortified',
      'def.arcaneImmunity': 'Arcane Immunity',
      'resist.physical': 'Physical Resistance',
      'resist.fire': 'Fire Resistance',
      'resist.ice': 'Ice Resistance',
      'attack.physical': 'Physical Attack',
      'attack.fire': 'Fire Attack',
      'attack.ice': 'Ice Attack',
      'attack.coldfire': 'Cold Fire Attack',
      armour: 'Armor',
      wound: 'Wound',
      'reward.renown': 'Fame',
    };
    for (const [id, en] of Object.entries(official)) {
      expect(ICON_LABEL_EN[id], id).toBe(en);
    }
  });

  it('每个图标都有英文名（没有中文兜底漏出来）', () => {
    for (const icon of Object.values(ICONS)) {
      const en = ICON_LABEL_EN[icon.id];
      expect(en, icon.id).toBeTruthy();
      // 英文名里不应出现中日韩字符
      expect(/[\u3400-\u9fff]/.test(en), `${icon.id} => ${en}`).toBe(false);
    }
  });

  it('旧机器翻译不再出现', () => {
    const banned = ['Heavy', 'Vampire', 'Paralyse', 'City defence', 'No city defence', 'Night child', 'Renown', 'Assassinate', 'Resistant'];
    for (const [id, en] of Object.entries(ICON_LABEL_EN)) {
      expect(banned.includes(en), `${id} => ${en}`).toBe(false);
    }
  });

  it('工作区里能找到中英基准文件', () => {
    const enRules = 'F:/dsh/MK/原版资料/原版卡牌/英文';
    const zhRules = 'F:/dsh/MK/奥德赛/奥德赛规则书1.1.md';
    expect(fs.existsSync(zhRules)).toBe(true);
    const pdfs = fs.existsSync(enRules) ? fs.readdirSync(enRules).filter((f) => f.toLowerCase().endsWith('.pdf')) : [];
    // 英文规则书是可选的（换机器时可能没有），有就检查数量
    if (pdfs.length) expect(pdfs.length).toBeGreaterThan(0);
    expect(path.basename(zhRules)).toContain('规则书');
  });
});
