import { useEffect, useMemo, useRef, useState } from 'react';
import { ImageAssetStore } from '../core/assets';
import type { ArtifactRecord, CardKind, SpellRecord, UnitRecord } from '../core/cards/types';
import { setFontLang } from '../core/fonts';
import ArtifactFields from './card-workspace/ArtifactFields';
import RecordActions from './RecordActions';
import { buildCardConfig } from './card-workspace/config';
import { layoutPlatesNote, layoutZonesNote, workspaceHint } from './card-workspace/copy';
import {
  exportCardImage,
  exportLayeredPsdFile,
  exportPsdBatchFile,
  exportProjectFile,
  exportTableFile,
  importTableFile,
  loadProjectFile,
} from './card-workspace/io';
import OdysseyUnitBackPreview from './card-workspace/OdysseyUnitBackPreview';
import {
  clone,
  loadRecords,
  newRecord,
  persistRecords,
  preferredRecord,
  tagOf,
  titleOf,
  type AnyCard,
} from './card-workspace/model';
import SpellFields from './card-workspace/SpellFields';
import { useCardTextTools } from './card-workspace/text-tools';
import UnitFields from './card-workspace/UnitFields';
import { useCardPreview } from './card-workspace/use-card-preview';
import { usePreviewAssets, useCardArtAssets } from './card-workspace/use-preview-assets';
import { useDraftHistory } from './editor-history';
import { useEditorShortcuts } from './editor-shortcuts';
import { deleteRecordAndRenumber, insertCopyBelow } from './record-list';
import type { Lang } from './i18n';

interface Props {
  kind: CardKind;
  lang: Lang;
  t: (key: string) => string;
}

