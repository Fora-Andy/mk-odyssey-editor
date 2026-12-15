import { useRef } from 'react';
import { actionBadgeLabel, actionRankLabel, DEFAULT_ACTION_BADGE } from '../../core/action/template';
import type { ActionRecord } from '../../core/action/types';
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
  const fileRef = useRef<HTMLInputElement>(null);
  const tableRef = useRef<HTMLInputElement>(null);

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
      <div className="toolbar">
        <button onClick={onExportProject}>{lang === 'en' ? 'Export project' : '导出项目'}</button>
        <button onClick={() => fileRef.current?.click()}>{lang === 'en' ? 'Load project' : '载入项目'}</button>
        <button onClick={onExportTable} title={lang === 'en' ? 'Export CSV (current language)' : '导出 CSV（按当前语言）'}>
          {lang === 'en' ? 'Export table' : '导出表格'}
        </button>
        <button onClick={() => tableRef.current?.click()} title={lang === 'en' ? 'Import CSV / XLSX' : '导入 CSV / XLSX'}>
          {lang === 'en' ? 'Import table' : '导入表格'}
        </button>
        <input
          ref={tableRef}
          type="file"
          accept=".csv,.xlsx,.xls"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void onImportTable(file);
            e.target.value = '';
          }}
        />
        <button disabled={busy} onClick={() => void onExportBatch('trim')}>
          {lang === 'en' ? 'Batch trim ZIP' : '批量成品 ZIP'}
        </button>
        <button disabled={busy} onClick={() => void onExportBatch('bleed')}>
          {lang === 'en' ? 'Batch bleed ZIP' : '批量出血 ZIP'}
        </button>
      </div>
      <p className="hint">
        {lang === 'en'
          ? 'Frames extracted from the Basic Action PSDs; text and art are drawn live.'
          : '牌框从「基础行动」PSD 导出；文字与插画由渲染器实时排版。'}
      </p>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onLoadProject(f);
          e.target.value = '';
        }}
      />
    </aside>
  );
}
