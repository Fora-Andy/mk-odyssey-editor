import { useEffect, useMemo, useRef, useState } from 'react';
import { ENEMIES } from './data/enemies';
import { ImageAssetStore } from './core/assets';
import { ICONS } from './core/icons';
import { BLEED_DIAMETER_PX, CUT_DIAMETER_PX, DEFAULT_DPI } from './core/punch';
import { DESIGN_SIZE } from './core/design';
import { renderDesign, renderPunch, renderBleedPage, domCanvasFactory } from './core/render-canvas';
import { buildEnemyPsd, writeEnemyPsd, enemyPsdFileName, ENEMY_PSD_PAGE, ENEMY_TEMPLATE_PAGE_ASSET } from './core/enemy-psd';
import { PSD_MIME } from './core/psd/layers';
import { buildPsdZip } from './core/psd/batch';
import { buildBatch, downloadBlob, downloadText } from './core/batch';
import { backDataUrl, buildFrontBackZip } from './core/export-pair';
import { drawEnemyBackCanvas, enemyBackAsset } from './core/enemy-back';
import { exportCanvasSize } from './core/batch';
import { serializeProject, parseProject, PROJECT_VERSION, STORAGE_KEY } from './core/storage';
import { validateEnemyRecord } from './core/schema';
import { importFactTable, type ImportResult } from './core/import/factTable';
import { getBakedAsset } from './core/baked';
import { allRenownAssets } from './core/renown';
import { loadWebFonts, setFontLang } from './core/fonts';
import { buildTemplateCsv, FIELD_DICTIONARY } from './core/import/template';
import { buildTemplateXlsx } from './core/import/xlsx';
import { getAllArt, putArt } from './core/art-db';
import type { EnemyRecord } from './core/types';
import { buildEnemyViewModel } from './types/enemy/adapter';
import EnemyForm from './ui/EnemyForm';
import ActionWorkspace from './ui/ActionWorkspace';
import CardWorkspace from './ui/CardWorkspace';
import SummonWorkspace from './ui/SummonWorkspace';
import HomePage from './ui/HomePage';
import { makeT, COLOR_LABEL as COLOR_LABEL_I18N, type Lang } from './ui/i18n';

type Tab = 'home' | 'enemy' | 'action' | 'spell' | 'artifact' | 'unit' | 'summon' | 'settings';
const TABS: Tab[] = ['home', 'enemy', 'action', 'spell', 'artifact', 'unit', 'summon', 'settings'];

const ALL_ASSETS = [
  ...Object.values(ICONS).map((icon) => icon.asset),
  ...allRenownAssets(),
  ENEMY_TEMPLATE_PAGE_ASSET,
  'enemy/wreckage/page.png',
  'enemy/wreckage/design.png',
  // 敌人插画（enemy/base/* ~13MB）、烘焙贴图、敌人背面都按需加载，见下面的 record-assets effect / 导出流程。
];

const LANG_KEY = 'mk-odyssey-card-generator/lang';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function loadInitialRecords(): EnemyRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = parseProject(raw);
      if (parsed.ok) return parsed.project.records;
    }
  } catch {
    /* 忽略损坏的本地草稿 */
  }
  return ENEMIES.map(clone);
}

