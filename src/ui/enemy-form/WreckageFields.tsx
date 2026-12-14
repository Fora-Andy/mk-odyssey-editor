import { ICONS } from '../../core/icons';
import type { AttackElement } from '../../core/types';
import { ATTACK_ABILITY_LIMIT } from '../attack-ability-limit';
import { ELEMENT_LABEL, iconLabel } from '../i18n';
import { ATTACK_ABILITIES, ELEMENTS, Num, type EnemySectionProps } from './shared';

export default function WreckageFields({ record, lang, t, update }: EnemySectionProps) {
  return (
    <fieldset>
      <legend>{lang === 'en' ? 'Top attacks (wreckage)' : '上方攻击（残骸）'}</legend>
      <div className="subhead">{lang === 'en' ? 'Top attack power' : '上方攻击力'}</div>
      {(record.topAttacks ?? []).map((attack, i) => (
        <div className="row" key={i}>
          <label className="field">
            <span>{t('form.element')}</span>
            <select
              value={attack.element}
              onChange={(e) => update((r) => {
                const element = e.target.value as AttackElement;
                const list = [...(r.topAttacks ?? [])];
                list[i] = { ...list[i], element, value: element === 'summon' ? 0 : list[i].value ?? 1 };
                r.topAttacks = list;
              })}
            >
              {ELEMENTS.map((el) => (
                <option key={el} value={el}>{ELEMENT_LABEL[el][lang]}</option>
              ))}
            </select>
          </label>
          <Num
            label={lang === 'en' ? 'Value' : '数值'}
            value={attack.value}
            min={0}
            onChange={(v) => update((r) => {
              const list = [...(r.topAttacks ?? [])];
              list[i] = { ...list[i], value: v ?? 0 };
              r.topAttacks = list;
            })}
          />
          <button onClick={() => update((r) => { r.topAttacks = (r.topAttacks ?? []).filter((_, j) => j !== i); })}>
            {lang === 'en' ? 'Remove' : '移除'}
          </button>
        </div>
      ))}
      <button onClick={() => update((r) => { if ((r.topAttacks ?? []).length >= 2) return; r.topAttacks = [...(r.topAttacks ?? []), { element: 'physical', value: 1, abilities: [] }]; })} disabled={(record.topAttacks ?? []).length >= 2}>
        {lang === 'en' ? '+ Add top attack' : '+ 添加上方攻击'}
      </button>
      <div className="subhead">{lang === 'en' ? 'Top attack abilities' : '上方攻击能力'}</div>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        {ATTACK_ABILITIES.map((id) => {
          const checked = (record.topAbilities ?? []).includes(id);
          const disabled = !checked && (record.topAbilities ?? []).length >= ATTACK_ABILITY_LIMIT;
          return (
            <label key={id} className="check">
              <input
                type="checkbox"
                checked={checked}
                disabled={disabled}
                onChange={(e) => update((r) => {
                  const list = new Set(r.topAbilities ?? []);
                  if (e.target.checked) {
                    if (list.size >= ATTACK_ABILITY_LIMIT) return;
                    list.add(id);
                  } else list.delete(id);
                  r.topAbilities = [...list];
                })}
              />
              {iconLabel(ICONS[id], lang)}
            </label>
          );
        })}
      </div>
      {(record.topAbilities ?? []).length >= ATTACK_ABILITY_LIMIT && (
        <div className="hint">
          {lang === 'en' ? `Top attack abilities: up to ${ATTACK_ABILITY_LIMIT}` : `上方攻击能力最多 ${ATTACK_ABILITY_LIMIT} 项`}
        </div>
      )}
    </fieldset>
  );
}
