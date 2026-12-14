import { useEffect, useMemo, useRef, useState } from 'react';
import { ImageAssetStore } from '../core/assets';
import { assetUrl } from '../core/assets';
import { getAllArt, putArt } from '../core/art-db';
import { PRIVATE_SEED_EVENT } from '../core/private-seed';
import { loadWebFonts, setFontLang, bodyFont } from '../core/fonts';
import { highlightRectsCentered, hitTestCentered } from '../core/cards/highlight';
import { ACTION_SAMPLES } from '../data/actions';
import { measureActionBodyText, renderActionCard, renderActionExport } from '../core/action/renderer';
import { buildActionBatch } from '../core/action/batch';
import { CARD_BACK_ASSET, backDataUrl, buildFrontBackZip, drawBackCanvas } from '../core/export-pair';
import {
  ACTION_ART_FADE,
  ACTION_ART_FADE_CENTER,
  ACTION_BADGE_ASSET,
  ACTION_BADGE_KIND_LABEL,
  ACTION_CHARACTERS,
  ACTION_CHARACTER_LABEL,
  ACTION_HEROES,
  ACTION_HERO_LABEL,
  ACTION_COLOR_LABEL,
  ACTION_FRAME_ASSET,
  ACTION_FRAME_BACK_ASSET,
  ACTION_FRAME_PANEL_ASSET,
  ADVANCED_ACTION_PANEL_ASSET,
  ACTION_ICON_ASSETS,
  ACTION_LEVELS,
  ACTION_LEVEL_LABEL,
  ACTION_SIZE,
  ACTION_TIER_LABEL,
  ACTION_TRIM,
  DEFAULT_ACTION_BADGE,
  actionBadgeAsset,
  actionBadgeLabel,
} from '../core/action/template';
import { buildActionPsd, CARD_PSD_PAGE, CARD_TEMPLATE_PAGE_ASSET, cardPsdFileName, writeCardPsd } from '../core/cards/export-psd';
import { PSD_MIME } from '../core/psd/layers';
import { buildPsdZip } from '../core/psd/batch';
import { TIMING_ASSET, TIMING_LIMIT } from '../core/cards/template';
import { INLINE_ICONS } from '../core/cards/inline-icons';
import type { ActionBadge, ActionColorSet, ActionRecord } from '../core/action/types';
import { downloadBlob, downloadText } from '../core/download';
import { applyCardTable, exportCardTableCsv, parseCardTableText, parseCardTableXlsx } from '../core/import/card-table';
import TimingPicker from './TimingPicker';
import type { Lang } from './i18n';

const STORAGE_KEY = 'mk-odyssey-card-generator/actions-v1';
const ART_PREFIX = 'action-art:';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function loadRecords(): ActionRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ActionRecord[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed.map(normalizeActionRecord);
    }
  } catch {
    /* ignore */
  }
  return ACTION_SAMPLES.map(clone);
}

/** 兼容上一版独立的 hero 大类：迁移为 character。 */
function normalizeActionRecord(record: ActionRecord): ActionRecord {
  const legacy = record.badge as { kind?: string; hero?: string } | undefined;
  if (legacy?.kind === 'hero' && legacy.hero) {
    record.badge = { kind: 'character', character: legacy.hero as never };
  }
  return record;
}

/** 支持 ?record=A02 深链，便于验收截图；缺省选第一条。 */
function preferredRecord(records: ActionRecord[]): ActionRecord {
  if (typeof window !== 'undefined') {
    const wanted = new URLSearchParams(window.location.search).get('record');
    const found = wanted ? records.find((record) => record.number === wanted) : undefined;
    if (found) return found;
  }
  return records[0];
}

