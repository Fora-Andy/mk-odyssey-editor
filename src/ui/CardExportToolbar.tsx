import { useRef } from 'react';
import type { Lang } from './i18n';

interface Props {
  lang: Lang;
  busy?: boolean;
  onExportProject: () => void;
  onLoadProject: (file: File) => void;
  onExportTable: () => void;
  onImportTable: (file: File) => void;
  onExportBatch: (mode: 'trim' | 'bleed') => void;
}

/**
 * 所有卡牌编辑页共用的六个导出入口：
 * 导出项目 / 载入项目 / 导出表格 / 导入表格 / 批量成品 ZIP / 批量出血 ZIP。
 *
 * 具体的数据导入导出和渲染由各页提供；按钮布局、文件选择器、批次编号与下载命名统一在这里控制。
 */
export default function CardExportToolbar({
  lang,
  busy = false,
  onExportProject,
  onLoadProject,
  onExportTable,
  onImportTable,
  onExportBatch,
}: Props) {
  const projectRef = useRef<HTMLInputElement>(null);
  const tableRef = useRef<HTMLInputElement>(null);

  return (
    <div className="toolbar">
      <button onClick={onExportProject}>{lang === 'en' ? 'Export project' : '导出项目'}</button>
      <button onClick={() => projectRef.current?.click()}>
        {lang === 'en' ? 'Load project' : '载入项目'}
      </button>
      <button onClick={onExportTable} title={lang === 'en' ? 'Export CSV (current language)' : '导出 CSV（按当前语言）'}>
        {lang === 'en' ? 'Export table' : '导出表格'}
      </button>
      <button onClick={() => tableRef.current?.click()} title={lang === 'en' ? 'Import CSV / XLSX' : '导入 CSV / XLSX'}>
        {lang === 'en' ? 'Import table' : '导入表格'}
      </button>
      <button disabled={busy} onClick={() => void onExportBatch('trim')}>
        {lang === 'en' ? 'Batch trim ZIP' : '批量成品 ZIP'}
      </button>
      <button disabled={busy} onClick={() => void onExportBatch('bleed')}>
        {lang === 'en' ? 'Batch bleed ZIP' : '批量出血 ZIP'}
      </button>
      <input
        ref={tableRef}
        type="file"
        accept=".csv,.xlsx,.xls"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void onImportTable(file);
          event.target.value = '';
        }}
      />
      <input
        ref={projectRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void onLoadProject(file);
          event.target.value = '';
        }}
      />
    </div>
  );
}