export default function CardWorkspace({ kind, lang, t }: Props) {
  const [records, setRecords] = useState<AnyCard[]>(() => loadRecords(kind));
  const [selectedId, setSelectedId] = useState(() => preferredRecord(records).id);
  const { draft, update: updateDraft, replaceDraft, undo, redo } = useDraftHistory<AnyCard>(
    () => preferredRecord(records),
    clone,
  );
  const [message, setMessage] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [showGuides, setShowGuides] = useState(true);
  const assetStore = useMemo(() => new ImageAssetStore(), []);
  const [cardArtNonce, setCardArtNonce] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const tableRef = useRef<HTMLInputElement>(null);

  const update = (mutate: (record: AnyCard) => void) => {
    updateDraft(mutate);
    setMessage('');
  };

  const textTools = useCardTextTools({ draft, lang, update, setMessage });

  useEffect(() => {
    setFontLang(lang);
  }, [lang]);

  const assetsReady = usePreviewAssets(kind, assetStore);

  useEffect(() => {
    persistRecords(kind, records);
  }, [kind, records]);

  const config = useMemo(() => buildCardConfig(kind, assetStore), [kind, assetStore]);

  const {
    previewRef,
    onPreviewPointerDown,
    onPreviewPointerMove,
    onPreviewPointerUp,
    onPreviewWheel,
  } = useCardPreview({
    kind,
    lang,
    draft,
    config,
    assetStore,
    assetsReady,
    cardArtNonce,
    showGuides,
    update,
    setWarnings,
  });

  useCardArtAssets(kind, assetStore, setCardArtNonce);

  const select = (id: string) => {
    const found = records.find((record) => record.id === id);
    if (!found) return;
    setSelectedId(id);
    replaceDraft(found);
    setMessage('');
  };

  const save = () => {
    setRecords((previous) => previous.map((record) => (record.id === draft.id ? clone(draft) : record)));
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
    const next = newRecord(kind, records.length + 1, lang);
    setRecords((previous) => [...previous, next]);
    setSelectedId(next.id);
    replaceDraft(next);
    setMessage('');
  };

  const duplicateRecord = () => {
    const copy = clone(draft);
    copy.id = `${kind}-${Date.now()}`;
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
    setWarnings([]);
    setMessage(lang === 'en' ? 'Deleted' : '已删除');
  };

  const exportCard = async (mode: 'trim' | 'bleed') => {
    setMessage(await exportCardImage({ kind, draft, mode, assetStore, lang, renderBleed: config.render }));
  };

  const exportLayeredPsd = async () => {
    setBusy(true);
    try {
      setMessage(await exportLayeredPsdFile({ kind, draft, assetStore, lang }));
    } catch (e) {
      setMessage(`PSD export failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const exportPsdBatch = async () => {
    setBusy(true);
    setMessage(lang === 'en' ? 'Exporting layered PSDs…' : '批量导出分层 PSD 中…');
    try {
      setMessage(
        await exportPsdBatchFile({
          kind,
          records,
          assetStore,
          lang,
          onProgress: (progress) => setMessage(progress),
        }),
      );
    } catch (e) {
      setMessage(`PSD batch export failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const exportProject = () => {
    exportProjectFile(kind, records);
  };

  // 2026-12-14 表格导入 / 导出（双语表头；中英文取值都能识别）
  const exportTable = () => {
    exportTableFile(kind, records, lang);
  };
  const importTable = async (file: File) => {
    try {
      const result = await importTableFile(kind, file, records, lang);
      setRecords(result.records);
      const firstTouched = result.firstTouched;
      if (firstTouched) {
        setSelectedId(firstTouched.id);
        replaceDraft(firstTouched);
      }
      setMessage(result.message);
      if (result.issues.length) console.warn('表格导入问题', result.issues);
    } catch (error) {
      setMessage(`${lang === 'en' ? 'Table import failed: ' : '表格导入失败：'}${(error as Error).message}`);
    }
  };

  const loadProject = async (file: File) => {
    try {
      const result = await loadProjectFile(kind, file, lang);
      setRecords(result.records);
      setSelectedId(result.records[0].id);
      replaceDraft(result.records[0]);
      setMessage(result.message);
    } catch (error) {
      setMessage(`${lang === 'en' ? 'Invalid project: ' : '项目文件无效：'}${(error as Error).message}`);
    }
  };

  const spellDraft = draft as SpellRecord;
  const artifactDraft = draft as ArtifactRecord;
  const unitDraft = draft as UnitRecord;
  const artDraggable = (kind === 'unit' || kind === 'artifact') && Boolean((draft as UnitRecord | ArtifactRecord).art);
  const odysseyUnit = kind === 'unit' && unitDraft.odysseyUnit === true;
  const frontCanvas = (
    <canvas
      ref={previewRef}
      width={config.size.width}
      height={config.size.height}
      className={`preview${artDraggable ? ' art-drag' : ''}`}
      onPointerDown={onPreviewPointerDown}
      onPointerMove={onPreviewPointerMove}
      onPointerUp={onPreviewPointerUp}
      onPointerCancel={onPreviewPointerUp}
      onWheel={onPreviewWheel}
    />
  );

  return (
    <div className="workspace">
      <aside className="sidebar">
        <div className="sidebar-head">
          <h2>{config.label[lang]}</h2>
          <div className="row">
            <button className="mini" onClick={create}>
              + {t('list.new')}
            </button>
          </div>
        </div>
        <ul className="record-list">
          {records.map((record) => (
            <li
              key={record.id}
              className={record.id === selectedId ? 'active' : ''}
              onClick={() => select(record.id)}
            >
              <span className="num">{record.number}</span>
              <span className="name">{titleOf(record)}</span>
              <span className="muted">{tagOf(kind, record, lang)}</span>
            </li>
          ))}
        </ul>
        <div className="toolbar">
          <button onClick={exportProject}>{lang === 'en' ? 'Export project' : '导出项目'}</button>
          <button onClick={() => fileRef.current?.click()}>{lang === 'en' ? 'Load project' : '载入项目'}</button>
        </div>
        <div className="toolbar">
          <button onClick={exportTable} title={lang === 'en' ? 'Export CSV (current language)' : '导出 CSV（按当前语言）'}>
            {lang === 'en' ? 'Export table' : '导出表格'}
          </button>
          <button onClick={() => tableRef.current?.click()} title={lang === 'en' ? 'Import CSV / XLSX' : '导入 CSV / XLSX'}>
            {lang === 'en' ? 'Import table' : '导入表格'}
          </button>
        </div>
        <input
          ref={tableRef}
          type="file"
          accept=".csv,.xlsx,.xls"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void importTable(file);
            e.target.value = '';
          }}
        />
        <p className="hint">{workspaceHint(kind, lang)}</p>
        <p className="hint">
          {lang === 'en'
            ? 'Text boxes follow the author card: title at y=62 / y=586; body at y=164 / y=680; body uses SimHei 29 with 41.67 leading (1.43).'
            : '正文按作者卡牌排版：标题中心 y≈91 / 615，正文中心 y≈319 / 843；正文使用 SimHei 29、行高 41.67（1.43）。'}
        </p>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void loadProject(file);
            e.target.value = '';
          }}
        />
      </aside>

      <main className="stage">
        <div className="stage-head">
          <h2>{t('preview.title')}</h2>
          <span className="muted">
            {config.size.width} × {config.size.height} · {lang === 'en' ? 'trim' : '成品'} {config.trim.width} × {config.trim.height} · 300 DPI
          </span>
        </div>
        <div className={odysseyUnit ? 'canvas-wrap card-pair-wrap' : 'canvas-wrap'}>
          {odysseyUnit ? (
            <div className="card-pair">
              <div className="card-side">
                <span className="card-side-label">{lang === 'en' ? 'Front' : '正面'}</span>
                {frontCanvas}
              </div>
              <div className="card-side">
                <span className="card-side-label">{lang === 'en' ? 'Back' : '背面'}</span>
                <OdysseyUnitBackPreview
                  unit={unitDraft}
                  assetStore={assetStore}
                  assetsReady={assetsReady}
                  width={config.size.width}
                  height={config.size.height}
                  lang={lang}
                />
              </div>
            </div>
          ) : (
            frontCanvas
          )}
        </div>
        <div className="stage-controls">
          <button onClick={() => exportCard('trim')}>
            {lang === 'en' ? `Export trim ${config.trim.width}×${config.trim.height}` : `导出成品 ${config.trim.width}×${config.trim.height}`}
          </button>
          <button onClick={() => exportCard('bleed')}>
            {lang === 'en' ? `Export bleed ${config.size.width}×${config.size.height}` : `导出出血 ${config.size.width}×${config.size.height}`}
          </button>
          <button disabled={!assetsReady || busy} onClick={() => void exportLayeredPsd()}>
            {lang === 'en' ? 'Export layered PSD' : '导出分层 PSD'}
          </button>
          <button disabled={!assetsReady || busy} onClick={() => void exportPsdBatch()}>
            {lang === 'en' ? 'Batch layered PSD' : '批量分层 PSD'}
          </button>
          {kind !== 'spell' && (
            <label className="check">
              <input type="checkbox" checked={showGuides} onChange={(e) => setShowGuides(e.target.checked)} />
              {lang === 'en' ? 'Guides' : '参考线'}
            </label>
          )}
          <span className="spacer" />
          <span className="muted">{message}</span>
        </div>
        {warnings.length > 0 && (
          <ul className="warnings">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        )}
      </main>

      <section className="panel">
        <div className="panel-head">
          <h2>{lang === 'en' ? 'Properties' : '属性'}</h2>
          <RecordActions
            lang={lang}
            t={t}
            recordLabel={`${draft.number} ${draft.title}`}
            deleteDisabled={records.length <= 1}
            onSave={save}
            onDuplicate={duplicateRecord}
            onDelete={deleteRecord}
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
                  value={(draft as { quantity?: number }).quantity ?? 1}
                  onChange={(e) =>
                    update((r) => {
                      (r as { quantity?: number }).quantity = Math.max(1, Math.min(99, Number(e.target.value) || 1));
                    })
                  }
                />
              </label>
            </div>

            {kind === 'spell' && (
              <SpellFields lang={lang} spell={spellDraft} update={update} textTools={textTools} />
            )}

            {kind === 'artifact' && (
              <ArtifactFields
                lang={lang}
                artifact={artifactDraft}
                assetStore={assetStore}
                update={update}
                setMessage={setMessage}
                textTools={textTools}
              />
            )}

            {kind === 'unit' && (
              <UnitFields
                lang={lang}
                unit={unitDraft}
                assetStore={assetStore}
                update={update}
                setMessage={setMessage}
              />
            )}
          </fieldset>

          <fieldset>
            <legend>{lang === 'en' ? 'Layout notes' : '排版说明'}</legend>
            <p className="hint">
              {layoutZonesNote(kind, lang)}
            </p>
            <p className="hint">
              {layoutPlatesNote(lang)}
            </p>
          </fieldset>

          <fieldset>
            <legend>{lang === 'en' ? 'Notes' : '备注'}</legend>
            <label className="field">
              <span>{t('form.notes')}</span>
              <textarea rows={2} value={draft.notes ?? ''} onChange={(e) => update((r) => (r.notes = e.target.value || undefined))} />
            </label>
          </fieldset>
        </div>
      </section>
    </div>
  );
}
