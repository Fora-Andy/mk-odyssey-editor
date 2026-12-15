import { useEffect, useState } from 'react';
import { FIELD_DICTIONARY } from '../core/import/template';
import { PROJECT_VERSION } from '../core/app-constants';
import type { Lang } from './i18n';

interface Props {
  lang: Lang;
  t: (key: string) => string;
  setLang: (lang: Lang) => void;
}

const DESKTOP_ZOOM_OPTIONS = [0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];

export default function SettingsPage({ lang, t, setLang }: Props) {
  const [zoom, setZoom] = useState<number | null>(null);

  useEffect(() => {
    const api = window.odysseyDesktop?.zoom;
    if (!api) return;
    let alive = true;
    void api
      .get()
      .then((factor) => {
        if (alive) setZoom(factor);
      })
      .catch(() => {
        /* 桌面桥不可用时保持普通网页行为 */
      });
    const unsubscribe = api.onChange((factor) => {
      if (alive) setZoom(factor);
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  const chooseZoom = (factor: number) => {
    setZoom(factor);
    void window.odysseyDesktop?.zoom.set(factor).catch(() => {
      /* 主进程拒绝时忽略；设置页下次打开会重新 get 真实值 */
    });
  };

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
      {zoom !== null && (
        <section>
          <h3>{lang === 'en' ? 'Interface zoom (desktop)' : '界面缩放（桌面版）'}</h3>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
            {DESKTOP_ZOOM_OPTIONS.map((factor) => (
              <button
                key={factor}
                className={Math.abs(zoom - factor) < 0.001 ? 'on' : ''}
                aria-pressed={Math.abs(zoom - factor) < 0.001}
                onClick={() => chooseZoom(factor)}
              >
                {Math.round(factor * 100)}%
              </button>
            ))}
          </div>
          <p className="muted">
            {lang === 'en'
              ? `Current: ${Math.round(zoom * 100)}%. Shortcuts: Ctrl + / Ctrl − / Ctrl 0. The setting is remembered.`
              : `当前：${Math.round(zoom * 100)}%。也可按 Ctrl + 加号 / Ctrl − / Ctrl 0；设置会记住。`}
          </p>
        </section>
      )}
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
