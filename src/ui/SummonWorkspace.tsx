/** 召唤板块工作台：列表 + 预览（尖顶正向）+ 导出（平顶匹配模板）。 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { ImageAssetStore } from '../core/assets';
import { loadWebFonts, setFontLang } from '../core/fonts';
import { SUMMON_TILE_SAMPLES } from '../data/summon-tiles';
import { renderSummonCut, renderSummonExport, renderSummonPreview } from '../core/summon/renderer';
import type { SummonTileColor, SummonTileRecord } from '../core/summon/types';
import {
  SUMMON_EXPORT,
  SUMMON_MM,
  SUMMON_PREVIEW,
  SUMMON_ROTATION_DEG,
} from '../core/summon/template';
import { canvasToJpegDataUrl } from '../core/export-jpeg';
import JSZip from 'jszip';
import { downloadBlob, downloadText } from '../core/batch';
import type { Lang } from './i18n';

const STORAGE_KEY = 'mk-odyssey-card-generator/summon-tiles-v1';

const COLORS: SummonTileColor[] = ['blue', 'green', 'brown', 'purple', 'gray', 'red', 'white'];
const COLOR_LABEL: Record<SummonTileColor, { zh: string; en: string }> = {
  blue: { zh: '蓝', en: 'Blue' },
  green: { zh: '绿', en: 'Green' },
  brown: { zh: '棕', en: 'Brown' },
  purple: { zh: '紫', en: 'Purple' },
  gray: { zh: '灰', en: 'Gray' },
  red: { zh: '红', en: 'Red' },
  white: { zh: '白', en: 'White' },
};

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function loadRecords(): SummonTileRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SummonTileRecord[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    /* ignore */
  }
  return SUMMON_TILE_SAMPLES.map(clone);
}

function newRecord(index: number): SummonTileRecord {
  return {
    schemaVersion: 1,
    id: `summon-${Date.now()}-${index}`,
    number: String(index),
    title: '',
    color: 'blue',
  };
}

interface Props {
  lang: Lang;
  t: (key: string) => string;
}

