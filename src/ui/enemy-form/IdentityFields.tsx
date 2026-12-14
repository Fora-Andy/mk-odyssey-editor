import type { EnemyRecord } from '../../core/types';
import { COLOR_LABEL } from '../i18n';
import { COLORS, Num, type EnemySectionProps } from './shared';

export default function IdentityFields({ record, lang, t, update }: EnemySectionProps) {
  return (
    <fieldset>
      <legend>{t('form.identity')}</legend>
      <div className="row">
        <label className="field">
          <span>{t('form.number')}</span>
          <input
            value={record.number}
            onChange={(e) => update((r) => (r.number = e.target.value))}
          />
        </label>
        <label className="field grow">
          <span>{t('form.name')}</span>
          <input value={record.name} onChange={(e) => update((r) => (r.name = e.target.value))} />
        </label>
      </div>
      <div className="row">
        <label className="field">
          <span>{t('form.color')}</span>
          <select
            value={record.color}
            onChange={(e) =>
              update((r) => {
                r.color = e.target.value as EnemyRecord['color'];
                // 只有红/棕/绿可以带蜘蛛网，其它颜色切过去就清掉
                if (!['red', 'brown', 'green'].includes(r.color)) delete r.rewards.spiderWebs;
                // 残骸名望只有 1 / 0 / -1
                if (r.color === 'wreckage' && ![1, 0, -1].includes(r.rewards.renown ?? 0)) {
                  r.rewards.renown = 0;
                }
              })
            }
          >
            {COLORS.map((c) => (
              <option key={c} value={c}>
                {COLOR_LABEL[c][lang]}
              </option>
            ))}
          </select>
        </label>
        <Num
          label={t('form.quantity')}
          value={record.quantity}
          min={0}
          onChange={(v) => update((r) => (r.quantity = v))}
        />
      </div>
    </fieldset>
  );
}
