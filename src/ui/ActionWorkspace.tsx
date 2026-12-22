import { useEffect, useMemo, useState } from 'react';
import { ImageAssetStore } from '../core/assets';
import { getAllArt, getArt } from '../core/art-db';
import { PRIVATE_SEED_EVENT } from '../core/private-seed';
import { loadWebFonts, setFontLang } from '../core/fonts';
import {
  DEFAULT_ACTION_BADGE,
  actionBadgeAsset,
} from '../core/action/template';
import { buildActionBatch } from '../core/action/batch';
import { cardBatchZipFileName } from '../core/card-jpg-batch';
import { renderActionExport } from '../core/action/renderer';
import { buildActionPsd, CARD_PSD_PAGE, CARD_TEMPLATE_PAGE_ASSET, cardPsdFileName, writeCardPsd } from '../core/cards/export-psd';
import { CARD_BACK_ASSET, backDataUrl, buildFrontBackZip, drawBackCanvas } from '../core/export-pair';
import { PSD_MIME } from '../core/psd/layers';
import { buildPsdZip } from '../core/psd/batch';
import { downloadBlob } from '../core/download';
import type { ActionRecord } from '../core/action/types';
import type { Lang } from './i18n';
import ActionSidebar from './action/ActionSidebar';
import ActionPreviewCanvas from './action/ActionPreviewCanvas';
import ActionPropertiesPanel from './action/ActionPropertiesPanel';
import { deleteRecordAndRenumber, insertCopyBelow } from './record-list';
import { useDraftHistory } from './editor-history';
import { useEditorShortcuts } from './editor-shortcuts';
import {
  ART_PREFIX,
  STORAGE_KEY,
  clone,
  initialDraft,
  loadRecords,
  preferredRecord,
} from './action/action-records';
import {
  downloadActionProject,
  downloadActionTable,
  importActionTable,
  parseActionProject,
} from './action/action-io';
import { actionBatchAssetPaths, actionPreviewAssetPaths } from './action/action-assets';

interface Props {
  lang: Lang;
  t: (key: string) => string;
}

/** 批量/预览前把 IndexedDB 里的全部行动卡插画读进 store，避免切卡或批量时丢插画。 */
async function loadAllActionArt(store: ImageAssetStore): Promise<void> {
  const entries = await getAllArt();
  await Promise.all(
    Object.entries(entries)
      .filter(([id]) => id.startsWith(ART_PREFIX))
      .map(([id, dataUrl]) => store.loadDataUrl(id, dataUrl)),
  );
}

/** 单独导出当前卡时，按需把这张卡的插画读进 store。 */
async function ensureActionArt(store: ImageAssetStore, assetId?: string): Promise<void> {
  if (!assetId || store.get(assetId)) return;
  try {
    const dataUrl = await getArt(assetId);
    if (dataUrl) await store.loadDataUrl(assetId, dataUrl);
  } catch {
    /* IndexedDB 不可用时仍让渲染器继续，缺插画会在导出警告里体现 */
  }
}

/** 当前卡预览 / 单张导出前，确保牌框、文本框、角标、字体和当前插画都已加载。 */
async function ensureCurrentActionAssets(
  store: ImageAssetStore,
  record: ActionRecord,
  badgeAssetKey: string,
): Promise<void> {
  await Promise.all([
    store.load(actionPreviewAssetPaths(record, badgeAssetKey)),
    loadWebFonts(),
    ensureActionArt(store, record.art?.assetId),
  ]);
}

/** 批量导出前把所有颜色/等级牌框、时机、角标、卡背、插画和字体都备齐。 */
async function ensureBatchActionAssets(
  store: ImageAssetStore,
  records: ActionRecord[],
  includeTemplatePage = false,
): Promise<void> {
  const paths = actionBatchAssetPaths(records);
  if (includeTemplatePage) paths.push(CARD_TEMPLATE_PAGE_ASSET);
  await Promise.all([store.load(paths), loadAllActionArt(store), loadWebFonts()]);
}