/** 验收深链：?badge=none / hero-arythea / level-3 / AAA；只影响初始草稿。 */
function badgeFromQuery(): ActionRecord['badge'] | undefined {
  if (typeof window === 'undefined') return undefined;
  const raw = new URLSearchParams(window.location.search).get('badge');
  if (!raw) return undefined;
  if (raw === 'none') return { kind: 'none' };
  if (raw.startsWith('hero-')) {
    const hero = raw.slice('hero-'.length);
    if ((ACTION_HEROES as readonly string[]).includes(hero)) {
      return { kind: 'character', character: hero as (typeof ACTION_HEROES)[number] };
    }
  }
  if (raw === 'AAA' || raw === 'BBB' || raw === 'CCC' || raw === 'DDD') {
    return { kind: 'character', character: raw };
  }
  if (/^level-[2-5]$/.test(raw)) {
    return { kind: 'level', level: Number(raw.slice('level-'.length)) as 2 | 3 | 4 | 5 };
  }
  return undefined;
}

function initialDraft(records: ActionRecord[]): ActionRecord {
  const draft = clone(preferredRecord(records));
  const badge = badgeFromQuery();
  if (badge) draft.badge = badge;
  return draft;
}

interface Props {
  lang: Lang;
  t: (key: string) => string;
}

