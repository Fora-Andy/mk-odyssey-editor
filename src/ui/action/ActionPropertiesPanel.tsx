import type { ImageAssetStore } from '../../core/assets';
import {
  ACTION_COLOR_LABEL,
  ACTION_RANK_LABEL,
  ACTION_RANKS,
  ACTION_TIER_LABEL,
  DEFAULT_ACTION_BADGE,
} from '../../core/action/template';
import type { ActionColorSet, ActionRank, ActionRecord } from '../../core/action/types';
import { TIMING_LIMIT } from '../../core/cards/template';
import TimingPicker from '../TimingPicker';
import RecordActions from '../RecordActions';
import type { Lang } from '../i18n';
import ActionBadgeFieldset from './ActionBadgeFieldset';
import ActionEffectsFieldset from './ActionEffectsFieldset';

interface Props {
  lang: Lang;
  t: (key: string) => string;
  draft: ActionRecord;
  update: (mutate: (r: ActionRecord) => void) => void;
  save: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  deleteDisabled: boolean;
  store: ImageAssetStore;
  setMessage: (message: string) => void;
}

/** 行动卡属性面板：身份、时机、角标、效果。 */
export default function ActionPropertiesPanel({
  lang,
  t,
  draft,
  update,
  save,
  onDuplicate,
  onDelete,
  deleteDisabled,
  store,
  setMessage,
}: Props) {
  const badge = draft.badge ?? DEFAULT_ACTION_BADGE;

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{lang === 'en' ? 'Properties' : '属性'}</h2>
        <RecordActions
          lang={lang}
          t={t}
          recordLabel={`${draft.number} ${draft.title}`}
          deleteDisabled={deleteDisabled}
          onSave={save}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
        />
      </div>
      <div className="form">
        <fieldset>
          <legend>{lang === 'en' ? 'Identity' : '身份'}</legend>
          <div className="row">
            <label className="field">
              <span>{t('form.number')}</span>
              <input value={draft.number} onChange={(e) => update((r) => (r.number = e.target.value))} />
            </label>
            <label className="field grow">
              <span>{lang === 'en' ? 'Title' : '标题'}</span>
              <input value={draft.title} onChange={(e) => update((r) => (r.title = e.target.value))} />
            </label>
            <label className="field">
              <span>{lang === 'en' ? 'Copies' : '份数'}</span>
              <input
                type="number"
                min={1}
                max={99}
                value={draft.quantity ?? 1}
                onChange={(e) => update((r) => (r.quantity = Math.max(1, Math.min(99, Number(e.target.value) || 1))))}
              />
            </label>
          </div>
          <div className="row">
            <label className="field">
              <span>{lang === 'en' ? 'Kind' : '行动类型'}</span>
              <select
                value={draft.tier ?? 'basic'}
                onChange={(e) => update((r) => (r.tier = e.target.value as 'basic' | 'advanced'))}
              >
                <option value="basic">{ACTION_TIER_LABEL.basic[lang]}</option>
                <option value="advanced">{ACTION_TIER_LABEL.advanced[lang]}</option>
              </select>
            </label>
            <label className="field">
              <span>{lang === 'en' ? 'Color set' : '颜色套'}</span>
              <select
                value={draft.colorSet}
                onChange={(e) => update((r) => (r.colorSet = e.target.value as ActionColorSet))}
              >
                {(Object.keys(ACTION_COLOR_LABEL) as ActionColorSet[]).map((c) => (
                  <option key={c} value={c}>
                    {ACTION_COLOR_LABEL[c][lang]}
                  </option>
                ))}
              </select>
            </label>
            {(draft.tier ?? 'basic') === 'advanced' && (
              <label className="field">
                <span>{lang === 'en' ? 'Rank' : '等级'}</span>
                <select value={draft.rank} onChange={(e) => update((r) => (r.rank = e.target.value as ActionRank))}>
                  {ACTION_RANKS.map((rank) => (
                    <option key={rank} value={rank}>
                      {ACTION_RANK_LABEL[rank][lang]}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {(draft.tier ?? 'basic') === 'advanced' && (
            <p className="hint">
              {lang === 'en'
                ? 'Advanced actions use the author’s own “Advanced Action” panel (carved frame + title plate + mana medallion, baked in). Rank can be None / I / II; I and II use the same level badge as units and are drawn at the top-right.'
                : '高级行动使用作者「高级行动」组导出的面板（雕花边框 + 标题牌 + 魔力徽章已烘焙进去）；底色与同色基础行动共用。等级可选无 / I / II，I/II 使用与部队一致的等级徽标并绘在右上角。'}
            </p>
          )}
        </fieldset>

        <fieldset>
          <legend>{lang === 'en' ? 'Timing (max 5)' : '时机（最多 5 个）'}</legend>
          <TimingPicker
            lang={lang}
            value={draft.timings ?? []}
            max={TIMING_LIMIT.action}
            onChange={(timings) => update((r) => (r.timings = timings))}
          />
          <p className="hint">
            {lang === 'en'
              ? 'Check up to 5 different timings; the left-top stack follows check order.'
              : '勾选最多 5 个不同时机；左上角按勾选顺序从上到下排列。'}
          </p>
        </fieldset>

        {(draft.tier ?? 'basic') === 'basic' && (
          <ActionBadgeFieldset lang={lang} badge={badge} update={update} />
        )}

        <ActionEffectsFieldset
          lang={lang}
          t={t}
          draft={draft}
          update={update}
          store={store}
          setMessage={setMessage}
        />
      </div>
    </section>
  );
}
