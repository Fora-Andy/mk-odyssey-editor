import { TIMING_LIMIT } from '../../core/cards/template';
import type { ArtifactRecord } from '../../core/cards/types';
import type { Lang } from '../i18n';
import TimingPicker from '../TimingPicker';
import type { UpdateCard } from './model';
import { CardTextEditorFields, type CardTextToolsApi } from './text-tools';

export default function ArtifactFields({
  lang,
  artifact,
  update,
  textTools,
}: {
  lang: Lang;
  artifact: ArtifactRecord;
  update: UpdateCard;
  textTools: CardTextToolsApi;
}) {
  return (
    <>
      <label className="field">
        <span>{lang === 'en' ? 'Template' : '效果模板'}</span>
        <select
          value={artifact.effectMode ?? 'dual'}
          onChange={(e) =>
            update((r) => {
              const target = r as ArtifactRecord;
              const mode = e.target.value as 'dual' | 'single';
              if (mode === 'single') target.effectMode = 'single';
              else delete target.effectMode;
            })
          }
        >
          <option value="dual">{lang === 'en' ? 'Two effects (divider, darker bottom)' : '双效果（中间分界线、下半更深）'}</option>
          <option value="single">{lang === 'en' ? 'Single effect (uniform)' : '单效果（整段统一）'}</option>
        </select>
      </label>
      <div className="field">
        <span>{lang === 'en' ? 'Timing (max 5)' : '时机（最多 5 个）'}</span>
        <TimingPicker
          lang={lang}
          value={artifact.timings ?? []}
          max={TIMING_LIMIT.artifact}
          onChange={(timings) => update((r) => ((r as ArtifactRecord).timings = timings))}
        />
      </div>
      <p className="hint">
        {lang === 'en'
          ? 'Check up to 5 timings; they are stacked at the top-left in check order.'
          : '勾选最多 5 个时机；按勾选顺序在左上角从上到下排列。'}
      </p>
      <CardTextEditorFields
        lang={lang}
        basicLabel={lang === 'en' ? 'Basic effect' : '基础效果'}
        powerLabel={lang === 'en' ? 'Strong effect' : '强化效果'}
        basicText={artifact.basicText}
        powerText={artifact.powerText}
        highlights={artifact.highlights}
        textTools={textTools}
        onChangeBasic={(value) => update((r) => ((r as ArtifactRecord).basicText = value))}
        onChangePower={(value) => update((r) => ((r as ArtifactRecord).powerText = value))}
      />
    </>
  );
}
