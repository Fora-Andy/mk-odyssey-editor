import type { SummonColor } from '../../core/types';
import { SUMMON_TOKENS, dropOverrides, type EnemySectionProps } from './shared';

export default function SummonFields({ record, lang, t, update }: EnemySectionProps) {
  return (
    <fieldset>
      <legend>{t('form.summons')}</legend>
      {record.summons.map((summon, i) => {
        const current = `${summon.color}:${summon.count}`;
        const known = SUMMON_TOKENS.some((tok) => tok.value === current);
        return (
          <div className="row" key={i}>
            <label className="field">
              <span>{t('form.summonColor')}</span>
              <select
                value={current}
                onChange={(e) => {
                  const [color, count] = e.target.value.split(':');
                  if (!color || count == null) return;
                  update((r) => {
                    r.summons[i] = {
                      ...r.summons[i],
                      color: color as SummonColor,
                      count: Number(count),
                    };
                    dropOverrides(r, /^summon\./);
                  });
                }}
              >
                {!known && (
                  <option value={current} disabled>
                    {lang === 'en' ? `Legacy value ${current} (please reselect)` : `旧数据 ${current}（请重新选择）`}
                  </option>
                )}
                {SUMMON_TOKENS.map((tok) => (
                  <option key={tok.value} value={tok.value}>
                    {lang === 'en' ? tok.en : tok.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="mini danger"
              onClick={() =>
                update((r) => {
                  r.summons.splice(i, 1);
                  dropOverrides(r, /^summon\./);
                })
              }
            >
              {t('form.remove')}
            </button>
          </div>
        );
      })}
      <button
        type="button"
        className="mini"
        disabled={record.summons.length >= 2}
        onClick={() =>
          update((r) => {
            if (r.summons.length >= 2) return;
            r.summons.push({ color: 'green', count: 0 });
            dropOverrides(r, /^summon\./);
          })
        }
      >
        + {t('form.addSummon')}
      </button>
      {record.summons.length >= 2 && <div className="hint">{t('form.summonLimit')}</div>}
    </fieldset>
  );
}
