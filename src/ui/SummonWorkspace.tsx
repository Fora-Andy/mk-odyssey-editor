/** 召唤板块工作台：地形 / 地点 / 六条边的墙与召唤标记 / 特性，边上的操作直接在预览图上点。 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { ImageAssetStore } from '../core/assets';
import { loadWebFonts, setFontLang } from '../core/fonts';
import { SUMMON_TILE_SAMPLES } from '../data/summon-tiles';
import { DESIGN, EDGE_ANGLES, HEX_SIZE, edgeMidpoint, renderSummonExport, renderSummonPreview } from '../core/summon/renderer';
import type { SummonTileColor, SummonTileRecord } from '../core/summon/types';
import { SUMMON_HEX, SUMMON_MM, SUMMON_PAGE } from '../core/summon/template';
import {
  CITY_WALL_ASSETS,
  LOCATION_IDS,
  MARKER_LABEL,
  TERRAIN_ASSET,
  TERRAIN_LABEL,
  TRAIT_ASSET,
  WALL_ASSET,
  WALL_LABEL,
  locationAsset,
  type MarkerId,
  type TerrainId,
  type WallId,
} from '../core/summon/elements';
import { canvasToJpegDataUrl } from '../core/export-jpeg';
import { downloadBlob, downloadText } from '../core/batch';
import JSZip from 'jszip';
import type { Lang } from './i18n';

const STORAGE_KEY = 'mk-odyssey-card-generator/summon-tiles-v2';

const COLORS: SummonTileColor[] = ['blue', 'green', 'brown', 'purple', 'gray', 'red', 'white'];
const COLOR_LABEL: Record<SummonTileColor, { zh: string; en: string }> = {
  blue: { zh: '蓝', en: 'Blue' }, green: { zh: '绿', en: 'Green' }, brown: { zh: '棕', en: 'Brown' },
  purple: { zh: '紫', en: 'Purple' }, gray: { zh: '灰', en: 'Gray' }, red: { zh: '红', en: 'Red' }, white: { zh: '白', en: 'White' },
};

const WALL_IDS = Object.keys(WALL_ASSET) as WallId[];
const MARKER_IDS = Object.keys(MARKER_LABEL) as MarkerId[];
const EDGE_NAMES = { zh: ['右', '右下', '左下', '左', '左上', '右上'], en: ['right', 'lower-right', 'lower-left', 'left', 'upper-left', 'upper-right'] };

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
  } catch { /* ignore */ }
  return SUMMON_TILE_SAMPLES.map(clone);
}