export default function SummonWorkspace({ lang }: Props) {
  const [records, setRecords] = useState<SummonTileRecord[]>(loadRecords);
  const [, setSelectedId] = useState(() => loadRecords()[0].id);
  const [draft, setDraft] = useState<SummonTileRecord>(() => clone(loadRecords()[0]));
  const [ready, setReady] = useState(false);
  const [assetNonce, setAssetNonce] = useState(0);
  const [showGuides, setShowGuides] = useState(true);
  const [showTemplate, setShowTemplate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const store = useMemo(() => new ImageAssetStore(), []);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const createCanvas = (w: number, h: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  };

  // 载入素材与字体
  useEffect(() => {
    let alive = true;
    const assets = records
      .map((record) => record.art?.assetId)
      .filter((id): id is string => !!id && !id.startsWith('summon-art:'));
    void Promise.all([store.load(assets), loadWebFonts()]).then(() => {
      if (alive) {
        setReady(true);
        setAssetNonce((n) => n + 1);
      }
    });
    return () => {
      alive = false;
    };
  }, [store, records]);

  useEffect(() => {
    setFontLang(lang);
  }, [lang]);

  // 本地存储
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch {
      /* ignore */
    }
  }, [records]);

  // 预览
  useEffect(() => {
    if (!ready || !previewRef.current) return;
    const result = renderSummonPreview(draft, store, createCanvas, { drawGuides: showGuides, showTemplate });
    const canvas = previewRef.current;
    canvas.width = SUMMON_PREVIEW.width;
    canvas.height = SUMMON_PREVIEW.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(result.canvas, 0, 0);
    if (result.warnings.length) setMessage(result.warnings.join('；'));
    void assetNonce;
  }, [draft, ready, showGuides, showTemplate, store, assetNonce]);

  const update = (fn: (record: SummonTileRecord) => void) => {
    setDraft((current) => {
      const next = clone(current);
      fn(next);
      return next;
    });
  };

  const save = () => {
    setRecords((previous) => previous.map((record) => (record.id === draft.id ? clone(draft) : record)));
    setMessage(lang === 'en' ? 'Saved' : '已保存到列表');
  };

  const create = () => {
    const next = newRecord(records.length + 1);
    setRecords((previous) => [...previous, next]);
    setSelectedId(next.id);
    setDraft(clone(next));
    setMessage('');
  };

  const remove = () => {
    const rest = records.filter((record) => record.id !== draft.id);
    setRecords(rest);
    if (rest[0]) {
      setSelectedId(rest[0].id);
      setDraft(clone(rest[0]));
    }
  };

  const onImageSelected = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setMessage(lang === 'en' ? 'Not an image file' : '不是图片文件');
      return;
    }
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.readAsDataURL(file);
    });
    const key = `summon-art:${draft.id}:${Date.now()}`;
    await store.loadDataUrl(key, dataUrl);
    update((record) => {
      record.art = { assetId: key, scale: 1, offsetX: 0, offsetY: 0 };
    });
    setAssetNonce((n) => n + 1);
    setMessage(lang === 'en' ? 'Tile image imported' : '板块图已导入');
  };

  const exportTile = async (mode: 'bleed' | 'cut') => {
    setBusy(true);
    try {
      const result = mode === 'cut'
        ? renderSummonCut(draft, store, createCanvas)
        : renderSummonExport(draft, store, createCanvas);
      const dataUrl = canvasToJpegDataUrl(result.canvas);
      const size = mode === 'cut' ? `${SUMMON_EXPORT.cutWidth}x${SUMMON_EXPORT.cutHeight}` : `${SUMMON_EXPORT.width}x${SUMMON_EXPORT.height}`;
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `${draft.number}_${draft.title || 'tile'}_${mode}_${size}.jpg`;
      link.click();
      setMessage(
        lang === 'en'
          ? `Exported ${mode} jpg (${size}px, 300 DPI)`
          : `已导出${mode === 'cut' ? '成品（裁切）' : '出血'}（${size}px，JPG，300 DPI，已旋转 ${Math.abs(SUMMON_ROTATION_DEG)}° 匹配模板）`,
      );
    } catch (error) {
      setMessage(`Export failed: ${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const exportBatch = async () => {
    setBusy(true);
    try {
      const zip = new JSZip();
      let index = 1;
      for (const record of records) {
        const result = renderSummonExport(record, store, createCanvas);
        const dataUrl = canvasToJpegDataUrl(result.canvas);
        const name = `板块/${String(index).padStart(3, '0')}_${record.title || record.number}.jpg`;
        zip.file(name, dataUrl.slice(dataUrl.indexOf(',') + 1), { base64: true });
        index += 1;
      }
      zip.file('manifest.json', JSON.stringify({
        version: 1,
        format: 'jpg',
        dpi: 300,
        size: { width: SUMMON_EXPORT.width, height: SUMMON_EXPORT.height },
        cut: { width: SUMMON_EXPORT.cutWidth, height: SUMMON_EXPORT.cutHeight },
        rotationDeg: Math.abs(SUMMON_ROTATION_DEG),
        count: records.length,
      }, null, 2));
      const data = await zip.generateAsync({ type: 'uint8array' });
      downloadBlob(data, 'odyssey-summon-tiles_jpg.zip');
      setMessage(lang === 'en' ? `Exported ${records.length} tiles` : `已导出 ${records.length} 张板块`);
    } catch (error) {
      setMessage(`Batch export failed: ${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const exportProject = () => {
    downloadText(JSON.stringify(records, null, 2), 'odyssey-summon-tiles-project.json', 'application/json');
  };

  const loadProject = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as SummonTileRecord[];
      if (!Array.isArray(parsed) || !parsed.length) throw new Error('empty');
      const assets = parsed.map((record) => record.art?.assetId).filter((id): id is string => !!id && !id.startsWith('summon-art:'));
      await store.load(assets);
      setRecords(parsed);
      setSelectedId(parsed[0].id);
      setDraft(clone(parsed[0]));
      setMessage(lang === 'en' ? 'Project loaded' : '项目已载入');
    } catch (error) {
      setMessage(`${lang === 'en' ? 'Invalid project' : '项目文件无效'}：${(error as Error).message}`);
    }
  };

  return (
    <div className="workspace">
      <aside className="sidebar">
        <div className="sidebar-head">
          <span>{lang === 'en' ? 'Tiles' : '板块'}</span>
          <button className="mini" onClick={create}>+ {lang === 'en' ? 'New' : '新建'}</button>
        </div>
        <div className="toolbar">
          <button className="mini" onClick={exportProject}>{lang === 'en' ? 'Export project' : '导出项目'}</button>
          <label className="mini file">
            {lang === 'en' ? 'Load project' : '载入项目'}
            <input type="file" accept="application/json" onChange={(e) => e.target.files?.[0] && void loadProject(e.target.files[0])} />
          </label>
        </div>
        <ul className="record-list">
          {records.map((record) => (
            <li
              key={record.id}
              className={record.id === draft.id ? 'on' : ''}
              onClick={() => {
                setSelectedId(record.id);
                setDraft(clone(record));
                setMessage('');
              }}
            >
              <span className="num">{record.number}</span>
              <span className="title">{record.title || '—'}</span>
              <span className="tag">{COLOR_LABEL[record.color][lang]}</span>
            </li>
          ))}
        </ul>
      </aside>

      <main className="stage">
        <div className="stage-head">
          <span>
            预览 {SUMMON_PREVIEW.width}×{SUMMON_PREVIEW.height}（尖顶正向）· 导出 {SUMMON_EXPORT.width}×{SUMMON_EXPORT.height}（平顶模板 · 旋转 {draft.rotation ?? SUMMON_ROTATION_DEG}°）·{' '}
            {SUMMON_MM.cut.width}×{SUMMON_MM.cut.height}mm 裁切 / {SUMMON_MM.bleed.width}×{SUMMON_MM.bleed.height}mm 出血 · 300 DPI
          </span>
        </div>
        <canvas ref={previewRef} className="summon-preview" />
        <div className="stage-actions">
          <button disabled={busy} onClick={() => void exportTile('cut')}>{lang === 'en' ? 'Export trim' : '导出成品（裁切）'}</button>
          <button disabled={busy} onClick={() => void exportTile('bleed')}>{lang === 'en' ? 'Export bleed' : '导出血'}</button>
          <button disabled={busy} onClick={() => void exportBatch()}>{lang === 'en' ? 'Batch ZIP' : '批量 ZIP'}</button>
          <label className="check">
            <input type="checkbox" checked={showGuides} onChange={(e) => setShowGuides(e.target.checked)} />
            {lang === 'en' ? 'Cut guide' : '裁切参考线'}
          </label>
          <label className="check">
            <input type="checkbox" checked={showTemplate} onChange={(e) => setShowTemplate(e.target.checked)} />
            {lang === 'en' ? 'Template view' : '模板方向（预览旋转）'}
          </label>
          {message && <span className="muted">{message}</span>}
        </div>
      </main>

      <aside className="inspector">
        <div className="inspector-head">
          <span>{lang === 'en' ? 'Tile' : '板块属性'}</span>
          <button disabled={!draft.number} onClick={save}>{lang === 'en' ? 'Save' : '保存到列表'}</button>
        </div>
        <div className="row">
          <label className="field">
            <span>{lang === 'en' ? 'Number' : '编号'}</span>
            <input value={draft.number} onChange={(e) => update((record) => (record.number = e.target.value))} />
          </label>
          <label className="field grow">
            <span>{lang === 'en' ? 'Title' : '名称'}</span>
            <input value={draft.title} onChange={(e) => update((record) => (record.title = e.target.value))} />
          </label>
        </div>
        <label className="field">
          <span>{lang === 'en' ? 'Colour' : '颜色'}</span>
          <select value={draft.color} onChange={(e) => update((record) => (record.color = e.target.value as SummonTileColor))}>
            {COLORS.map((color) => (
              <option key={color} value={color}>{COLOR_LABEL[color][lang]}</option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>{lang === 'en' ? 'Export rotation' : '导出旋转'}</span>
          <select
            value={String(draft.rotation ?? SUMMON_ROTATION_DEG)}
            onChange={(e) => update((record) => (record.rotation = Number(e.target.value)))}
          >
            <option value="0">0°（模板方向）</option>
            <option value="30">+30°</option>
            <option value="-30">−30°</option>
            <option value="60">+60°</option>
            <option value="-60">−60°</option>
          </select>
        </label>

        <div className="subhead">{lang === 'en' ? 'Tile image' : '板块图'}</div>
        <div className="row">
          <button className="mini" onClick={() => fileRef.current?.click()}>{lang === 'en' ? 'Import image' : '导入图片'}</button>
          <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => e.target.files?.[0] && void onImageSelected(e.target.files[0])} />
        </div>
        <p className="hint">
          {lang === 'en'
            ? `Any image; it is stretched to the print bleed (${SUMMON_EXPORT.width}×${SUMMON_EXPORT.height}) and rotated -60° for the upright preview.`
            : `任意图片：会被铺满到印刷出血尺寸（${SUMMON_EXPORT.width}×${SUMMON_EXPORT.height}），预览时旋转 -60° 显示为正向。`}
        </p>

        <div className="subhead">{lang === 'en' ? 'Notes' : '备注'}</div>
        <textarea value={draft.notes ?? ''} onChange={(e) => update((record) => (record.notes = e.target.value))} rows={4} />

        <div className="row">
          <button className="mini danger" disabled={records.length <= 1} onClick={remove}>{lang === 'en' ? 'Delete' : '删除'}</button>
        </div>
      </aside>
    </div>
  );
}
