import { actionBadgeLabel, actionRankLabel, DEFAULT_ACTION_BADGE } from '../../core/action/template';
import type { ActionRecord } from '../../core/action/types';
import CardExportToolbar from '../CardExportToolbar';
import type { Lang } from '../i18n';

interface Props {
  lang: Lang;
  t: (key: string) => string;
  records: ActionRecord[];
  selectedId: string;
  busy: boolean;
  onCreate: () => void;
  onSelect: (id: string) => void;
  onExportProject: () => void;
  onLoadProject: (file: File) => void;
  onExportTable: () => void;
  onImportTable: (file: File) => void;
  onExportBatch: (mode: 'trim' | 'bleed') => void;
}

/** 行动卡侧栏：记录列表、项目/表格导入导出与批量导出入口。 */
export default function ActionSidebar({
  lang,
  t,
  records,
  selectedId,
  busy,
  onCreate,
  onSelect,
  onExportProject,
  onLoadProject,
  onExportTable,
  onImportTable,
  onExportBatch,
}: Props) {
  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <h2>{lang === 'en' ? 'Action cards' : '行动卡'}</h2>
        <div className="row">
          <button className="mini" onClick={onCreate}>
            + {t('list.new')}
          </button>
        </div>
      </div>
      <ul className="record-list">
        {records.map((r) => (
          <li key={r.id} className={r.id === selectedId ? 'active' : ''} onClick={() => onSelect(r.id)}>
            <span className="num">{r.number}</span>
            <span className="name">{r.title}</span>
            <span className="muted">
              {(r.tier ?? 'basic') === 'advanced'
                ? `${lang === 'en' ? 'Advanced' : '高级'} · ${actionRankLabel(r.rank, lang)}`
                : actionBadgeLabel(r.badge ?? DEFAULT_ACTION_BADGE, lang)}
            </span>
          </li>
        ))}
      </ul>
      <CardExportToolbar
        lang={lang}
        busy={busy}
        onExportProject={onExportProject}
        onLoadProject={onLoadProject}
        onExportTable={onExportTable}
        onImportTable={onImportTable}
        onExportBatch={onExportBatch}
      />
      <p className="hint">
        {lang === 'en'
          ? 'Frames extracted from the Basic Action PSDs; text and art are drawn live.'
          : '牌框从「基础行动」PSD 导出；文字与插画由渲染器实时排版。'}
      </p>
    </aside>
  );
}