export default function ActionWorkspace({ lang, t }: Props) {
  const [records, setRecords] = useState<ActionRecord[]>(loadRecords);
  const [selectedId, setSelectedId] = useState(() => preferredRecord(records).id);
  const { draft, update, replaceDraft, undo, redo } = useDraftHistory<ActionRecord>(
    () => initialDraft(records),
    clone,
  );
  const [ready, setReady] = useState(false);
  const [assetNonce, setAssetNonce] = useState(0);
  const [showGuides, setShowGuides] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const store = useMemo(() => new ImageAssetStore(), []);

  /**
   * 只加载当前卡片用得到的素材：当前颜色套的底色+文本框、当前角标、高级行动等级、时机图标、小图标。
   * 以前是 8 套牌框（含合并牌框）一次全拉 ~33MB，慢网络下预览要等几十秒。
   */
  const badgeAssetKey = actionBadgeAsset(draft.badge ?? DEFAULT_ACTION_BADGE) ?? '';
  useEffect(() => {
    let alive = true;
    setReady(false);
    void ensureCurrentActionAssets(store, draft, badgeAssetKey).then(() => {
      if (!alive) return;
      setReady(true);
      setAssetNonce((n) => n + 1);
    });
    return () => {
      alive = false;
    };
  }, [store, draft.colorSet, draft.tier, draft.rank, badgeAssetKey, draft.art?.assetId]);

  // 卡面字体跟编辑器语言走
  useEffect(() => {
    setFontLang(lang);
  }, [lang]);

  // 上传过 / 导入过 / 本机个人数据自动装载的行动卡插画；载入完成后触发一次重绘
  useEffect(() => {
    let alive = true;
    const loadArt = () => {
      void loadAllActionArt(store)
        .then(() => {
          if (alive) setAssetNonce((n) => n + 1);
        })
        .catch(() => {
          /* IndexedDB 不可用时不影响预览 */
        });
    };
    loadArt();
    // 个人数据插画在页面渲染后才写入 IndexedDB，写完派发事件 → 这里补一次重绘
    window.addEventListener(PRIVATE_SEED_EVENT, loadArt);
    return () => {
      alive = false;
      window.removeEventListener(PRIVATE_SEED_EVENT, loadArt);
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
    const found = records.find((r) => r.id === id);
    if (!found) return;
    setSelectedId(id);
    replaceDraft(found);
    setMessage('');
  };

  const save = () => {
    setRecords((prev) => prev.map((r) => (r.id === draft.id ? clone(draft) : r)));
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
    const r: ActionRecord = {
      schemaVersion: 1,
      id: `action-${Date.now()}`,
      number: `A${records.length + 1}`,
      title: lang === 'en' ? 'New action' : '新行动',
      colorSet: 'green',
      rank: 'I',
      tier: 'basic',
      badge: { kind: 'none' },
      timings: [],
      basicText: '',
      powerText: '',
    };
    setRecords((prev) => [...prev, r]);
    setSelectedId(r.id);
    replaceDraft(r);
  };

  const duplicateRecord = () => {
    const copy = clone(draft);
    copy.id = `action-${Date.now()}`;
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

  const exportCard = async (mode: 'trim' | 'bleed') => {
    const createCanvas = (w: number, h: number) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    };
    await ensureCurrentActionAssets(store, draft, badgeAssetKey);
    const result = renderActionExport(draft, store, mode, createCanvas);
    const size = mode === 'trim' ? { width: 750, height: 1050 } : { width: 822, height: 1122 };
    const back = store.get(CARD_BACK_ASSET) as unknown as { width: number; height: number } | undefined;
    const backData = back ? backDataUrl(drawBackCanvas(createCanvas, size, back as never)) : result.dataUrl;
    const zip = await buildFrontBackZip([
      {
        number: draft.number,
        title: draft.title,
        frontDataUrl: result.dataUrl,
        backDataUrl: backData,
        copies: draft.quantity ?? 1,
      },
    ]);
    downloadBlob(zip.data, `${draft.number}_${draft.title}_${mode}_jpg.zip`);
    setMessage(
      lang === 'en'
        ? `Exported ${mode} (${result.size}px)`
        : `已导出${mode === 'trim' ? '成品' : '出血'}（${result.size}px）`,
    );
  };

  const exportBatch = async (mode: 'trim' | 'bleed') => {
    setBusy(true);
    setMessage(lang === 'en' ? 'Exporting…' : '批量导出中…');
    try {
      await ensureBatchActionAssets(store, records);
      const result = await buildActionBatch(records, store, mode, (w, h) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
      });
      downloadBlob(result.data, cardBatchZipFileName('action', mode, result.manifest.size));
      setMessage(
        lang === 'en'
          ? `Exported ${result.manifest.records.length} cards`
          : `已导出 ${result.manifest.records.length} 张`,
      );
    } catch (e) {
      setMessage(`Batch export failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const createDomCanvas = (w: number, h: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  };

  const exportLayeredPsd = async () => {
    setBusy(true);
    try {
      await ensureCurrentActionAssets(store, draft, badgeAssetKey);
      const agPsd = await import('ag-psd');
      const build = buildActionPsd(draft, store, createDomCanvas);
      downloadBlob(writeCardPsd(build, agPsd), cardPsdFileName(draft.number, draft.title), PSD_MIME);
      setMessage(
        lang === 'en'
          ? `Exported layered PSD (${build.entries.length} layers, ${build.entries.filter((entry) => entry.text).length} editable text layers, 822×1122, 300 DPI)`
          : `已导出分层 PSD（${build.entries.length} 个图层，其中 ${build.entries.filter((entry) => entry.text).length} 个可编辑文本层，822×1122，300 DPI）`,
      );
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
      await ensureBatchActionAssets(store, records, true);
      const agPsd = await import('ag-psd');
      const result = await buildPsdZip({
        kind: 'action',
        page: CARD_PSD_PAGE,
        records,
        describe: (record) => ({ number: record.number, title: record.title }),
        build: (record) => ({
          fileName: cardPsdFileName(record.number, record.title),
          bytes: writeCardPsd(buildActionPsd(record, store, createDomCanvas), agPsd),
        }),
        onProgress: (done, total, label) =>
          setMessage(lang === 'en' ? `Layered PSD ${done}/${total} (${label})` : `分层 PSD ${done}/${total}（${label}）`),
        yieldToUi: () => new Promise((resolve) => setTimeout(resolve, 0)),
      });
      downloadBlob(result.data, `odyssey-actions_psd_${CARD_PSD_PAGE.width}x${CARD_PSD_PAGE.height}.zip`);
      setMessage(
        lang === 'en'
          ? `Exported ${result.files.length} layered PSDs (${result.skipped.length} skipped)${result.skipped[0] ? `; first reason: ${result.skipped[0].reason}` : ''}`
          : `已导出 ${result.files.length} 个分层 PSD（跳过 ${result.skipped.length} 个）${result.skipped[0] ? `；首个原因：${result.skipped[0].reason}` : ''}`,
      );
    } catch (e) {
      setMessage(`PSD batch export failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const exportProject = () => {
    downloadActionProject(records);
  };

  const loadProject = async (file: File) => {
    try {
      const normalized = parseActionProject(await file.text());
      setRecords(normalized);
      setSelectedId(normalized[0].id);
      replaceDraft(normalized[0]);
      setMessage(lang === 'en' ? 'Project loaded' : '项目已载入');
    } catch (e) {
      setMessage(`${lang === 'en' ? 'Invalid project: ' : '项目文件无效：'}${(e as Error).message}`);
    }
  };

  const exportTable = () => {
    downloadActionTable(records, lang);
  };
  const importTable = async (file: File) => {
    try {
      const applied = await importActionTable(file, records);
      setRecords(applied.records);
      if (applied.firstTouched) {
        setSelectedId(applied.firstTouched.id);
        replaceDraft(applied.firstTouched);
      }
      setMessage(
        lang === 'en'
          ? `Table imported: ${applied.created} added, ${applied.updated} updated${applied.issues.length ? `, ${applied.issues.length} issue(s)` : ''}`
          : `表格导入完成：新增 ${applied.created}、更新 ${applied.updated}${applied.issues.length ? `，${applied.issues.length} 条问题` : ''}`,
      );
      if (applied.issues.length) console.warn('表格导入问题', applied.issues);
    } catch (error) {
      setMessage(`${lang === 'en' ? 'Table import failed: ' : '表格导入失败：'}${(error as Error).message}`);
    }
  };

  return (
    <div className="workspace">
      <ActionSidebar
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
          <span className="muted">
            {lang === 'en' ? '822 × 1122 · trim 750 × 1050 · 300 DPI' : '822 × 1122 · 成品 750 × 1050 · 300 DPI'}
          </span>
        </div>
        <div className="canvas-wrap">
          <ActionPreviewCanvas
            draft={draft}
            store={store}
            ready={ready}
            assetNonce={assetNonce}
            showGuides={showGuides}
            lang={lang}
            update={update}
          />
        </div>
        <div className="stage-controls">
          <button disabled={!ready} onClick={() => exportCard('trim')}>
            {lang === 'en' ? 'Export trim 750×1050' : '导出成品 750×1050'}
          </button>
          <button disabled={!ready} onClick={() => exportCard('bleed')}>
            {lang === 'en' ? 'Export bleed 822×1122' : '导出出血 822×1122'}
          </button>
          <button disabled={!ready || busy} onClick={() => void exportLayeredPsd()}>
            {lang === 'en' ? 'Export layered PSD' : '导出分层 PSD'}
          </button>
          <button disabled={!ready || busy} onClick={() => void exportPsdBatch()}>
            {lang === 'en' ? 'Batch layered PSD' : '批量分层 PSD'}
          </button>
          <label className="check">
            <input type="checkbox" checked={showGuides} onChange={(e) => setShowGuides(e.target.checked)} />
            {lang === 'en' ? 'Guides' : '参考线'}
          </label>
          <span className="spacer" />
          <span className="muted">{message}</span>
        </div>
      </main>

      <ActionPropertiesPanel
        lang={lang}
        t={t}
        draft={draft}
        update={update}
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
