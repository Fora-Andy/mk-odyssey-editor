import { useEffect, useMemo, useState } from 'react';
import { ImageAssetStore } from '../core/assets';
import { getAllArt } from '../core/art-db';
import { loadProliferationFont, setFontLang } from '../core/fonts';
import {
  PROLIFERATION_BACK_ASSET,
  PROLIFERATION_BACKGROUND_ASSET,
  PROLIFERATION_FRAME_ASSET,
  PROLIFERATION_PUNISHMENT_ASSET,
  PROLIFERATION_REWARD_ASSET,
} from '../core/proliferation/template';
import type { ProliferationRecord } from '../core/proliferation/types';
import type { Lang } from './i18n';
import ProliferationSidebar from './proliferation/ProliferationSidebar';
import ProliferationPreviewCanvas from './proliferation/ProliferationPreviewCanvas';
import ProliferationPropertiesPanel from './proliferation/ProliferationPropertiesPanel';
import {
  exportProliferationBatchFile,
  exportProliferationProject,
  exportProliferationTable,
  importProliferationTable,
  parseProliferationProject,
} from './proliferation/proliferation-io';
import { useDraftHistory } from './editor-history';
import { useEditorShortcuts } from './editor-shortcuts';
import { deleteRecordAndRenumber, insertCopyBelow } from './record-list';
import { ART_PREFIX, STORAGE_KEY, clone, loadRecords, preferredRecord } from './proliferation/proliferation-records';

interface Props {
  lang: Lang;
  t: (key: string) => string;
}

