import { ICONS } from '../../core/icons';
import { formatReputation, normalizeReputation, REPUTATION_VALUES } from '../../core/reputation';
import { iconLabel } from '../i18n';
import { SECTS, Num, dropOverrides, type EnemySectionProps } from './shared';

export default function RewardsFields({ record, lang, t, update }: EnemySectionProps) {
  const isWreckage = record.color === 'wreckage';
  const reputationValue = normalizeReputation(record.rewards.reputation);
  const rightRewardCount = [
    reputationValue != null,
    !!record.rewards.sect,
    !!record.rewards.spiderWebs,
  ].filter(Boolean).length;
  return (
    <fieldset>
      <legend>{t('form.rewards')}</legend>
      <div className="row">
        {isWreckage ? (
          <label className="field">
            <span>{t('form.renown')}</span>
            <select
              value={String(record.rewards.renown ?? 0)}
              onChange={(e) =>
                update((r) => {
                  r.rewards.renown = Number(e.target.value);
                  dropOverrides(r, /^renown$/);
                })
              }
            >
              <option value="1">1</option>
              <option value="0">0</option>
              <option value="-1">-1</option>
            </select>
          </label>
        ) : (
          <Num
            label={t('form.renown')}
            value={record.rewards.renown}
            min={1}
            onChange={(v) =>
              update((r) => {
                r.rewards.renown = v == null || v < 1 ? 1 : v;
                dropOverrides(r, /^renown$/);
              })
            }
          />
        )}
        <label className="field" title={t('form.rewardLimit')}>
          <span>{t('form.reputation')}</span>
          <select
            value={reputationValue ?? ''}
            disabled={reputationValue == null && rightRewardCount >= 2}
            onChange={(e) => {
              const next = e.target.value === '' ? undefined : (Number(e.target.value) as 1 | 2 | 3 | -1 | -2 | -3);
              update((r) => {
                if (next == null) delete r.rewards.reputation;
                else r.rewards.reputation = next;
                dropOverrides(r, /^(reputation|sect|web)$/);
              });
            }}
          >
            <option value="">{t('form.reputationNone')}</option>
            {REPUTATION_VALUES.map((value) => (
              <option key={value} value={value}>
                {formatReputation(value)}
              </option>
            ))}
          </select>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={!!record.rewards.spiderWebs}
            disabled={
              !['red', 'brown', 'green'].includes(record.color) ||
              (!record.rewards.spiderWebs && rightRewardCount >= 2)
            }
            title={
              ['red', 'brown', 'green'].includes(record.color)
                ? undefined
                : lang === 'en'
                  ? 'Spider web is only for red / brown / green enemies'
                  : '只有红 / 棕 / 绿敌人可以勾选蜘蛛网'
            }
            onChange={(e) =>
              update((r) => {
                if (e.target.checked) r.rewards.spiderWebs = 1;
                else delete r.rewards.spiderWebs;
                dropOverrides(r, /^(reputation|sect|web)$/);
              })
            }
          />
          {t('form.webs')}
        </label>
      </div>
      <label className="field">
        <span>{t('form.sect')}</span>
        <select
          value={record.rewards.sect ?? ''}
          disabled={!record.rewards.sect && rightRewardCount >= 2}
          onChange={(e) =>
            update((r) => {
              r.rewards.sect = e.target.value || undefined;
              dropOverrides(r, /^(reputation|sect|web)$/);
            })
          }
        >
          <option value="">—</option>
          {SECTS.map((id) => (
            <option key={id} value={id}>
              {iconLabel(ICONS[id], lang)}
            </option>
          ))}
        </select>
      </label>
      <div className="hint">{t('form.rewardLimit')}{lang === 'en' ? ' (' : '（'}{rightRewardCount}/2{lang === 'en' ? ')' : '）'}</div>
    </fieldset>
  );
}