function newRecord(index: number): SummonTileRecord {
  return {
    schemaVersion: 1,
    id: `summon-${Date.now()}-${index}`,
    number: String(index),
    title: '',
    color: 'blue',
    terrain: 'plain',
    edges: [null, null, null, null, null, null],
    traits: {},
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
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [edgeMenu, setEdgeMenu] = useState<number | null>(null);
  const store = useMemo(() => new ImageAssetStore(), []);
  const previewRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let alive = true;
    const assets = [
      ...Object.values(TERRAIN_ASSET),
      ...Object.values(WALL_ASSET),
      ...CITY_WALL_ASSETS,
      ...LOCATION_IDS.map((id) => locationAsset(id)),
      ...Object.values(TRAIT_ASSET),
      ...Object.values(MARKER_LABEL).map((_, i) => `summon/markers/${['green0', 'green1', 'brown0', 'brown1', 'blue0', 'blue1'][i]}.png`),
      ...records.map((r) => r.art?.assetId).filter((id): id is string => !!id && !id.startsWith('summon-art:')),
    ];
    void Promise.all([store.load(assets), loadWebFonts()]).then(() => {
      if (alive) { setReady(true); setAssetNonce((n) => n + 1); }
    });
    return () => { alive = false; };
  }, [store, records]);

  useEffect(() => { setFontLang(lang); }, [lang]);
  useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(records)); } catch { /* ignore */ } }, [records]);

  useEffect(() => {
    if (!ready || !previewRef.current) return;
    const { canvas: rendered } = renderSummonPreview(draft, store, (w, h) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
    }, { drawGuides: showGuides });
    const canvas = previewRef.current;
    canvas.width = DESIGN.width;
    canvas.height = DESIGN.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(rendered, 0, 0);
    void assetNonce;
  }, [draft, ready, showGuides, store, assetNonce]);

  const update = (fn: (record: SummonTileRecord) => void) => {
    setDraft((current) => { const next = clone(current); fn(next); return next; });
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

  const setEdge = (index: number, patch: { wall?: WallId; marker?: MarkerId } | null) => {
    update((record) => {
      const edges = record.edges ?? [null, null, null, null, null, null];
      edges[index] = patch ? { ...patch } : null;
      record.edges = edges;
    });
    setEdgeMenu(null);
  };

  const exportTile = async (mode: 'page' | 'cut') => {
    setBusy(true);
    try {
      const create = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
      const result = renderSummonExport(draft, store, create);
      const dataUrl = canvasToJpegDataUrl(result.canvas);
      const size = mode === 'cut' ? `${SUMMON_HEX.cutWidth}x${SUMMON_HEX.cutHeight}` : `${SUMMON_PAGE.width}x${SUMMON_PAGE.height}`;
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `${draft.number}_${draft.title || 'tile'}_${mode}_${size}.jpg`;
      link.click();
      setMessage(lang === 'en' ? `Exported ${mode} jpg (${size}px, 300 DPI)` : `已导出${mode === 'cut' ? '裁切对照' : '整页版面'}（${size}px，JPG 300 DPI）`);
    } catch (error) {
      setMessage(`Export failed: ${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const exportBatch = async () => {
    setBusy(true);
    try {
      const create = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
      const zip = new JSZip();
      let index = 1;
      for (const record of records) {
        const result = renderSummonExport(record, store, create);
        const dataUrl = canvasToJpegDataUrl(result.canvas);
        zip.file(`板块/${String(index).padStart(3, '0')}_${record.title || record.number}.jpg`, dataUrl.slice(dataUrl.indexOf(',') + 1), { base64: true });
        index += 1;
      }
      zip.file('manifest.json', JSON.stringify({ version: 2, format: 'jpg', dpi: 300, page: { width: SUMMON_PAGE.width, height: SUMMON_PAGE.height }, count: records.length }, null, 2));
      downloadBlob(await zip.generateAsync({ type: 'uint8array' }), 'odyssey-summon-tiles_jpg.zip');
      setMessage(lang === 'en' ? `Exported ${records.length} tiles` : `已导出 ${records.length} 张板块`);
    } catch (error) {
      setMessage(`Batch export failed: ${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const edgeLabel = (i: number) => (lang === 'en' ? EDGE_NAMES.en[i] : EDGE_NAMES.zh[i]);
  const edges = draft.edges ?? [];

  return (
    <div className="workspace">
      <aside className="sidebar">
        <div className="sidebar-head">
          <span>{lang === 'en' ? 'Tiles' : '板块'}</span>
          <button className="mini" onClick={create}>+ {lang === 'en' ? 'New' : '新建'}</button>
        </div>
        <div className="toolbar">
          <button className="mini" onClick={() => downloadText(JSON.stringify(records, null, 2), 'odyssey-summon-tiles-project.json', 'application/json')}>
            {lang === 'en' ? 'Export project' : '导出项目'}
          </button>
          <button
            className="mini"
            onClick={() => {
              const samples = SUMMON_TILE_SAMPLES.map(clone);
              setRecords(samples);
              setDraft(clone(samples[0]));
              setSelectedId(samples[0].id);
              setMessage(lang === 'en' ? 'Samples restored' : '已恢复示例');
            }}
          >
            {lang === 'en' ? 'Reset samples' : '恢复示例'}
          </button>
        </div>
        <ul className="record-list">
          {records.map((record) => (
            <li key={record.id} className={record.id === draft.id ? 'on' : ''} onClick={() => { setSelectedId(record.id); setDraft(clone(record)); setMessage(''); }}>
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
            {lang === 'en' ? 'Design (upright, pointy-top)' : '设计稿（正向 · 尖顶）'} {DESIGN.width}×{DESIGN.height}（{lang === 'en' ? 'hex' : '六边形'} {HEX_SIZE.width}×{HEX_SIZE.height}） ·{' '}
            {lang === 'en' ? 'export' : '导出'} {SUMMON_PAGE.width}×{SUMMON_PAGE.height}（{lang === 'en' ? 'template page, rotated 30°' : '模板整页，转 30°'}） ·{' '}
            {SUMMON_MM.cut.width}×{SUMMON_MM.cut.height}mm {lang === 'en' ? 'trim' : '裁切'} / {SUMMON_MM.bleed.width}×{SUMMON_MM.bleed.height}mm {lang === 'en' ? 'bleed' : '出血'}
          </span>
        </div>
        <div className="summon-stage">
          <canvas ref={previewRef} className="summon-preview" />
          <div className="edge-layer">
            {EDGE_ANGLES.map((_, index) => {
              const mid = edgeMidpoint(index);
              const left = (mid.x / DESIGN.width) * 100;
              const top = (mid.y / DESIGN.height) * 100;
              const content = edges[index];
              const filled = !!(content?.wall || content?.marker);
              return (
                <button
                  key={index}
                  className={`edge-hotspot${filled ? ' filled' : ''}${edgeMenu === index ? ' open' : ''}`}
                  style={{ left: `${left}%`, top: `${top}%` }}
                  title={`${edgeLabel(index)}：${content?.wall ? (lang === 'en' ? WALL_LABEL[content.wall as WallId].en : WALL_LABEL[content.wall as WallId].zh) : content?.marker ? (lang === 'en' ? MARKER_LABEL[content.marker as MarkerId].en : MARKER_LABEL[content.marker as MarkerId].zh) : (lang === 'en' ? 'empty' : '空')}`}
                  onClick={() => setEdgeMenu(edgeMenu === index ? null : index)}
                >
                  {filled ? '●' : '+'}
                </button>
              );
            })}
            {edgeMenu !== null && (
              <div
                className="edge-menu"
                style={{
                  left: `${(edgeMidpoint(edgeMenu).x / DESIGN.width) * 100}%`,
                  top: `${(edgeMidpoint(edgeMenu).y / DESIGN.height) * 100}%`,
                }}
              >
                <div className="edge-menu-head">{edgeLabel(edgeMenu)}</div>
                <div className="edge-menu-grid">
                  <button className="mini" onClick={() => setEdge(edgeMenu, null)}>{lang === 'en' ? 'Clear' : '清空'}</button>
                  {WALL_IDS.map((id) => (
                    <button key={id} className="mini" onClick={() => setEdge(edgeMenu, { wall: id })}>
                      {lang === 'en' ? WALL_LABEL[id].en : WALL_LABEL[id].zh}
                    </button>
                  ))}
                  {MARKER_IDS.map((id) => (
                    <button key={id} className="mini" onClick={() => setEdge(edgeMenu, { marker: id })}>
                      {lang === 'en' ? MARKER_LABEL[id].en : MARKER_LABEL[id].zh}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="stage-actions">
          <button disabled={busy} onClick={() => void exportTile('page')}>{lang === 'en' ? `Export page ${SUMMON_PAGE.width}×${SUMMON_PAGE.height}` : `导出版面 ${SUMMON_PAGE.width}×${SUMMON_PAGE.height}`}</button>
          <button disabled={busy} onClick={() => void exportTile('cut')}>{lang === 'en' ? 'Cut crop' : '裁切对照'}</button>
          <button disabled={busy} onClick={() => void exportBatch()}>{lang === 'en' ? 'Batch ZIP' : '批量 ZIP'}</button>
          <label className="check">
            <input type="checkbox" checked={showGuides} onChange={(e) => setShowGuides(e.target.checked)} />
            {lang === 'en' ? 'Hex guide' : '六边形参考线'}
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
            {COLORS.map((color) => (<option key={color} value={color}>{COLOR_LABEL[color][lang]}</option>))}
          </select>
        </label>

        <div className="subhead">{lang === 'en' ? 'Terrain' : '地形'}</div>
        <select
          value={draft.terrain ?? 'plain'}
          onChange={(e) => update((record) => (record.terrain = e.target.value as TerrainId))}
        >
          {(Object.keys(TERRAIN_LABEL) as TerrainId[]).map((id) => (
            <option key={id} value={id}>{lang === 'en' ? TERRAIN_LABEL[id].en : TERRAIN_LABEL[id].zh}</option>
          ))}
        </select>

        <div className="subhead">{lang === 'en' ? 'Location' : '地点'}</div>
        <select
          value={draft.location ?? ''}
          onChange={(e) => update((record) => (record.location = e.target.value || undefined))}
        >
          <option value="">{lang === 'en' ? 'None' : '无'}</option>
          {LOCATION_IDS.map((id) => (<option key={id} value={id}>{id}</option>))}
        </select>

        {draft.location && (
          <>
            <div className="subhead">{lang === 'en' ? 'Location offset' : '地点微调（px / 倍率）'}</div>
            <div className="row">
              <label className="field">
                <span>dx</span>
                <input
                  type="number"
                  value={draft.locationOffset?.dx ?? 0}
                  onChange={(e) => update((record) => (record.locationOffset = { ...(record.locationOffset ?? {}), dx: Number(e.target.value) || 0 }))}
                />
              </label>
              <label className="field">
                <span>dy</span>
                <input
                  type="number"
                  value={draft.locationOffset?.dy ?? 0}
                  onChange={(e) => update((record) => (record.locationOffset = { ...(record.locationOffset ?? {}), dy: Number(e.target.value) || 0 }))}
                />
              </label>
              <label className="field">
                <span>scale</span>
                <input
                  type="number"
                  step="0.05"
                  value={draft.locationOffset?.scale ?? 1}
                  onChange={(e) => update((record) => (record.locationOffset = { ...(record.locationOffset ?? {}), scale: Number(e.target.value) || 1 }))}
                />
              </label>
              <button
                className="mini"
                onClick={() => update((record) => { delete record.locationOffset; })}
              >
                {lang === 'en' ? 'Reset' : '归位'}
              </button>
            </div>
          </>
        )}

        <div className="subhead">{lang === 'en' ? 'Trait (one only)' : '地点特性（二选一）'}</div>
        <select
          value={draft.traits?.ambush ? 'ambush' : draft.traits?.pursuit ? 'pursuit' : ''}
          onChange={(e) =>
            update((record) => {
              const value = e.target.value;
              record.traits = value === 'ambush' ? { ambush: true } : value === 'pursuit' ? { pursuit: true } : {};
            })
          }
        >
          <option value="">{lang === 'en' ? 'None' : '无'}</option>
          <option value="ambush">{lang === 'en' ? 'Ambush' : '伏击'}</option>
          <option value="pursuit">{lang === 'en' ? 'Pursuit' : '追击'}</option>
        </select>

        <div className="subhead">{lang === 'en' ? 'Edges' : '六条边'}</div>
        <ul className="edge-summary">
          {EDGE_ANGLES.map((_, index) => {
            const content = edges[index];
            return (
              <li key={index}>
                <span>{edgeLabel(index)}</span>
                <span className="muted">
                  {content?.wall
                    ? (lang === 'en' ? WALL_LABEL[content.wall as WallId].en : WALL_LABEL[content.wall as WallId].zh)
                    : content?.marker
                      ? (lang === 'en' ? MARKER_LABEL[content.marker as MarkerId].en : MARKER_LABEL[content.marker as MarkerId].zh)
                      : '—'}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="hint">
          {lang === 'en'
            ? 'Click the + / ● markers on the preview edges to attach a wall or a summon marker.'
            : '在预览图上点每条边上的 + / ●，选择墙或召唤板块标记。'}
        </p>

        <div className="subhead">{lang === 'en' ? 'Notes' : '备注'}</div>
        <textarea value={draft.notes ?? ''} onChange={(e) => update((record) => (record.notes = e.target.value))} rows={3} />
      </aside>
    </div>
  );
}