export default function ActionWorkspace({ lang, t }: Props) {
  const [records, setRecords] = useState<ActionRecord[]>(loadRecords);
  const [selectedId, setSelectedId] = useState(() => preferredRecord(records).id);
  const [draft, setDraft] = useState<ActionRecord>(() => initialDraft(records));
  const [ready, setReady] = useState(false);
  const [assetNonce, setAssetNonce] = useState(0);
  const [showGuides, setShowGuides] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const store = useMemo(() => new ImageAssetStore(), []);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const tableRef = useRef<HTMLInputElement>(null);
  const artRef = useRef<HTMLInputElement>(null);

  /**
   * 只加载当前卡片用得到的素材：当前颜色套的底色+文本框、当前角标、时机图标、小图标。
   * 以前是 8 套牌框（含合并牌框）一次全拉 ~33MB，慢网络下预览要等几十秒。
   */
  const badgeAssetKey = actionBadgeAsset(draft.badge ?? DEFAULT_ACTION_BADGE) ?? '';
  useEffect(() => {
    let alive = true;
    const need = [
      ACTION_FRAME_BACK_ASSET[draft.colorSet],
      (draft.tier ?? 'basic') === 'advanced'
        ? ADVANCED_ACTION_PANEL_ASSET[draft.colorSet]
        : ACTION_FRAME_PANEL_ASSET[draft.colorSet],
      ...Object.values(TIMING_ASSET),
      ...ACTION_ICON_ASSETS,
      CARD_TEMPLATE_PAGE_ASSET,
    ];
    if (badgeAssetKey) need.push(badgeAssetKey);
    need.push(CARD_BACK_ASSET);
    Promise.all([store.load(need), loadWebFonts()]).then(() => {
      if (!alive) return;
      setReady(true);
      setAssetNonce((n) => n + 1);
    });
    return () => {
      alive = false;
    };
  }, [store, draft.colorSet, draft.tier, badgeAssetKey]);

  // 卡面字体跟编辑器语言走
  useEffect(() => {
    setFontLang(lang);
  }, [lang]);

  // 上传过 / 导入过 / 本机个人数据自动装载的行动卡插画；载入完成后触发一次重绘
  useEffect(() => {
    let alive = true;
    const loadArt = () => {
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

  useEffect(() => {
    if (!ready || !previewRef.current) return;
    const canvas = previewRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { canvas: design } = renderActionCard(draft, store, (w, h) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    });
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(design, 0, 0);
    // 2026-12-13 卡面拖选时的临时选区（松开后写成瘴气符文框）
    if (dragSel) {
      const info = measureActionBodyText(
        dragSel.field,
        (dragSel.field === 'basicText' ? draft.basicText : draft.powerText) ?? '',
        ctx as unknown as CanvasRenderingContext2D,
      );
      if (info) {
        (ctx as unknown as CanvasRenderingContext2D).font = `${info.size}px ${bodyFont()}`;
        const rects = highlightRectsCentered(info.lines, dragSel.start, dragSel.end, {
          centerX: info.cx,
          blockTop: info.blockTop,
          lineHeight: info.lineHeight,
          fontSize: info.size,
          measure: (value) => ctx.measureText(value).width,
        });
        ctx.save();
        ctx.fillStyle = 'rgba(72, 128, 216, 0.30)';
        for (const rect of rects) ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
        ctx.restore();
      }
    }
    if (showGuides) {
      ctx.save();
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 6]);
      // 成品裁切线
      ctx.strokeStyle = 'rgba(255, 0, 0, 0.9)';
      ctx.strokeRect(ACTION_TRIM.x, ACTION_TRIM.y, ACTION_TRIM.width, ACTION_TRIM.height);
      // 出血外边界
      ctx.strokeStyle = 'rgba(255, 0, 200, 0.8)';
      ctx.strokeRect(1, 1, ACTION_SIZE.width - 2, ACTION_SIZE.height - 2);
      // 大图渐隐带：中线=标题牌中心，两侧为渐隐起止
      ctx.setLineDash([2, 8]);
      ctx.strokeStyle = 'rgba(255, 214, 64, 0.55)';
      for (const y of [ACTION_ART_FADE.start, ACTION_ART_FADE.end]) {
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(ACTION_SIZE.width, y + 0.5);
        ctx.stroke();
      }
      ctx.setLineDash([4, 8]);
      ctx.strokeStyle = 'rgba(255, 214, 64, 0.95)';
      ctx.beginPath();
      ctx.moveTo(0, ACTION_ART_FADE_CENTER + 0.5);
      ctx.lineTo(ACTION_SIZE.width, ACTION_ART_FADE_CENTER + 0.5);
      ctx.stroke();
      ctx.restore();
    }
  }, [draft, ready, showGuides, store, assetNonce, lang]);

  const update = (mutate: (r: ActionRecord) => void) => {
    setDraft((prev) => {
      const next = clone(prev);
      mutate(next);
      return next;
    });
  };

  // 2026-12-13 卡面拖选生成瘴气框（行动卡）：与渲染器共用 measureActionBodyText 的断行
  const [dragSel, setDragSel] = useState<{ field: 'basicText' | 'powerText'; start: number; end: number } | null>(null);
  const actionDragRef = useRef<{ field: 'basicText' | 'powerText'; anchor: number; focus: number } | null>(null);
  const actionHitTest = (x: number, y: number) => {
    const ctx = previewRef.current?.getContext('2d');
    if (!ctx) return null;
    for (const field of ['basicText', 'powerText'] as const) {
      const text = (field === 'basicText' ? draft.basicText : draft.powerText) ?? '';
      const info = measureActionBodyText(field, text, ctx as unknown as CanvasRenderingContext2D);
      if (!info) continue;
      (ctx as unknown as CanvasRenderingContext2D).font = `${info.size}px ${bodyFont()}`;
      const index = hitTestCentered(info.lines, x, y, {
        centerX: info.cx,
        blockTop: info.blockTop,
        lineHeight: info.lineHeight,
        measure: (value) => ctx.measureText(value).width,
      });
      if (index !== null) return { field, index };
    }
    return null;
  };
  const actionPoint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };
  const onActionPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return;
    const { x, y } = actionPoint(event);
    const hit = actionHitTest(x, y);
    if (!hit) return;
    actionDragRef.current = { field: hit.field, anchor: hit.index, focus: hit.index };
    setDragSel(null);
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };
  const onActionPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = actionDragRef.current;
    if (!drag) return;
    const { x, y } = actionPoint(event);
    const hit = actionHitTest(x, y);
    if (!hit || hit.field !== drag.field) return;
    drag.focus = hit.index;
    setDragSel({ field: drag.field, start: Math.min(drag.anchor, hit.index), end: Math.max(drag.anchor, hit.index) });
  };
  const onActionPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = actionDragRef.current;
    actionDragRef.current = null;
    if (!drag) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const start = Math.min(drag.anchor, drag.focus);
    const end = Math.max(drag.anchor, drag.focus);
    setDragSel(null);
    if (end > start) {
      update((r) => {
        r.highlights = [...(r.highlights ?? []), { field: drag.field, paragraph: 0, start, end }];
      });
    }
  };

  // 2026-12-13 行内图标 / 瘴气符文（与法术/神器同一套能力）
  const actionTextRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const [activeText, setActiveText] = useState<'basicText' | 'powerText'>('basicText');
  const insertIconIntoActionText = (id: string) => {
    const token = `{${id}}`;
    const textarea = actionTextRefs.current[activeText] ?? null;
    const current = (activeText === 'basicText' ? draft.basicText : draft.powerText) ?? '';
    const start = textarea?.selectionStart ?? current.length;
    const end = textarea?.selectionEnd ?? start;
    update((r) => {
      (r as unknown as Record<string, string>)[activeText] = current.slice(0, start) + token + current.slice(end);
    });
    requestAnimationFrame(() => {
      if (!textarea) return;
      textarea.focus();
      const position = start + token.length;
      textarea.setSelectionRange(position, position);
    });
  };
  const addHighlightFromSelection = () => {
    const textarea = actionTextRefs.current[activeText] ?? null;
    const start = textarea?.selectionStart ?? 0;
    const end = textarea?.selectionEnd ?? 0;
    if (end <= start) {
      setMessage(lang === 'en' ? 'Select text in the effect box first' : '先在效果框里选中要加框的文字');
      return;
    }
    update((r) => {
      r.highlights = [...(r.highlights ?? []), { field: activeText, paragraph: 0, start, end }];
    });
    setMessage(lang === 'en' ? 'Miasma rune added' : '已加瘴气符文框');
  };
  const removeHighlight = (index: number) => {
    update((r) => {
      const list = [...(r.highlights ?? [])];
      list.splice(index, 1);
      if (list.length) r.highlights = list;
      else delete r.highlights;
    });
  };

  const select = (id: string) => {
    const found = records.find((r) => r.id === id);
    if (!found) return;
    setSelectedId(id);
    setDraft(clone(found));
    setMessage('');
  };

  const save = () => {
    setRecords((prev) => prev.map((r) => (r.id === draft.id ? clone(draft) : r)));
    setMessage(lang === 'en' ? 'Saved' : '已保存到列表');
  };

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
    setDraft(clone(r));
  };

  const toDesign = (clientX: number, clientY: number) => {
    const canvas = previewRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * ACTION_SIZE.width,
      y: ((clientY - rect.top) / rect.height) * ACTION_SIZE.height,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draft.art) return;
    const p = toDesign(e.clientX, e.clientY);
    dragRef.current = { sx: p.x, sy: p.y, ox: draft.art.offsetX ?? 0, oy: draft.art.offsetY ?? 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const p = toDesign(e.clientX, e.clientY);
    update((r) => {
      if (!r.art) return;
      r.art.offsetX = Math.round(d.ox + p.x - d.sx);
      r.art.offsetY = Math.round(d.oy + p.y - d.sy);
    });
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const onWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (!draft.art) return;
    const factor = e.deltaY > 0 ? 0.94 : 1.06;
    update((r) => {
      if (!r.art) return;
      r.art.scale = Math.min(4, Math.max(0.2, Math.round((r.art.scale ?? 1) * factor * 100) / 100));
    });
  };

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
        const key = `${ART_PREFIX}${draft.id}:${Date.now()}`;
        store.put(key, img);
        void putArt(key, dataUrl);
        update((r) => {
          r.art = { assetId: key, offsetX: 0, offsetY: 0, scale: 1 };
        });
        setMessage(
          lang === 'en'
            ? 'Art imported — drag in the preview to position'
            : '插画已导入，可在预览里拖动定位',
        );
      };
      img.onerror = () => setMessage(lang === 'en' ? 'Image decode failed' : '图片解码失败');
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const exportCard = async (mode: 'trim' | 'bleed') => {
    const createCanvas = (w: number, h: number) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    };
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
      const result = await buildActionBatch(records, store, mode, (w, h) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
      });
      downloadBlob(result.data, `odyssey-actions_${mode}_${result.manifest.size}px.zip`);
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
      await store.load([
        ...Object.values(ACTION_FRAME_ASSET),
        ...Object.values(ACTION_FRAME_BACK_ASSET),
        ...Object.values(ACTION_FRAME_PANEL_ASSET),
        ...Object.values(ADVANCED_ACTION_PANEL_ASSET),
        ...Object.values(TIMING_ASSET),
        ...Object.values(ACTION_BADGE_ASSET).flatMap((group) => Object.values(group)),
        CARD_TEMPLATE_PAGE_ASSET,
      ]);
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
    downloadText(JSON.stringify(records, null, 2), 'odyssey-actions-project.json', 'application/json');
  };

  const loadProject = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as ActionRecord[];
      if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('empty');
      const normalized = parsed.map(normalizeActionRecord);
      setRecords(normalized);
      setSelectedId(normalized[0].id);
      setDraft(clone(normalized[0]));
      setMessage(lang === 'en' ? 'Project loaded' : '项目已载入');
    } catch (e) {
      setMessage(`${lang === 'en' ? 'Invalid project: ' : '项目文件无效：'}${(e as Error).message}`);
    }
  };

  const exportTable = () => {
    const csv = exportCardTableCsv('action', records, lang);
    downloadText(csv, `odyssey-action-table-${lang}.csv`, 'text/csv');
  };
  const importTable = async (file: File) => {
    try {
      const parsed = /\.(xlsx|xls)$/i.test(file.name)
        ? await parseCardTableXlsx('action', await file.arrayBuffer())
        : parseCardTableText('action', await file.text());
      const applied = applyCardTable('action', parsed.rows, records);
      setRecords(applied.records as ActionRecord[]);
      const firstTouched = applied.records.find((record) =>
        parsed.rows.some((row) => row.number === String((record as { number: string }).number)),
      );
      if (firstTouched) {
        setSelectedId(firstTouched.id);
        setDraft(clone(firstTouched));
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

  const badge = draft.badge ?? DEFAULT_ACTION_BADGE;

  return (
    <div className="workspace">
      <aside className="sidebar">
        <div className="sidebar-head">
          <h2>{lang === 'en' ? 'Action cards' : '行动卡'}</h2>
          <div className="row">
            <button className="mini" onClick={create}>
              + {t('list.new')}
            </button>
          </div>
        </div>
        <ul className="record-list">
          {records.map((r) => (
            <li key={r.id} className={r.id === selectedId ? 'active' : ''} onClick={() => select(r.id)}>
              <span className="num">{r.number}</span>
              <span className="name">{r.title}</span>
              <span className="muted">
                {(r.tier ?? 'basic') === 'advanced'
                  ? (lang === 'en' ? `Advanced · ${r.rank}` : `高级 · ${r.rank}`)
                  : actionBadgeLabel(r.badge ?? DEFAULT_ACTION_BADGE, lang)}
              </span>
            </li>
          ))}
        </ul>
        <div className="toolbar">
          <button onClick={exportProject}>{lang === 'en' ? 'Export project' : '导出项目'}</button>
          <button onClick={() => fileRef.current?.click()}>{lang === 'en' ? 'Load project' : '载入项目'}</button>
          <button onClick={exportTable} title={lang === 'en' ? 'Export CSV (current language)' : '导出 CSV（按当前语言）'}>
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
              if (file) void importTable(file);
              e.target.value = '';
            }}
          />
          <button disabled={busy} onClick={() => void exportBatch('trim')}>
            {lang === 'en' ? 'Batch trim ZIP' : '批量成品 ZIP'}
          </button>
          <button disabled={busy} onClick={() => void exportBatch('bleed')}>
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
            if (f) void loadProject(f);
            e.target.value = '';
          }}
        />
      </aside>

      <main className="stage">
        <div className="stage-head">
          <h2>{t('preview.title')}</h2>
          <span className="muted">
            {lang === 'en' ? '822 × 1122 · trim 750 × 1050 · 300 DPI' : '822 × 1122 · 成品 750 × 1050 · 300 DPI'}
          </span>
        </div>
        <div className="canvas-wrap">
          <canvas
            ref={previewRef}
            width={ACTION_SIZE.width}
            height={ACTION_SIZE.height}
            className={`preview action-preview ${draft.art ? 'art-drag' : ''}`}
            onPointerDown={(event) => {
              onActionPointerDown(event);
              if (actionDragRef.current) return;
              onPointerDown(event);
            }}
            onPointerMove={(event) => {
              if (actionDragRef.current) {
                onActionPointerMove(event);
                return;
              }
              onPointerMove(event);
            }}
            onPointerUp={(event) => {
              if (actionDragRef.current) {
                onActionPointerUp(event);
                return;
              }
              onPointerUp(event);
            }}
            onPointerCancel={(event) => {
              if (actionDragRef.current) {
                onActionPointerUp(event);
                return;
              }
              onPointerUp(event);
            }}
            onWheel={onWheel}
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

      <section className="panel">
        <div className="panel-head">
          <h2>{lang === 'en' ? 'Properties' : '属性'}</h2>
          <button onClick={save}>{lang === 'en' ? 'Save' : '保存到列表'}</button>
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
                  value={draft.quantity ?? 1}
                  onChange={(e) => update((r) => (r.quantity = Math.max(1, Math.min(99, Number(e.target.value) || 1))))}
                />
              </label>
            </div>
            <div className="row">
              <label className="field">
                <span>{lang === 'en' ? 'Kind' : '行动类型'}</span>
                <select
                  value={draft.tier ?? 'basic'}
                  onChange={(e) => update((r) => (r.tier = e.target.value as 'basic' | 'advanced'))}
                >
                  <option value="basic">{ACTION_TIER_LABEL.basic[lang]}</option>
                  <option value="advanced">{ACTION_TIER_LABEL.advanced[lang]}</option>
                </select>
              </label>
              <label className="field">
                <span>{lang === 'en' ? 'Color set' : '颜色套'}</span>
                <select
                  value={draft.colorSet}
                  onChange={(e) => update((r) => (r.colorSet = e.target.value as ActionColorSet))}
                >
                  {(Object.keys(ACTION_COLOR_LABEL) as ActionColorSet[]).map((c) => (
                    <option key={c} value={c}>
                      {ACTION_COLOR_LABEL[c][lang]}
                    </option>
                  ))}
                </select>
              </label>
              {(draft.tier ?? 'basic') === 'advanced' && (
                <label className="field">
                  <span>{lang === 'en' ? 'Rank' : '等级'}</span>
                  <select value={draft.rank} onChange={(e) => update((r) => (r.rank = e.target.value as 'I' | 'II'))}>
                    <option value="I">I</option>
                    <option value="II">II</option>
                  </select>
                </label>
              )}
            </div>
            {(draft.tier ?? 'basic') === 'advanced' && (
              <p className="hint">
                {lang === 'en'
                  ? 'Advanced actions use the author’s own “Advanced Action” panel (carved frame + title plate + mana medallion, baked in). The background is shared with the basic action of the same colour.'
                  : '高级行动使用作者「高级行动」组导出的面板（雕花边框 + 标题牌 + 魔力徽章已烘焙进去）；底色与同色基础行动共用。'}
              </p>
            )}
          </fieldset>

          <fieldset>
            <legend>{lang === 'en' ? 'Timing (max 5)' : '时机（最多 5 个）'}</legend>
            <TimingPicker
              lang={lang}
              value={draft.timings ?? []}
              max={TIMING_LIMIT.action}
              onChange={(timings) => update((r) => (r.timings = timings))}
            />
            <p className="hint">
              {lang === 'en'
                ? 'Check up to 5 different timings; the left-top stack follows check order.'
                : '勾选最多 5 个不同时机；左上角按勾选顺序从上到下排列。'}
            </p>
          </fieldset>

          {(draft.tier ?? 'basic') === 'basic' && (
            <fieldset>
              <legend>{lang === 'en' ? 'Top-right badge' : '右上角标'}</legend>
              <div className="row">
                <label className="field">
                  <span>{lang === 'en' ? 'Badge type' : '大类'}</span>
                  <select
                    value={badge.kind}
                    onChange={(e) => {
                      const kind = e.target.value as ActionBadge['kind'];
                      update((r) => {
                        r.badge = kind === 'none'
                          ? { kind: 'none' }
                          : kind === 'character'
                            ? { kind: 'character', character: 'arythea' }
                            : { kind: 'level', level: 2 };
                      });
                    }}
                  >
                    <option value="none">{ACTION_BADGE_KIND_LABEL.none[lang]}</option>
                    <option value="character">{ACTION_BADGE_KIND_LABEL.character[lang]}</option>
                    <option value="level">{ACTION_BADGE_KIND_LABEL.level[lang]}</option>
                  </select>
                </label>
                <span className="hint" style={{ alignSelf: 'center' }}>
                  {lang === 'en'
                    ? 'None = no badge; Character = hero shield or your own AAA–DDD shield; Level = shared 2–5.'
                    : '无＝不显示角标；角色＝英雄盾徽或自定角色 AAA–DDD；等级＝2–5级共用卡。'}
                </span>
              </div>
              {badge.kind === 'none' && (
                <p className="hint">
                  {lang === 'en'
                    ? 'No badge will be drawn in the top-right corner.'
                    : '右上角不绘制任何角标。'}
                </p>
              )}
              {badge.kind === 'character' && (
                <>
                  <div className="badge-choices hero-badge-choices">
                    {ACTION_HEROES.map((hero) => (
                      <button
                        type="button"
                        key={hero}
                        className={`badge-choice ${badge.character === hero ? 'on' : ''}`}
                        onClick={() => update((r) => { r.badge = { kind: 'character', character: hero }; })}
                      >
                        <img src={assetUrl(ACTION_BADGE_ASSET.character[hero])} alt={ACTION_HERO_LABEL[hero][lang]} />
                        <span>{ACTION_HERO_LABEL[hero][lang]}</span>
                      </button>
                    ))}
                  </div>
                  <div className="field" style={{ marginTop: 10 }}>
                    <span>{lang === 'en' ? 'Custom characters' : '自定角色'}</span>
                  </div>
                  <div className="badge-choices">
                    {ACTION_CHARACTERS.map((character) => (
                      <button
                        type="button"
                        key={character}
                        className={`badge-choice ${badge.character === character ? 'on' : ''}`}
                        title={lang === 'en' ? ACTION_CHARACTER_LABEL[character].hintEn : ACTION_CHARACTER_LABEL[character].hint}
                        onClick={() => update((r) => { r.badge = { kind: 'character', character }; })}
                      >
                        <img
                          src={assetUrl(ACTION_BADGE_ASSET.character[character])}
                          alt={ACTION_CHARACTER_LABEL[character][lang]}
                        />
                        <span>{ACTION_CHARACTER_LABEL[character][lang]}</span>
                      </button>
                    ))}
                  </div>
                  <p className="hint">
                    {lang === 'en'
                      ? 'Custom characters AAA–DDD are your own placeholder shields (AAA red/axe, BBB white/eagle, CCC blue/snake, DDD green/tree).'
                      : '自定角色 AAA–DDD 是作者自用的占位盾徽（AAA 红／巨斧、BBB 白鹰／弓箭、CCC 蓝蛇／水波、DDD 绿树）。'}
                  </p>
                </>
              )}
              {badge.kind === 'level' && (
                <div className="badge-choices">
                  {ACTION_LEVELS.map((level) => (
                    <button
                      type="button"
                      key={level}
                      className={`badge-choice ${badge.level === level ? 'on' : ''}`}
                      onClick={() => update((r) => { r.badge = { kind: 'level', level }; })}
                    >
                      <img src={assetUrl(ACTION_BADGE_ASSET.level[level])} alt={`Lv.${level}`} />
                      <span>{ACTION_LEVEL_LABEL[level][lang]}</span>
                    </button>
                  ))}
                </div>
              )}
              <p className="hint">
                {lang === 'en'
                  ? 'None, character and level are mutually exclusive; character = the eight official hero shields plus your own AAA–DDD.'
                  : '无、角色、等级三者互斥；角色＝官方 8 位英雄盾徽 + 自定角色 AAA–DDD。'}
              </p>
            </fieldset>
          )}

          <fieldset>
            <legend>{lang === 'en' ? 'Effects' : '效果'}</legend>
            <label className="field">
              <span>{lang === 'en' ? 'Basic effect' : '基础效果'}</span>
              <textarea
                rows={3}
                value={draft.basicText}
                ref={(el) => {
                  actionTextRefs.current.basicText = el;
                }}
                onFocus={() => setActiveText('basicText')}
                onChange={(e) => update((r) => (r.basicText = e.target.value))}
              />
            </label>
            <label className="field">
              <span>{lang === 'en' ? 'Strong effect' : '强力效果'}</span>
              <textarea
                rows={3}
                value={draft.powerText}
                ref={(el) => {
                  actionTextRefs.current.powerText = el;
                }}
                onFocus={() => setActiveText('powerText')}
                onChange={(e) => update((r) => (r.powerText = e.target.value))}
              />
            </label>
            <div className="field">
              <span>{lang === 'en' ? 'Inline icons / miasma rune' : '行内图标 / 瘴气符文'}</span>
              <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>
                {INLINE_ICONS.map((icon) => (
                  <button
                    key={icon.id}
                    type="button"
                    className="mini"
                    title={`${lang === 'en' ? icon.en : icon.zh} {${icon.id}}`}
                    onClick={() => insertIconIntoActionText(icon.id)}
                    style={{ padding: '2px 6px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    <img
                      src={assetUrl(icon.asset)}
                      alt={lang === 'en' ? icon.en : icon.zh}
                      style={{ height: 16 }}
                    />
                    {lang === 'en' ? icon.en : icon.zh}
                  </button>
                ))}
              </div>
              <span className="hint" style={{ flexBasis: '100%' }}>
                {lang === 'en'
                  ? 'Drag across the text in the preview to add a miasma-rune box; or select text in the box below and click the button.'
                  : '在预览图上拖选文字即可加「瘴气符文」框；也可以在下面文本框里选中文字后点按钮。'}
              </span>
              <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                <button type="button" className="mini" onClick={addHighlightFromSelection}>
                  {lang === 'en' ? 'Highlight selection' : '给选中文字加框'}
                </button>
                <span className="hint">
                  {lang === 'en' ? 'Text field: ' : '作用于：'}
                  {activeText === 'basicText'
                    ? lang === 'en'
                      ? 'basic'
                      : '基础效果'
                    : lang === 'en'
                      ? 'power'
                      : '强力效果'}
                </span>
              </div>
              {(draft.highlights ?? []).map((highlight, index) => {
                const source = (highlight.field === 'basicText' ? draft.basicText : draft.powerText) ?? '';
                const excerpt = source.slice(highlight.start, highlight.end);
                return (
                  <span key={`${highlight.field}-${highlight.start}-${highlight.end}-${index}`} className="chip">
                    {excerpt || `#${index + 1}`}
                    <button className="mini" type="button" style={{ marginLeft: 6 }} onClick={() => removeHighlight(index)}>
                      ×
                    </button>
                  </span>
                );
              })}
            </div>
            <div className="row">
              <label className="field grow">
                <span>{lang === 'en' ? 'Art asset' : '插画资产'}</span>
                <input
                  value={draft.art?.assetId ?? ''}
                  placeholder="action/art/xx.png"
                  onChange={(e) =>
                    update((r) => {
                      const v = e.target.value.trim();
                      if (v) r.art = { ...(r.art ?? {}), assetId: v };
                      else delete r.art;
                    })
                  }
                />
              </label>
              <label className="file-btn">
                {lang === 'en' ? 'Import image' : '导入图片'}
                <input
                  ref={artRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) importArt(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            <p className="hint">
              {lang === 'en'
                ? 'Drag to move; scroll to zoom. The image covers the whole card and sits under the lower UI panel, so it never covers the text boxes. It stays fully opaque down to the title-bar edge and only fades 578->630 around the title-bar centre (y=604, the yellow guide). Guides are preview-only.'
                : '拖动移动、滚轮缩放；大图铺满整卡、放在下半部 UI 面板下层，不会盖住标题牌和正文。主图一直接到标题牌上沿（578）都是 100% 不透明，只在 578→630 之间、以标题牌中线 y=604（黄线）为基准对称淡出。参考线仅预览显示，不会导出。'}
            </p>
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