/** 增生卡工作区：四色背景/牌框、通用背面、怨霊红色标题与正面/背面奖励惩罚标志，正背面同时可见。 */
export default function ProliferationWorkspace({ lang, t }: Props) {
  const [records, setRecords] = useState<ProliferationRecord[]>(loadRecords);
  const [selectedId, setSelectedId] = useState(() => preferredRecord(records).id);
  const { draft, update, replaceDraft, undo, redo } = useDraftHistory<ProliferationRecord>(
    () => clone(preferredRecord(records)),
    clone,
  );
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [assetNonce, setAssetNonce] = useState(0);
  const [message, setMessage] = useState('');
  const store = useMemo(() => new ImageAssetStore(), []);

  const updateDraft = (mutate: (record: ProliferationRecord) => void) => {
    update(mutate);
    setMessage('');
  };

  // 加载当前颜色套的背景、增生牌框、通用背面、奖励/惩罚图标和专用的 Onryou 标题字体。
  useEffect(() => {
    let alive = true;
    const need = [
      PROLIFERATION_BACKGROUND_ASSET[draft.colorSet],
      PROLIFERATION_FRAME_ASSET[draft.colorSet],
      PROLIFERATION_BACK_ASSET,
      ...Object.values(PROLIFERATION_REWARD_ASSET),
      ...Object.values(PROLIFERATION_PUNISHMENT_ASSET),
    ];
    Promise.all([store.load(need), loadProliferationFont()]).then(() => {
      if (!alive) return;
      setReady(true);
      setAssetNonce((n) => n + 1);
    });
    return () => {
      alive = false;
    };
  }, [store, draft.colorSet]);

  useEffect(() => {
    setFontLang(lang);
  }, [lang]);

  // 重新打开页面时，把 IndexedDB 里属于增生卡的插画重新解码进预览。
  useEffect(() => {
    let alive = true;
    void getAllArt().then(async (entries) => {
      if (!alive) return;
      const loads: Promise<boolean>[] = [];
      for (const [id, dataUrl] of Object.entries(entries)) {
        if (id.startsWith(ART_PREFIX)) loads.push(store.loadDataUrl(id, dataUrl));
      }
      if (!loads.length) return;
      await Promise.all(loads);
      if (alive) setAssetNonce((n) => n + 1);
    });
    return () => {
      alive = false;
    };
  }, [store]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch {
      /* ignore quota */
    }
  }, [records]);

  const select = (id: string) => {
    const found = records.find((record) => record.id === id);
    if (!found) return;
    setSelectedId(id);
    replaceDraft(found);
    setMessage('');
  };

  const save = () => {
    setRecords((prev) => prev.map((record) => (record.id === draft.id ? clone(draft) : record)));
    setMessage(lang === 'en' ? 'Saved' : '已保存到列表');
  };

  useEditorShortcuts({
    undo: () => {
      if (undo()) setMessage('');
    },
    redo: () => {
      if (redo()) setMessage('');
    },
    save,
  });

  const create = () => {
    const record: ProliferationRecord = {
      schemaVersion: 1,
      id: `proliferation-${Date.now()}`,
      number: `P${String(records.length + 1).padStart(2, '0')}`,
      title: lang === 'en' ? 'New proliferation' : '新牌',
      colorSet: 'green',
      quantity: 1,
    };
    setRecords((prev) => [...prev, record]);
    setSelectedId(record.id);
    replaceDraft(record);
    setMessage('');
  };

  const duplicateRecord = () => {
    const copy = clone(draft);
    copy.id = `proliferation-${Date.now()}`;
    const result = insertCopyBelow(records, selectedId, copy);
    setRecords(result.records);
    setSelectedId(result.copy.id);
    replaceDraft(result.copy);
    setMessage(lang === 'en' ? 'Duplicated' : '已复制');
  };

  const deleteRecord = () => {
    if (records.length <= 1) return;
    const result = deleteRecordAndRenumber(records, selectedId);
    if (!result.next) return;
    setRecords(result.records);
    setSelectedId(result.next.id);
    replaceDraft(result.next);
    setMessage(lang === 'en' ? 'Deleted' : '已删除');
  };

  const exportProject = () => {
    exportProliferationProject(records);
  };

  const exportTable = () => {
    exportProliferationTable(records, lang);
  };

  const loadProject = async (file: File) => {
    try {
      const imported = parseProliferationProject(await file.text());
      setRecords(imported);
      setSelectedId(imported[0].id);
      replaceDraft(imported[0]);
      setMessage(lang === 'en' ? 'Project loaded' : '项目已载入');
    } catch (error) {
      setMessage(`${lang === 'en' ? 'Invalid project: ' : '项目文件无效：'}${(error as Error).message}`);
    }
  };

  const importTable = async (file: File) => {
    try {
      const result = await importProliferationTable(file, records, lang);
      setRecords(result.records);
      if (result.firstTouched) {
        setSelectedId(result.firstTouched.id);
        replaceDraft(result.firstTouched);
      }
      setMessage(result.message);
      if (result.issues.length) console.warn('表格导入问题', result.issues);
    } catch (error) {
      setMessage(`${lang === 'en' ? 'Table import failed: ' : '表格导入失败：'}${(error as Error).message}`);
    }
  };

  const exportBatch = async (mode: 'trim' | 'bleed') => {
    setBusy(true);
    setMessage(lang === 'en' ? 'Exporting…' : '批量导出中…');
    try {
      setMessage(await exportProliferationBatchFile({ records, mode, assetStore: store, lang }));
    } catch (error) {
      setMessage(`Batch export failed: ${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="workspace">
      <ProliferationSidebar
        lang={lang}
        t={t}
        records={records}
        selectedId={selectedId}
        busy={busy}
        onCreate={create}
        onSelect={select}
        onExportProject={exportProject}
        onLoadProject={loadProject}
        onExportTable={exportTable}
        onImportTable={importTable}
        onExportBatch={exportBatch}
      />

      <main className="stage">
        <div className="stage-head">
          <h2>{t('preview.title')}</h2>
          <span className="muted">{lang === 'en' ? '822 × 1122 · 300 DPI' : '822 × 1122 · 300 DPI'}</span>
        </div>
        <div className="canvas-wrap card-pair-wrap">
          <ProliferationPreviewCanvas
            draft={draft}
            store={store}
            ready={ready}
            assetNonce={assetNonce}
            lang={lang}
            update={updateDraft}
          />
        </div>
        <div className="stage-controls">
          <span className="muted">{message}</span>
        </div>
      </main>

      <ProliferationPropertiesPanel
        lang={lang}
        t={t}
        draft={draft}
        update={updateDraft}
        save={save}
        onDuplicate={duplicateRecord}
        onDelete={deleteRecord}
        deleteDisabled={records.length <= 1}
        store={store}
        setMessage={setMessage}
      />
    </div>
  );
}
