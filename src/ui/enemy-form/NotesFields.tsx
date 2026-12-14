import type { EnemySectionProps } from './shared';

export default function NotesFields({
  record,
  lang,
  t,
  update,
  onArtFile,
}: EnemySectionProps & { onArtFile: (file: File) => void }) {
  return (
    <fieldset>
      <legend>{t('form.notes')}</legend>
      <div className="row">
        <label className="field grow">
          <span>{t('form.art')}</span>
          <input
            value={record.art?.assetId ?? ''}
            placeholder="enemy/base/imported/xx.png"
            onChange={(e) =>
              update((r) => {
                const v = e.target.value.trim();
                if (v) r.art = { ...(r.art ?? {}), assetId: v };
                else delete r.art;
              })
            }
          />
        </label>
        <label className="mini file-btn">
          {t('form.uploadArt')}
          <input
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onArtFile(f);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      {record.art && (
        <>
          <label className="field">
            <span>
              {t('form.feather')}: {record.art.feather ?? 0}px
            </span>
            <input
              type="range"
              min={0}
              max={200}
              value={record.art.feather ?? 0}
              onChange={(e) =>
                update((r) => {
                  if (r.art) r.art.feather = Number(e.target.value);
                })
              }
            />
          </label>
          <p className="hint">{t('form.dragHint')}</p>
        </>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={record.layoutMode === 'manual'}
          onChange={(e) => update((r) => (r.layoutMode = e.target.checked ? 'manual' : undefined))}
        />
        {lang === 'en' ? 'Allow manual layout export (uncalibrated combinations)' : '允许手工布局导出（未标定组合）'}
      </label>
      <p className="hint">
        {lang === 'en' ? 'Manual layout keeps explicit override coordinates such as attackAbility.*; automatic layout ignores the old right-side ability coordinates and reports layout problems against the final render.' : '手工布局会保留 attackAbility.* 等显式覆盖坐标；自动布局会忽略右侧能力的旧坐标，并按最终生效框报告布局问题。'}
      </p>
      <button
        type="button"
        className="mini"
        onClick={() =>
          update((r) => {
            r.overrides = undefined;
          })
        }
      >
        {lang === 'en' ? 'Clear layout overrides (re-fit automatically)' : '清除布局覆盖（重新自适应）'}
      </button>
      <label className="field">
        <span>{t('form.notes')}</span>
        <textarea
          rows={2}
          value={record.notes ?? ''}
          onChange={(e) => update((r) => (r.notes = e.target.value || undefined))}
        />
      </label>
    </fieldset>
  );
}
