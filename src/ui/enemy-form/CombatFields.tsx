import type { AttackElement, SummonAttackType } from '../../core/types';
import { ATTACK_ABILITY_LIMIT, attackAbilityLimitReached } from '../attack-ability-limit';
import { ELEMENT_LABEL, SUMMON_ATTACK_TYPE_LABEL } from '../i18n';
import {
  ARMOUR_VARIANT_LABEL,
  EDITABLE_ARMOUR_VARIANTS,
  LEGACY_ARMOUR_VARIANT,
} from './armour-variants';
import {
  ATTACK_ABILITIES,
  Chips,
  ELEMENTS,
  Num,
  SUMMON_ATTACK_TYPES,
  dropOverrides,
  toggle,
  type EnemySectionProps,
} from './shared';

export default function CombatFields({ record, lang, t, update }: EnemySectionProps) {
  const isWreckage = record.color === 'wreckage';
  const attackLimitReached = attackAbilityLimitReached(record);
  const legacyWeakness = record.armour.variant === LEGACY_ARMOUR_VARIANT;
  return (
    <fieldset>
      <legend>{t('form.combat')}</legend>
      {!isWreckage && (
        <div className="row">
          <Num
            label={t('form.armour')}
            value={record.armour.value}
            min={0}
            onChange={(v) => update((r) => (r.armour.value = v ?? 0))}
          />
          <label className="field">
            <span>{t('form.armourVariant')}</span>
            <select
              value={record.armour.variant}
              onChange={(e) => {
                const variant = e.target.value as typeof record.armour.variant;
                update((r) => {
                  r.armour.variant = variant;
                  if (variant === 'none') r.armour.second = undefined;
                  // 遁逸会同时改变主／副护甲和左右防御簇，旧坐标不能继续压住自动布局。
                  dropOverrides(r, /^(armour|def\.|fakeCity\.|resist\.)/);
                });
              }}
            >
              {EDITABLE_ARMOUR_VARIANTS.map((variant) => (
                <option key={variant} value={variant}>
                  {ARMOUR_VARIANT_LABEL[variant][lang]}
                </option>
              ))}
              {legacyWeakness && (
                <option value={LEGACY_ARMOUR_VARIANT} disabled>
                  {lang === 'en' ? 'Weakness (legacy)' : '弱点（旧数据）'}
                </option>
              )}
            </select>
          </label>
          {record.armour.variant !== 'none' && (
            <Num
              label={t('form.armourSecond')}
              value={record.armour.second}
              min={0}
              onChange={(v) => update((r) => (r.armour.second = v))}
            />
          )}
        </div>
      )}
      {legacyWeakness && (
        <p className="hint">
          {lang === 'en'
            ? 'Weakness is a legacy value and is no longer offered for editing. Choose Normal or Escape.'
            : '“弱点”是旧数据值，编辑器已不再提供；请改为普通或遁逸。'}
        </p>
      )}

      <div className="subhead">{t('form.attacks')}</div>
      {record.attacks.map((attack, i) => (
        <div className="row" key={i}>
          <label className="field">
            <span>{t('form.element')}</span>
            <select
              value={attack.element}
              onChange={(e) =>
                update((r) => {
                  const next = e.target.value as AttackElement;
                  const current = r.attacks[i];
                  current.element = next;
                  if (next === 'summon') {
                    current.value = 0;
                    current.summonType = current.summonType ?? 'contraption';
                  } else if (next === 'vokar') {
                    // 沃卡里攻击没有数值，也不挂任何附加内容
                    delete current.value;
                    delete current.summonType;
                    delete current.modifier;
                    current.abilities = [];
                  } else {
                    delete current.summonType;
                    if (current.value == null || current.value === 0) current.value = 1;
                  }
                  delete current.summonColor;
                  delete current.summonKind;
                  dropOverrides(r, /^attack\./);
                })
              }
            >
              {ELEMENTS.map((el) => (
                <option key={el} value={el}>
                  {ELEMENT_LABEL[el][lang]}
                </option>
              ))}
            </select>
          </label>
          {attack.element === 'summon' ? (
            <label className="field">
              <span>{lang === 'en' ? 'Type' : '类型'}</span>
              <select
                value={attack.summonType ?? 'contraption'}
                onChange={(e) =>
                  update((r) => {
                    r.attacks[i].summonType = e.target.value as SummonAttackType;
                    dropOverrides(r, /^attack\./);
                  })
                }
              >
                {SUMMON_ATTACK_TYPES.map((type) => (
                  <option key={type} value={type}>{SUMMON_ATTACK_TYPE_LABEL[type][lang]}</option>
                ))}
              </select>
            </label>
          ) : attack.element === 'vokar' ? (
            <div className="hint" style={{ flex: 1 }}>
              {lang === 'en'
                ? 'Vokar attack: no value and no secondary options.'
                : '沃卡里攻击：无数值、无二级选项（攻击能力由骰子决定）。'}
            </div>
          ) : (
            <Num
              label={t('form.value')}
              value={attack.value}
              min={0}
              onChange={(v) => update((r) => (r.attacks[i].value = v ?? 0))}
            />
          )}
          <button
            type="button"
            className="mini danger"
            onClick={() =>
              update((r) => {
                r.attacks.splice(i, 1);
                dropOverrides(r, /^attack\./);
                dropOverrides(r, /^attackAbility\./);
              })
            }
          >
            {t('form.remove')}
          </button>
        </div>
      ))}
      <button
        type="button"
        className="mini"
        disabled={record.attacks.length >= 3}
        onClick={() =>
          update((r) => {
            if (r.attacks.length >= 3) return;
            r.attacks.push({ element: 'physical', value: 1, abilities: [] });
            dropOverrides(r, /^attack\./);
            dropOverrides(r, /^attackAbility\./);
          })
        }
      >
        + {t('form.addAttack')}
      </button>
      {record.attacks.length >= 3 && (
        <div className="hint">{lang === 'en' ? 'At most 3 attack segments' : '攻击最多 3 段'}</div>
      )}

      <div className="subhead">{t('form.abilities')}</div>
      <Chips
        ids={ATTACK_ABILITIES}
        selected={[
          ...record.attackAbilities,
          ...record.defence.abilities.filter((id) => id === 'def.barrier'),
        ]}
        lang={lang}
        limitReached={attackLimitReached}
        limitTitle={lang === 'en' ? 'Attack abilities: up to 3' : '攻击能力最多 3 项'}
        onToggle={(id) =>
          update((r) => {
            if (id === 'def.barrier') {
              const active = r.attackAbilities.includes(id) || r.defence.abilities.includes(id);
              if (!active && attackLimitReached) return;
              r.attackAbilities = r.attackAbilities.filter((x) => x !== id);
              r.defence.abilities = r.defence.abilities.filter((x) => x !== id);
              if (!active) r.attackAbilities.push(id);
              dropOverrides(r, /^def\./);
            } else {
              if (!r.attackAbilities.includes(id) && attackLimitReached) return;
              r.attackAbilities = toggle(r.attackAbilities, id);
            }
            dropOverrides(r, /^attackAbility\./);
          })
        }
      />
      {attackLimitReached && (
        <div className="hint">
          {lang === 'en' ? `Attack abilities: up to ${ATTACK_ABILITY_LIMIT}` : `攻击能力最多 ${ATTACK_ABILITY_LIMIT} 项`}
        </div>
      )}
    </fieldset>
  );
}
