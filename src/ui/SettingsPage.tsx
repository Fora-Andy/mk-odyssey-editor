import { FIELD_DICTIONARY } from '../core/import/template';
import { PROJECT_VERSION } from '../core/app-constants';
import type { Lang } from './i18n';

interface Props {
  lang: Lang;
  t: (key: string) => string;
  setLang: (lang: Lang) => void;
}

export default function SettingsPage({ lang, t, setLang }: Props) {
  return (
    <div className="placeholder settings">
      <h2>{t('tab.settings')}</h2>
      <section>
        <h3>{t('settings.language')}</h3>
        <div className="row">
          <button className={lang === 'zh' ? 'on' : ''} onClick={() => setLang('zh')}>
            {lang === 'en' ? 'Chinese' : '中文'}
          </button>
          <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>English</button>
        </div>
      </section>
      <section>
        <h3>{t('settings.importTitle')}</h3>
        <p className="muted">{t('settings.importBody')}</p>
        <details className="dict">
          <summary>{lang === 'en' ? 'Field dictionary' : '字段字典'}</summary>
          <ul>
            {FIELD_DICTIONARY.map((d) => {
              const field = lang === 'en' ? d.fieldEn : d.field;
              const values = lang === 'en' ? d.valuesEn : d.values;
              const note = lang === 'en' ? d.noteEn : d.note;
              return (
                <li key={d.field}>
                  <b>{field}</b>: {values}
                  {note ? ` (${note})` : ''}
                </li>
              );
            })}
          </ul>
        </details>
      </section>
      <p className="muted">Project format v{PROJECT_VERSION}</p>
    </div>
  );
}