function newRecord(existing: EnemyRecord[]): EnemyRecord {
  const used = new Set(existing.map((r) => r.number));
  let n = 901;
  while (used.has(String(n))) n += 1;
  return {
    schemaVersion: 1,
    id: `enemy-${Date.now()}`,
    number: String(n),
    name: '',
    kind: 'enemy',
    color: 'green',
    templateId: 'enemy.base',
    templateVersion: 1,
    armour: { value: 1, variant: 'none' },
    attacks: [{ element: 'physical', value: 1, abilities: [] }],
    attackAbilities: [],
    defence: { resistances: [], abilities: [] },
    rewards: {},
    summons: [],
    notes: '',
  };
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => {
    const saved = localStorage.getItem(LANG_KEY);
    return saved === 'en' ? 'en' : 'zh';
  });
  const t = useMemo(() => makeT(lang), [lang]);
  const [cardsOpen, setCardsOpen] = useState(false);
  const [cardsPinned, setCardsPinned] = useState(false);
  const cardsMenuRef = useRef<HTMLDivElement | null>(null);
  /** 悬停收起延迟：按钮和下拉之间有 6px 空隙，鼠标穿过去时不要立刻收起 */
  const cardsCloseTimer = useRef<number | null>(null);

  const clearCardsClose = () => {
    if (cardsCloseTimer.current !== null) {
      window.clearTimeout(cardsCloseTimer.current);
      cardsCloseTimer.current = null;
    }
  };

  const scheduleCardsClose = () => {
    clearCardsClose();
    cardsCloseTimer.current = window.setTimeout(() => {
      setCardsOpen(false);
      cardsCloseTimer.current = null;
    }, 180);
  };

  useEffect(
    () => () => {
      if (cardsCloseTimer.current !== null) window.clearTimeout(cardsCloseTimer.current);
    },
    [],
  );

  // 功能牌下拉：点击页面其它位置或按 Esc 收起并取消固定
  useEffect(() => {
    if (!cardsOpen && !cardsPinned) return undefined;
    const onDown = (event: MouseEvent) => {
      if (cardsMenuRef.current?.contains(event.target as Node)) return;
      setCardsOpen(false);
      setCardsPinned(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setCardsOpen(false);
        setCardsPinned(false);
      }
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [cardsOpen, cardsPinned]);
  const [tab, setTab] = useState<Tab>(() => {
    if (typeof window !== 'undefined') {
      const fromQuery = new URLSearchParams(window.location.search).get('tab');
      if (fromQuery && (TABS as readonly string[]).includes(fromQuery)) {
        return fromQuery as Tab;
      }
      const fromHash = window.location.hash.replace('#', '');
      if ((TABS as readonly string[]).includes(fromHash)) return fromHash as Tab;
    }
    return 'home';
  });
  const [records, setRecords] = useState<EnemyRecord[]>(loadInitialRecords);
  const [selectedId, setSelectedId] = useState(() => records[0]?.id ?? '');
  const [draft, setDraft] = useState<EnemyRecord>(() => clone(records[0]));
  const [ready, setReady] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [showGuides, setShowGuides] = useState(true);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [jsonText, setJsonText] = useState(() => JSON.stringify(records[0], null, 2));
  const [importPreview, setImportPreview] = useState<ImportResult | null>(null);
  const [assetNonce, setAssetNonce] = useState(0);
  const store = useMemo(() => new ImageAssetStore(), []);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const renderNonce = useRef(0);
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    localStorage.setItem(LANG_KEY, lang);
    // 卡面字体跟着编辑器语言走（中文重宋体 / 英文 Bangle+MoolBoran）
    setFontLang(lang);
  }, [lang]);

  useEffect(() => {
    let alive = true;
    Promise.all([store.load(ALL_ASSETS), loadWebFonts()]).then(([failed]) => {
      if (!alive) return;
      setMissing(failed);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [store]);

  /**
   * 当前记录用到的素材按需加载：敌人插画（enemy/base/*，~1–2MB/张）+ 烘焙贴图。
   * 以前启动就预载全部插画和全部烘焙贴图（合计 120MB+），首屏被拖到不可用。
   */
  useEffect(() => {
    if (!ready) return undefined;
    let alive = true;
    const handle = window.setTimeout(() => {
      const needed: (string | undefined)[] = [];
      if (draft.art?.assetId) needed.push(draft.art.assetId);
      try {
        const { vm } = buildEnemyViewModel(draft);
        needed.push(...vm.placements.map((p) => getBakedAsset(p.iconId, p.value)));
      } catch {
        /* 模型还没准备好也没关系：渲染器会回退到代码绘制 */
      }
      const unique = [...new Set(needed.filter((x): x is string => !!x))];
      if (!unique.length) return;
      void store.load(unique).then(() => {
        if (alive) setAssetNonce((n) => n + 1);
      });
    }, 150);
    return () => {
      alive = false;
      window.clearTimeout(handle);
    };
  }, [draft, ready, store]);

  // 重新加载项目/导入记录后，把 dataURL 插画重新解码进资产库
  useEffect(() => {
    for (const r of records) {
      const art = r.art;
      if (art?.dataUrl && art.assetId) void store.loadDataUrl(art.assetId, art.dataUrl);
    }
  }, [records, store]);

  // 启动时把 IndexedDB 里上传过的插画灌回资产库
  useEffect(() => {
    let alive = true;
    void getAllArt().then((entries) => {
      if (!alive) return;
      for (const [id, dataUrl] of Object.entries(entries)) void store.loadDataUrl(id, dataUrl);
    });
    return () => {
      alive = false;
    };
  }, [store]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, serializeProject(records));
    } catch {
      /* 容量满时忽略 */
    }
  }, [records]);

  // 自动预览（改动后 120ms 合并重绘）
  useEffect(() => {
    if (!ready || !previewRef.current || tab !== 'enemy') return;
    const canvas = previewRef.current;
    const handle = window.setTimeout(() => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const { canvas: design, warnings: renderWarnings } = renderDesign(draft, store);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(design, 0, 0);
      if (showGuides) {
        const cx = DESIGN_SIZE / 2;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 0, 0, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cx, CUT_DIAMETER_PX / 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 0, 200, 0.8)';
        ctx.beginPath();
        ctx.arc(cx, cx, BLEED_DIAMETER_PX / 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      setWarnings(renderWarnings);
    }, 120);
    return () => window.clearTimeout(handle);
  }, [draft, ready, showGuides, store, tab, renderNonce, assetNonce, lang]);

  const update = (mutate: (record: EnemyRecord) => void) => {
    setDraft((prev) => {
      const next = clone(prev);
      mutate(next);
      return next;
    });
  };

  // 上传插画：解码后放进资产库，记录里存 dataURL 以便项目重载
  const importArt = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setMessage(lang === 'en' ? 'Not an image file' : '不是图片文件');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const img = new Image();
      img.onload = () => {
        const key = `upload:${draft.id}:${Date.now()}`;
        store.put(key, img);
        void putArt(key, dataUrl);
        update((r) => {
          r.art = { assetId: key, offsetX: 0, offsetY: 0, scale: 1, feather: 80 };
        });
        setMessage(lang === 'en' ? 'Art imported — drag in the preview to position' : '插画已导入，可在预览里拖动定位');
      };
      img.onerror = () => setMessage(lang === 'en' ? 'Image decode failed' : '图片解码失败');
      img.src = dataUrl;
    };
    reader.onerror = () => setMessage(lang === 'en' ? 'File read failed' : '文件读取失败');
    reader.readAsDataURL(file);
  };

  const toDesign = (clientX: number, clientY: number) => {
    const canvas = previewRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * DESIGN_SIZE,
      y: ((clientY - rect.top) / rect.height) * DESIGN_SIZE,
    };
  };

  const onPreviewPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draft.art) return;
    const p = toDesign(e.clientX, e.clientY);
    dragRef.current = { sx: p.x, sy: p.y, ox: draft.art.offsetX ?? 0, oy: draft.art.offsetY ?? 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPreviewPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const p = toDesign(e.clientX, e.clientY);
    update((r) => {
      if (!r.art) return;
      r.art.offsetX = Math.round(d.ox + p.x - d.sx);
      r.art.offsetY = Math.round(d.oy + p.y - d.sy);
    });
  };

  const onPreviewPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const onPreviewWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (!draft.art) return;
    const factor = e.deltaY > 0 ? 0.94 : 1.06;
    update((r) => {
      if (!r.art) return;
      r.art.scale = Math.min(4, Math.max(0.2, Math.round((r.art.scale ?? 1) * factor * 100) / 100));
    });
  };

  const saveDraft = () => {
    setRecords((prev) => prev.map((r) => (r.id === draft.id ? clone(draft) : r)));
    setMessage(t('msg.saved'));
  };

  const select = (id: string) => {
    const found = records.find((r) => r.id === id);
    if (!found) return;
    setSelectedId(id);
    setDraft(clone(found));
    setJsonText(JSON.stringify(found, null, 2));
    setMessage('');
  };

  const createRecord = () => {
    const r = newRecord(records);
    setRecords((prev) => [...prev, r]);
    setSelectedId(r.id);
    setDraft(clone(r));
    setJsonText(JSON.stringify(r, null, 2));
  };

  const duplicateRecord = () => {
    if (!draft) return;
    const r = clone(draft);
    r.id = `enemy-${Date.now()}`;
    r.number = `${draft.number}-copy`;
    r.name = `${draft.name}*`;
    setRecords((prev) => [...prev, r]);
    setSelectedId(r.id);
    setDraft(clone(r));
    setJsonText(JSON.stringify(r, null, 2));
  };

  const deleteRecord = () => {
    const next = records.filter((r) => r.id !== selectedId);
    setRecords(next);
    const first = next[0];
    if (first) {
      setSelectedId(first.id);
      setDraft(clone(first));
      setJsonText(JSON.stringify(first, null, 2));
    }
  };

  const applyJson = () => {
    let raw: unknown;
    try {
      raw = JSON.parse(jsonText);
    } catch (e) {
      setMessage(`${t('msg.jsonError')}: ${(e as Error).message}`);
      return;
    }
    const result = validateEnemyRecord(raw);
    if (!result.ok) {
      setMessage(`${t('msg.schemaError')}: ${result.issues.map((i) => `${i.path} ${i.message}`).join('; ')}`);
      return;
    }
    setDraft(result.value);
    setJsonText(JSON.stringify(result.value, null, 2));
    setMessage(t('msg.jsonApplied'));
  };

  const exportPng = async (mode: 'cut' | 'bleed') => {
    const issues = buildEnemyViewModel(draft).vm.layoutIssues ?? [];
    if (issues.length > 0 && draft.layoutMode !== 'manual') {
      setMessage(
        `未标定布局：${issues.map((i) => i.reason).join('；')}。请在属性中勾选“允许手工布局”后再导出`,
      );
      return;
    }
    setBusy(true);
    try {
      const result = mode === 'bleed'
        ? renderBleedPage(draft, store)
        : renderPunch(draft, store, { mode: 'cut', dpi: DEFAULT_DPI });
      const size = exportCanvasSize(mode, DEFAULT_DPI);
      const backPath = enemyBackAsset(draft.color, !!draft.rewards?.spiderWebs);
      await store.load([backPath]);
      const back = store.get(backPath) as unknown as { width: number; height: number } | undefined;
      const backData = back
        ? backDataUrl(drawEnemyBackCanvas(domCanvasFactory, draft, mode, DEFAULT_DPI, back as never, size))
        : result.dataUrl;
      const zip = await buildFrontBackZip([
        {
          number: draft.number,
          title: draft.name,
          frontDataUrl: result.dataUrl,
          backDataUrl: backData,
          copies: draft.quantity ?? 1,
        },
      ]);
      downloadBlob(zip.data, `${draft.number}_${draft.name}_${mode}_jpg.zip`);
      setMessage(`${t('msg.exported')} (${mode}, ${size.width}×${size.height}px, 300 DPI JPG, ${zip.total} 组正反)`);
    } catch (e) {
      setMessage(`Export failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const exportBatch = async (mode: 'cut' | 'bleed') => {
    setBusy(true);
    setMessage(lang === 'en' ? 'Exporting…' : '批量导出中…');
    try {
      const result = await buildBatch(records, store, { mode, dpi: DEFAULT_DPI });
      const { width, height } = result.manifest.punch;
      downloadBlob(result.data, `odyssey-enemies_${mode}_${width}x${height}.zip`);
      setMessage(
        `${t('msg.exported')} ${result.items.length} (${mode}, ${width}×${height}px)`,
      );
    } catch (e) {
      setMessage(`Batch export failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const exportPsdBatch = async () => {
    setBusy(true);
    setMessage(lang === 'en' ? 'Exporting layered PSDs…' : '批量导出分层 PSD 中…');
    try {
      const needed: string[] = [];
      for (const record of records) {
        if (record.art?.assetId) needed.push(record.art.assetId);
        try {
          const { vm } = buildEnemyViewModel(record);
          for (const placement of vm.placements) {
            const baked = getBakedAsset(placement.iconId, placement.value);
            if (baked) needed.push(baked);
          }
        } catch {
          /* 记录异常时由单条 PSD 导出给出具体原因 */
        }
      }
      await store.load(needed);
      const agPsd = await import('ag-psd');
      const result = await buildPsdZip({
        kind: 'enemy',
        page: ENEMY_PSD_PAGE,
        records,
        describe: (record) => ({ number: record.number, title: record.name }),
        build: (record) => {
          const build = buildEnemyPsd(record, store, domCanvasFactory);
          return { fileName: enemyPsdFileName(record), bytes: writeEnemyPsd(build, agPsd) };
        },
        onProgress: (done, total, label) =>
          setMessage(lang === 'en' ? `Layered PSD ${done}/${total} (${label})` : `分层 PSD ${done}/${total}（${label}）`),
        yieldToUi: () => new Promise((resolve) => setTimeout(resolve, 0)),
      });
      downloadBlob(result.data, `odyssey-enemies_psd_${ENEMY_PSD_PAGE.width}x${ENEMY_PSD_PAGE.height}.zip`);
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

  const exportLayeredPsd = async () => {
    setBusy(true);
    try {
      const agPsd = await import('ag-psd');
      const build = buildEnemyPsd(draft, store, domCanvasFactory);
      const bytes = writeEnemyPsd(build, agPsd);
      downloadBlob(bytes, enemyPsdFileName(draft), PSD_MIME);
      setMessage(
        lang === 'en'
          ? `Exported layered PSD (${build.entries.length} layers, ${ENEMY_PSD_PAGE.width}×${ENEMY_PSD_PAGE.height}, 300 DPI)`
          : `已导出分层 PSD（${build.entries.length} 个图层，${ENEMY_PSD_PAGE.width}×${ENEMY_PSD_PAGE.height}，300 DPI）`,
      );
    } catch (e) {
      setMessage(`PSD export failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const saveProject = () => {
    downloadText(serializeProject(records), 'odyssey-enemies-project.json');
    setMessage(t('msg.exported'));
  };

  const onCsvSelected = async (file: File) => {
    try {
      const lower = file.name.toLowerCase();
      let result: ImportResult;
      if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const { importXlsx } = await import('./core/import/xlsx-import');
        result = importXlsx(await file.arrayBuffer());
      } else {
        result = importFactTable(await file.text());
      }
      setImportPreview(result);
      setMessage(
        `${t('import.ok')} ${result.records.length} / ${t('import.issues')} ${result.issues.length} / ${t('import.warnings')} ${result.warnings.length}`,
      );
    } catch (e) {
      setMessage(`Read failed: ${(e as Error).message}`);
    }
  };

  const applyImport = (mode: 'merge' | 'replace') => {
    if (!importPreview) return;
    const imported = importPreview.records;
    let next: EnemyRecord[];
    if (mode === 'replace') {
      next = imported;
    } else {
      const byId = new Map(records.map((r) => [r.id, r]));
      for (const r of imported) byId.set(r.id, r);
      next = [...byId.values()];
    }
    setRecords(next);
    const first = next.find((r) => r.id === imported[0]?.id) ?? next[0];
    if (first) {
      setSelectedId(first.id);
      setDraft(clone(first));
      setJsonText(JSON.stringify(first, null, 2));
    }
    setImportPreview(null);
    setMessage(`${t('msg.imported')} ${imported.length}`);
  };

  const loadProject = async (file: File) => {
    const text = await file.text();
    const parsed = parseProject(text);
    if (!parsed.ok) {
      setMessage(`${t('msg.invalidProject')}: ${parsed.error}`);
      return;
    }
    setRecords(parsed.project.records);
    const first = parsed.project.records[0];
    if (first) {
      setSelectedId(first.id);
      setDraft(clone(first));
      setJsonText(JSON.stringify(first, null, 2));
    }
    setMessage(`${t('msg.loaded')} ${parsed.project.records.length}`);
  };

  const resetSamples = () => {
    const samples = ENEMIES.map(clone);
    setRecords(samples);
    setSelectedId(samples[0].id);
    setDraft(clone(samples[0]));
    setJsonText(JSON.stringify(samples[0], null, 2));
  };

  const filtered = records.filter(
    (r) =>
      !search.trim() ||
      r.number.includes(search.trim()) ||
      r.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <h1>{t('app.title')}</h1>
          <span className="muted">{t('app.subtitle')}</span>
        </div>
        <nav className="tabs">
          <button className={tab === 'home' ? 'on' : ''} onClick={() => setTab('home')}>
            {t('tab.home')}
          </button>
          <button className={tab === 'enemy' ? 'on' : ''} onClick={() => setTab('enemy')}>
            {t('tab.enemy')}
          </button>
                    <div
            className="tab-dropdown"
            ref={cardsMenuRef}
            onMouseEnter={() => {
              clearCardsClose();
              setCardsOpen(true);
            }}
            onMouseLeave={scheduleCardsClose}
          >
            <button
              className={['action', 'spell', 'artifact'].includes(tab) ? 'on' : ''}
              aria-haspopup="menu"
              aria-expanded={cardsOpen || cardsPinned}
              onClick={() => {
                // 只负责固定 / 取消固定下拉，不切页签
                clearCardsClose();
                if (cardsPinned) {
                  setCardsPinned(false);
                  setCardsOpen(false);
                } else {
                  setCardsPinned(true);
                  setCardsOpen(true);
                }
              }}
            >
              {t('tab.cards')}
            </button>
            {(cardsOpen || cardsPinned) && (
              <div className="tab-menu" role="menu">
                <div className="tab-menu-hint">{t('tab.cardsHint')}</div>
                {([
                  ['action', 'tab.action'],
                  ['spell', 'tab.spell'],
                  ['artifact', 'tab.artifact'],
                ] as [Tab, string][]).map(([id, label]) => (
                  <button
                    key={id}
                    role="menuitem"
                    className={tab === id ? 'on' : ''}
                    onClick={() => {
                      clearCardsClose();
                      setTab(id);
                      setCardsOpen(false);
                      setCardsPinned(false);
                    }}
                  >
                    {t(label)}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button className={tab === 'unit' ? 'on' : ''} onClick={() => setTab('unit')}>
            {t('tab.unit')}
          </button>
          <button className={tab === 'summon' ? 'on' : ''} onClick={() => setTab('summon')}>
            {t('tab.summon')}
          </button>
          <button className={tab === 'settings' ? 'on' : ''} onClick={() => setTab('settings')}>
            {t('tab.settings')}
          </button>
        </nav>
        <div className="lang">
          <span className="muted">{t('lang.label')}</span>
          <button className={lang === 'zh' ? 'on' : ''} onClick={() => setLang('zh')}>
            中文
          </button>
          <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>
            EN
          </button>
        </div>
      </header>

      {tab === 'home' && <HomePage lang={lang} onStart={() => setTab('enemy')} />}

      {tab === 'enemy' && (
        <div className="workspace">
          <aside className="sidebar">
            <div className="sidebar-head">
              <h2>{t('list.title')}</h2>
              <div className="row">
                <button className="mini" onClick={createRecord}>+ {t('list.new')}</button>
                <button className="mini" onClick={duplicateRecord}>{t('list.duplicate')}</button>
                <button className="mini danger" onClick={deleteRecord} disabled={records.length <= 1}>
                  {t('list.delete')}
                </button>
              </div>
            </div>
            <input
              className="search"
              placeholder={t('list.search')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <ul className="record-list">
              {filtered.map((r) => (
                <li
                  key={r.id}
                  className={r.id === selectedId ? 'active' : ''}
                  onClick={() => select(r.id)}
                >
                  <span className="num">{r.number}</span>
                  <span className="name">{r.name || '—'}</span>
                  <span className={`dot ${r.color}`} title={COLOR_LABEL_I18N[r.color]?.[lang]} />
                </li>
              ))}
            </ul>
            <div className="toolbar">
              <button onClick={() => csvInputRef.current?.click()}>{t('toolbar.import')}</button>
              <button onClick={saveProject}>{t('toolbar.exportProject')}</button>
              <button onClick={() => fileInputRef.current?.click()}>{t('toolbar.loadProject')}</button>
              <button onClick={() => downloadText(buildTemplateCsv(), 'odyssey-enemies-template.csv', 'text/csv')}>
                {t('toolbar.templateCsv')}
              </button>
              <button
                onClick={() => {
                  void buildTemplateXlsx().then((data) =>
                    downloadBlob(
                      data,
                      'odyssey-enemies-template.xlsx',
                      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    ),
                  );
                }}
              >
                {t('toolbar.templateXlsx')}
              </button>
              <button onClick={resetSamples}>{t('toolbar.resetSamples')}</button>
            </div>
            <details className="dict">
              <summary>{t('settings.importTitle')}</summary>
              <p className="muted">{t('settings.importBody')}</p>
            </details>
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void onCsvSelected(file);
                e.target.value = '';
              }}
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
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
              <span className="muted">{PUNCH_SUMMARY}</span>
            </div>
            <div className="canvas-wrap">
              <canvas
                ref={previewRef}
                width={DESIGN_SIZE}
                height={DESIGN_SIZE}
                className={`preview ${draft.art ? 'art-drag' : ''}`}
                onPointerDown={onPreviewPointerDown}
                onPointerMove={onPreviewPointerMove}
                onPointerUp={onPreviewPointerUp}
                onPointerCancel={onPreviewPointerUp}
                onWheel={onPreviewWheel}
              />
            </div>
            <div className="stage-controls">
              <label className="check">
                <input type="checkbox" checked={showGuides} onChange={(e) => setShowGuides(e.target.checked)} />
                {t('preview.guides')}
              </label>
              <button className="mini" onClick={() => { renderNonce.current += 1; setDraft((d) => clone(d)); }}>
                {t('preview.generate')}
              </button>
              <span className="spacer" />
              <button disabled={busy || !ready} onClick={() => void exportPng('cut')}>
                {t('preview.exportPng')} ({t('preview.cut')})
              </button>
              <button disabled={busy || !ready} onClick={() => void exportPng('bleed')}>
                {t('preview.exportPng')} ({t('preview.bleed')})
              </button>
              <button disabled={busy || !ready} onClick={() => void exportBatch('cut')}>
                {t('preview.batch')} ({t('preview.cut')})
              </button>
              <button disabled={busy || !ready} onClick={() => void exportBatch('bleed')}>
                {t('preview.batch')} ({t('preview.bleed')})
              </button>
              <button disabled={busy || !ready} onClick={() => void exportLayeredPsd()}>
                {lang === 'en' ? 'Export layered PSD' : '导出分层 PSD'}
              </button>
              <button disabled={busy || !ready} onClick={() => void exportPsdBatch()}>
                {lang === 'en' ? 'Batch layered PSD' : '批量分层 PSD'}
              </button>
            </div>
            {message && <p className="message">{message}</p>}
            {importPreview && (
              <div className="import-panel">
                <h3>{t('import.title')}</h3>
                <p>
                  {t('import.ok')} <b>{importPreview.records.length}</b> · {t('import.issues')}{' '}
                  <b>{importPreview.issues.length}</b> · {t('import.warnings')}{' '}
                  {importPreview.warnings.length}
                </p>
                {importPreview.issues.length > 0 && (
                  <ul className="warnings scroll">
                    {importPreview.issues.slice(0, 30).map((i) => (
                      <li key={`${i.row}-${i.field}-${i.value}`}>
                        {i.row} {i.number}{i.name} [{i.field}] {i.value}: {i.message}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="row">
                  <button onClick={() => applyImport('merge')}>{t('import.merge')}</button>
                  <button onClick={() => applyImport('replace')}>{t('import.replace')}</button>
                  <button onClick={() => setImportPreview(null)}>{t('import.cancel')}</button>
                </div>
              </div>
            )}
            {missing.length > 0 && (
              <p className="error">
                {t('preview.missing')}: {missing.join(', ')}
              </p>
            )}
            {warnings.length > 0 && (
              <ul className="warnings">
                {warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}
          </main>

          <section className="panel">
            <div className="panel-head">
              <h2>{t('form.title')}</h2>
              <button onClick={saveDraft}>{t('form.save')}</button>
            </div>
            <EnemyForm record={draft} lang={lang} t={t} update={update} onArtFile={importArt} />
            <details className="advanced">
              <summary>{t('form.advanced')}</summary>
              <textarea value={jsonText} onChange={(e) => setJsonText(e.target.value)} rows={14} />
              <button onClick={applyJson}>{t('form.applyJson')}</button>
            </details>
          </section>
        </div>
      )}

      {tab === 'action' && <ActionWorkspace lang={lang} t={t} />}
      {tab === 'spell' && <CardWorkspace kind="spell" lang={lang} t={t} />}
      {tab === 'artifact' && <CardWorkspace kind="artifact" lang={lang} t={t} />}
      {tab === 'unit' && <CardWorkspace kind="unit" lang={lang} t={t} />}

      {tab === 'summon' && <SummonWorkspace lang={lang} t={t} />}

      {tab === 'settings' && (
        <div className="placeholder settings">
          <h2>{t('tab.settings')}</h2>
          <section>
            <h3>{t('settings.language')}</h3>
            <div className="row">
              <button className={lang === 'zh' ? 'on' : ''} onClick={() => setLang('zh')}>中文</button>
              <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>English</button>
            </div>
          </section>
          <section>
            <h3>{t('settings.importTitle')}</h3>
            <p className="muted">{t('settings.importBody')}</p>
            <details className="dict">
              <summary>{lang === 'en' ? 'Field dictionary' : '字段字典'}</summary>
              <ul>
                {FIELD_DICTIONARY.map((d) => (
                  <li key={d.field}>
                    <b>{d.field}</b>: {d.values}
                    {d.note ? ` (${d.note})` : ''}
                  </li>
                ))}
              </ul>
            </details>
          </section>
          <p className="muted">Project format v{PROJECT_VERSION}</p>
        </div>
      )}

      <footer className="statusbar">
        <span>{ready ? t('status.ready') : t('status.loading')}</span>
        <span className="spacer" />
        {warnings.length > 0 && <span className="warn">{warnings.length} {t('status.warnings')}</span>}
        <span className="muted">{records.length} {t('status.records')}</span>
      </footer>
    </div>
  );
}

const PUNCH_SUMMARY = '461 × 461 · Ø32mm / Ø38mm';



