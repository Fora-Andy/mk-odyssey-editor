import { normalizeResistances } from '../../core/resistance';
import {
  defenceRightLimit,
  defenceSelectionCounts,
  LEFT_DEFENCE_ABILITIES,
  RIGHT_DEFENCE_ABILITIES,
} from '../../types/enemy/defence-layout';
import { RESISTANCES, Chips, Num, dropOverrides, toggle, type EnemySectionProps } from './shared';

export default function DefenceFields({ record, lang, t, update }: EnemySectionProps) {
  const defenceCounts = defenceSelectionCounts(record.defence);
  const rightDefenceLimit = defenceRightLimit(record.armour.variant);
  return (
    <fieldset>
      <legend>{t('form.defence')}</legend>
      <div className="row">
        <Num
          label={t('form.guard')}
          value={record.defence.guard}
          min={-9}
          max={9}
          disabled={(record.defence.guard == null || record.defence.guard === 0) && defenceCounts.right >= rightDefenceLimit}
          title={t('form.defenceLimit')}
          onChange={(v) => update((r) => {
            const next = v === 0 ? undefined : v;
            const hasGuard = r.defence.guard != null && r.defence.guard !== 0;
            if (next != null && !hasGuard && defenceSelectionCounts(r.defence).right >= rightDefenceLimit) return;
            if (next == null) delete r.defence.guard;
            else r.defence.guard = next;
            // 守卫与抗性共享右簇，增删都要重排；清空也不得留下幽灵图标。
            dropOverrides(r, /^(def\.|resist\.)/);
          })}
        />
        <label className="check">
          <input
            type="checkbox"
            checked={record.defence.cityDefence != null}
            disabled={
              !!record.defence.fakeCityDefence ||
              (record.defence.cityDefence == null && defenceCounts.left >= 3)
            }
            onChange={(e) => update((r) => {
              if (e.target.checked) {
                r.defence.cityDefence = 1;
                delete r.defence.fakeCityDefence;
              } else delete r.defence.cityDefence;
              dropOverrides(r, /^(def\.|fakeCity\.)/);
            })}
          />
          {t('form.city')}
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={!!record.defence.fakeCityDefence}
            disabled={
              record.defence.cityDefence != null ||
              (!record.defence.fakeCityDefence && defenceCounts.left >= 3)
            }
            onChange={(e) => update((r) => {
              if (e.target.checked) {
                r.defence.fakeCityDefence = true;
                delete r.defence.cityDefence;
              } else delete r.defence.fakeCityDefence;
              dropOverrides(r, /^(def\.|fakeCity\.)/);
            })}
          />
          {t('form.fakeCity')}
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={record.defence.abilities.includes('def.ignite')}
            onChange={(e) =>
              update((r) => {
                const set = new Set(r.defence.abilities);
                if (e.target.checked) set.add('def.ignite');
                else set.delete('def.ignite');
                r.defence.abilities = [...set];
              })
            }
          />
          {t('form.ignite')}
        </label>
      </div>
      <div className="subhead">{t('form.resistances')}{lang === 'en' ? ' (right ' : '（右侧 '}{defenceCounts.right}/{rightDefenceLimit}{lang === 'en' ? ')' : '）'}</div>
      <Chips
        ids={RESISTANCES}
        selected={normalizeResistances(record.defence.resistances)}
        lang={lang}
        iconIdOf={(id) => `resist.${id}`}
        limitReached={defenceCounts.right >= rightDefenceLimit}
        onToggle={(id) =>
          update((r) => {
            if (!normalizeResistances(r.defence.resistances).includes(id)
              && defenceSelectionCounts(r.defence).right >= rightDefenceLimit) return;
            r.defence.resistances = normalizeResistances(
              toggle(normalizeResistances(r.defence.resistances), id),
            );
            dropOverrides(r, /^(def\.|resist\.)/);
          })
        }
      />
      <div className="subhead">{t('form.leftDefence')}{lang === 'en' ? ' (' : '（'}{defenceCounts.left}/3{lang === 'en' ? ')' : '）'}</div>
      <Chips
        ids={LEFT_DEFENCE_ABILITIES}
        selected={[
          ...record.defence.abilities,
          ...record.attackAbilities.filter((id) => id === 'def.nightChild'),
        ]}
        lang={lang}
        limitReached={defenceCounts.left >= 3}
        onToggle={(id) =>
          update((r) => {
            const active = r.defence.abilities.includes(id) || r.attackAbilities.includes(id);
            if (!active && defenceSelectionCounts(r.defence).left >= 3) return;
            r.defence.abilities = r.defence.abilities.filter((x) => x !== id);
            r.attackAbilities = r.attackAbilities.filter((x) => x !== id);
            if (!active) r.defence.abilities.push(id);
            dropOverrides(r, /^def\./);
            dropOverrides(r, /^attackAbility\./);
          })
        }
      />
      <div className="subhead">{t('form.rightDefence')}{lang === 'en' ? ' (' : '（'}{defenceCounts.right}/{rightDefenceLimit}{lang === 'en' ? ')' : '）'}</div>
      <Chips
        ids={RIGHT_DEFENCE_ABILITIES}
        selected={record.defence.abilities}
        lang={lang}
        limitReached={defenceCounts.right >= rightDefenceLimit}
        onToggle={(id) =>
          update((r) => {
            if (!r.defence.abilities.includes(id) && defenceSelectionCounts(r.defence).right >= rightDefenceLimit) return;
            r.defence.abilities = toggle(r.defence.abilities, id);
            dropOverrides(r, /^(def\.|resist\.)/);
          })
        }
      />
      <div className="hint">{t('form.defenceLimit')}</div>
    </fieldset>
  );
}
