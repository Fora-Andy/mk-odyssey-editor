/** 召唤板块工作台：地形 / 地点 / 特性 / 六条边，统一使用编辑器的深色＋金色控件，不用原生下拉框。 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { ImageAssetStore, assetUrl } from '../core/assets';
import { loadWebFonts, setFontLang } from '../core/fonts';
import { SUMMON_TILE_SAMPLES } from '../data/summon-tiles';
import {
  DESIGN,
  HEX_SIZE,
  edgeMidpoint,
  renderSummonExport,
  renderSummonPreview,
} from '../core/summon/renderer';
import {
  SUMMON_COLORS,
  SUMMON_COLOR_LABEL,
  normalizeSummonColor,
  type EdgeContent,
  type SummonTileRecord,
} from '../core/summon/types';
import { SUMMON_HEX, SUMMON_MM, SUMMON_PAGE } from '../core/summon/template';
import {
  CITY_WALL_ASSETS,
  EDGE_IDS,
  ELEMENT_WALL_ASSETS,
  LOCATION_IDS,
  MARKER_ASSET,
  MARKER_LABEL,
  SUMMON_MARKER_IDS,
  TERRAIN_ASSET,
  TERRAIN_LABEL,
  TRAIT_ASSET,
  WALL_IDS,
  WALL_LABEL,
  cityWallPlacement,
  edgeKind,
  elementWallPlacement,
  locationAsset,
  type MarkerId,
  type SummonMarkerId,
  type TerrainId,
  type WallId,
} from '../core/summon/elements';
import { migrateEdges } from '../core/summon/edge-rules';
import { canvasToJpegDataUrl } from '../core/export-jpeg';
import { locationPlacementAsset } from '../core/summon/location-layout';
import {
  SUMMON_PSD_MIME,
  buildSummonPsd,
  summonPsdFileName,
  writeSummonPsd,
} from '../core/summon/export-psd';
import { PAGE, SUMMON_TEMPLATE_PAGE_ASSET } from '../core/summon/page';
import { downloadBlob, downloadText } from '../core/download';
import JSZip from 'jszip';
import type { Lang } from './i18n';

const STORAGE_KEY = 'mk-odyssey-card-generator/summon-tiles-v2';

const TERRAINS = Object.keys(TERRAIN_LABEL) as TerrainId[];
const EDGE_NAMES = {
  zh: ['右', '右下', '左下', '左', '左上', '右上'],
  en: ['Right', 'Lower-right', 'Lower-left', 'Left', 'Upper-left', 'Upper-right'],
};
/** 热区 / 小地图里放得下的短名 */
const EDGE_SHORT = {
  zh: ['右', '右下', '左下', '左', '左上', '右上'],
  en: ['R', 'LR', 'LL', 'L', 'UL', 'UR'],
};

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function loadRecords(): SummonTileRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SummonTileRecord[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((record) => ({
          ...record,
          color: normalizeSummonColor(record.color),
          edges: migrateEdges(record.edges),
        }));
      }
    }
  } catch {
    /* ignore */
  }
  return SUMMON_TILE_SAMPLES.map((record) =>
    clone({ ...record, color: normalizeSummonColor(record.color), edges: migrateEdges(record.edges) }),
  );
}

function newRecord(index: number): SummonTileRecord {
  return {
    schemaVersion: 1,
    id: `summon-${Date.now()}-${index}`,
    number: String(index),
    title: '',
    color: 'green',
    terrain: 'plain',
    edges: [null, null, null, null, null, null],
    traits: {},
  };
}

function edgeLabelOf(edge: number, lang: Lang): string {
  return (lang === 'en' ? EDGE_NAMES.en : EDGE_NAMES.zh)[edge] ?? String(edge);
}

/** 某条边、某种墙对应的作者 PSD 素材（弹层缩略图与图例共用） */
function wallAssetFor(edge: number, id: WallId): string | undefined {
  return id === 'wall' ? cityWallPlacement(edge)?.asset : elementWallPlacement(id, edge)?.asset;
}

function markerAssetFor(id: string): string | undefined {
  return MARKER_ASSET[id as MarkerId];
}

/** 画布热区 / 小地图节点共用的缩略内容：空边显示边名，已放置显示素材缩略图。 */
function EdgeThumb({ edge, content, lang }: { edge: number; content?: EdgeContent | null; lang: Lang }) {
  if (content?.marker) {
    const src = markerAssetFor(content.marker);
    return src ? <img src={assetUrl(src)} alt="" /> : <span>?</span>;
  }
  if (content?.wall) {
    const src = wallAssetFor(edge, content.wall as WallId);
    return src ? <img src={assetUrl(src)} alt="" /> : <span>?</span>;
  }
  return <span className="edge-node-label">{EDGE_SHORT[lang][edge]}</span>;
}

/** 边内容选择：下方四边 = 四种墙；上方两边 = 蓝1/绿1/棕1。 */
function EdgeOptions({
  edge,
  value,
  lang,
  onPick,
}: {
  edge: number;
  value?: EdgeContent | null;
  lang: Lang;
  onPick: (patch: { wall: WallId } | { marker: SummonMarkerId } | null) => void;
}) {
  const kind = edgeKind(edge);
  const wallId = value?.wall as WallId | undefined;
  const markerId = value?.marker as SummonMarkerId | undefined;
  return (
    <div className="edge-option-grid">
      <button
        type="button"
        className={`edge-option clear${value ? '' : ' on'}`}
        onClick={() => onPick(null)}
      >
        <span className="edge-option-glyph">×</span>
        <span>{lang === 'en' ? 'Empty' : '清空'}</span>
      </button>
      {kind === 'wall'
        ? WALL_IDS.map((id) => {
            const asset = wallAssetFor(edge, id);
            const on = wallId === id;
            return (
              <button
                type="button"
                key={id}
                className={`edge-option${on ? ' on' : ''}`}
                onClick={() => onPick({ wall: id })}
              >
                {asset && <img src={assetUrl(asset)} alt="" />}
                <span>{lang === 'en' ? WALL_LABEL[id].en : WALL_LABEL[id].zh}</span>
              </button>
            );
          })
        : SUMMON_MARKER_IDS.map((id) => {
            const on = markerId === id;
            return (
              <button
                type="button"
                key={id}
                className={`edge-option${on ? ' on' : ''}`}
                onClick={() => onPick({ marker: id })}
              >
                <img src={assetUrl(MARKER_ASSET[id])} alt="" />
                <span>{lang === 'en' ? MARKER_LABEL[id].en : MARKER_LABEL[id].zh}</span>
              </button>
            );
          })}
    </div>
  );
}

interface Props {
  lang: Lang;
  t: (key: string) => string;
}

export default function SummonWorkspace({ lang }: Props) {
  const [records, setRecords] = useState<SummonTileRecord[]>(loadRecords);
  const [draft, setDraft] = useState<SummonTileRecord>(() => clone(loadRecords()[0]));
  const [ready, setReady] = useState(false);
  const [assetNonce, setAssetNonce] = useState(0);
  const [showGuides, setShowGuides] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [activeEdge, setActiveEdge] = useState(0);
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const store = useMemo(() => new ImageAssetStore(), []);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const edgeSectionRef = useRef<HTMLFieldSetElement>(null);

  useEffect(() => {
    let alive = true;
    const assets = [
      ...Object.values(TERRAIN_ASSET),
      ...ELEMENT_WALL_ASSETS,
      ...CITY_WALL_ASSETS,
      ...LOCATION_IDS.map((id) => locationPlacementAsset(id, locationAsset(id))),
      ...Object.values(TRAIT_ASSET),
      ...Object.values(MARKER_ASSET),
      // 分层 PSD 的「00 模板原图」层（模板.pdf 300 DPI 渲染）
      SUMMON_TEMPLATE_PAGE_ASSET,
      ...records.map((r) => r.art?.assetId).filter((id): id is string => !!id && !id.startsWith('summon-art:')),
    ];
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

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch {
      /* ignore */
    }
  }, [records]);

  useEffect(() => {
    if (!ready || !previewRef.current) return;
    const { canvas: rendered } = renderSummonPreview(
      draft,
      store,
      (w, h) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
      },
      { drawGuides: showGuides },
    );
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
    setDraft(clone(next));
    setMessage('');
  };

  const selectRecord = (id: string) => {
    const found = records.find((record) => record.id === id);
    if (!found) return;
    setDraft(clone(found));
    setMessage('');
  };

  const pickEdge = (edge: number) => {
    setActiveEdge(edge);
    edgeSectionRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  const setEdge = (index: number, patch: { wall: WallId } | { marker: SummonMarkerId } | null) => {
    const kind = edgeKind(index);
    if (!kind) return;
    update((record) => {
      const edges = (record.edges ?? [null, null, null, null, null, null]).slice();
      while (edges.length < 6) edges.push(null);
      if (!patch) edges[index] = null;
      else if (kind === 'wall' && 'wall' in patch) edges[index] = { wall: patch.wall };
      else if (kind === 'summon' && 'marker' in patch) edges[index] = { marker: patch.marker };
      record.edges = edges;
    });
    setMessage('');
  };

  const exportTile = async (mode: 'page' | 'cut') => {
    setBusy(true);
    try {
      const createCanvas = (w: number, h: number) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
      };
      const result = renderSummonExport(draft, store, createCanvas);
      const dataUrl = canvasToJpegDataUrl(result.canvas);
      const size = mode === 'cut' ? `${SUMMON_HEX.cutWidth}x${SUMMON_HEX.cutHeight}` : `${SUMMON_PAGE.width}x${SUMMON_PAGE.height}`;
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `${draft.number}_${draft.title || 'tile'}_${mode}_${size}.jpg`;
      link.click();
      setMessage(
        lang === 'en'
          ? `Exported ${mode} jpg (${size}px, 300 DPI)`
          : `已导出${mode === 'cut' ? '裁切对照' : '整页版面'}（${size}px，JPG 300 DPI）`,
      );
    } catch (error) {
      setMessage(`Export failed: ${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const exportLayeredPsd = async () => {
    setBusy(true);
    try {
      const createCanvas = (w: number, h: number) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
      };
      // 先校验并光栅化：缺素材 / 缺摆放数据时在这里就失败，不会下载空文件
      const build = buildSummonPsd(draft, store, createCanvas);
      // ag-psd 只在点击导出时加载，首屏包不受影响
      const agPsd = await import('ag-psd');
      const bytes = writeSummonPsd(build, agPsd);
      downloadBlob(bytes, summonPsdFileName(draft), SUMMON_PSD_MIME);
      setMessage(
        lang === 'en'
          ? `Exported layered PSD (${build.entries.length} layers, ${PAGE.width}×${PAGE.height}, 300 DPI)`
          : `已导出分层 PSD（${build.entries.length} 个图层，${PAGE.width}×${PAGE.height}，300 DPI）`,
      );
    } catch (error) {
      setMessage(
        lang === 'en' ? `PSD export failed: ${(error as Error).message}` : `PSD 导出失败：${(error as Error).message}`,
      );
    } finally {
      setBusy(false);
    }
  };

  const exportBatch = async () => {
    setBusy(true);
    try {
      const createCanvas = (w: number, h: number) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
      };
      const zip = new JSZip();
      let index = 1;
      for (const record of records) {
        const result = renderSummonExport(record, store, createCanvas);
        const dataUrl = canvasToJpegDataUrl(result.canvas);
        zip.file(
          `板块/${String(index).padStart(3, '0')}_${record.title || record.number}.jpg`,
          dataUrl.slice(dataUrl.indexOf(',') + 1),
          { base64: true },
        );
        index += 1;
      }
      zip.file(
        'manifest.json',
        JSON.stringify(
          {
            version: 2,
            format: 'jpg',
            dpi: 300,
            page: { width: SUMMON_PAGE.width, height: SUMMON_PAGE.height },
            count: records.length,
          },
          null,
          2,
        ),
      );
      downloadBlob(await zip.generateAsync({ type: 'uint8array' }), 'odyssey-summon-tiles_jpg.zip');
      setMessage(lang === 'en' ? `Exported ${records.length} tiles` : `已导出 ${records.length} 张板块`);
    } catch (error) {
      setMessage(`Batch export failed: ${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const edges = draft.edges ?? [];
  const activeKind = edgeKind(activeEdge);
  const activeContent = edges[activeEdge];
  const trait = draft.traits?.ambush ? 'ambush' : draft.traits?.pursuit ? 'pursuit' : '';
  const location = draft.location;

  const edgeTitle = (index: number, content?: EdgeContent | null) => {
    const name = edgeLabelOf(index, lang);
    if (content?.wall) {
      const id = content.wall as WallId;
      return `${name} · ${lang === 'en' ? WALL_LABEL[id]?.en ?? id : WALL_LABEL[id]?.zh ?? id}`;
    }
    if (content?.marker) {
      const id = content.marker as MarkerId;
      return `${name} · ${lang === 'en' ? MARKER_LABEL[id]?.en ?? id : MARKER_LABEL[id]?.zh ?? id}`;
    }
    return `${name} · ${lang === 'en' ? 'empty' : '空'}`;
  };

  return (
    <div className="workspace">
      <aside className="sidebar">
        <div className="sidebar-head">
          <h2>{lang === 'en' ? 'Tiles' : '板块'}</h2>
          <div className="row">
            <button className="mini" onClick={create}>
              + {lang === 'en' ? 'New' : '新建'}
            </button>
          </div>
        </div>
        <ul className="record-list">
          {records.map((record) => (
            <li
              key={record.id}
              className={record.id === draft.id ? 'active' : ''}
              onClick={() => selectRecord(record.id)}
            >
              <span className="num">{record.number}</span>
              <span className="name">{record.title || (lang === 'en' ? 'Untitled' : '未命名')}</span>
              <span className={`dot ${record.color}`} title={SUMMON_COLOR_LABEL[record.color][lang]} />
            </li>
          ))}
        </ul>
        <div className="toolbar">
          <button onClick={() => downloadText(JSON.stringify(records, null, 2), 'odyssey-summon-tiles-project.json', 'application/json')}>
            {lang === 'en' ? 'Export project' : '导出项目'}
          </button>
          <button
            onClick={() => {
              const samples = SUMMON_TILE_SAMPLES.map((record) =>
                clone({ ...record, color: normalizeSummonColor(record.color), edges: migrateEdges(record.edges) }),
              );
              setRecords(samples);
              setDraft(clone(samples[0]));
              setMessage(lang === 'en' ? 'Samples restored' : '已恢复示例');
            }}
          >
            {lang === 'en' ? 'Reset samples' : '恢复示例'}
          </button>
        </div>
        <p className="hint">
          {lang === 'en'
            ? 'Terrain + location + four walls + two summon edges are composed live from the author PSD assets.'
            : '地形、地点、四条边的墙与上方两条边的召唤标记都按作者 PSD 素材实时合成。'}
        </p>
      </aside>

      <main className="stage">
        <div className="stage-head">
          <h2>{lang === 'en' ? 'Preview' : '预览'}</h2>
          <span className="muted">
            {lang === 'en' ? 'Design' : '设计稿'} {DESIGN.width}×{DESIGN.height}（{lang === 'en' ? 'hex' : '六边形'} {HEX_SIZE.width}×{HEX_SIZE.height}） ·{' '}
            {lang === 'en' ? 'export' : '导出'} {SUMMON_PAGE.width}×{SUMMON_PAGE.height}（{lang === 'en' ? 'template page, +30°' : '模板整页，转 30°'}） ·{' '}
            {SUMMON_MM.cut.width}×{SUMMON_MM.cut.height}mm {lang === 'en' ? 'trim' : '裁切'} / {SUMMON_MM.bleed.width}×{SUMMON_MM.bleed.height}mm{' '}
            {lang === 'en' ? 'bleed' : '出血'}
          </span>
        </div>
        <div className="canvas-wrap summon-canvas-wrap">
          <div className="summon-stage">
            <canvas ref={previewRef} className="summon-preview" />
            <div className="edge-layer">
              {EDGE_IDS.map((index) => {
                const mid = edgeMidpoint(index);
                const content = edges[index];
                const kind = edgeKind(index);
                const filled = !!(content?.wall || content?.marker);
                return (
                  <button
                    key={index}
                    type="button"
                    className={[
                      'edge-hotspot',
                      kind ?? '',
                      filled ? 'filled' : 'empty',
                      activeEdge === index ? 'on' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{ left: `${(mid.x / DESIGN.width) * 100}%`, top: `${(mid.y / DESIGN.height) * 100}%` }}
                    title={edgeTitle(index, content)}
                    aria-label={edgeTitle(index, content)}
                    onClick={() => pickEdge(index)}
                  >
                    <EdgeThumb edge={index} content={content} lang={lang} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <p className="hint summon-hint">
          {lang === 'en' ? (
            <>
              Lower 4 edges: walls · Upper 2 edges: summon tokens (blue 1 / green 1 / brown 1).
              <br />
              Click an edge button on the preview, then pick its content in the “Edges” panel.
            </>
          ) : (
            <>
              下方四边放墙（城墙／冰／火／风），上方两边放召唤标记（蓝1／绿1／棕1）。
              <br />
              点预览图上的边按钮，在右侧「六条边」里选择该边的内容。
            </>
          )}
        </p>
        <div className="stage-controls">
          <button disabled={busy} onClick={() => void exportTile('page')}>
            {lang === 'en' ? `Export page ${SUMMON_PAGE.width}×${SUMMON_PAGE.height}` : `导出版面 ${SUMMON_PAGE.width}×${SUMMON_PAGE.height}`}
          </button>
          <button disabled={busy} onClick={() => void exportTile('cut')}>
            {lang === 'en' ? 'Cut crop' : '裁切对照'}
          </button>
          <button disabled={busy} onClick={() => void exportLayeredPsd()}>
            {lang === 'en' ? 'Export layered PSD' : '导出分层 PSD'}
          </button>
          <button disabled={busy} onClick={() => void exportBatch()}>
            {lang === 'en' ? 'Batch ZIP' : '批量 ZIP'}
          </button>
          <label className="check">
            <input type="checkbox" checked={showGuides} onChange={(e) => setShowGuides(e.target.checked)} />
            {lang === 'en' ? 'Guides (bleed + trim)' : '参考线（出血＋裁切）'}
          </label>
          <span className="spacer" />
          {message && <span className="message">{message}</span>}
        </div>
      </main>

      <section className="panel">
        <div className="panel-head">
          <h2>{lang === 'en' ? 'Tile' : '板块属性'}</h2>
          <button disabled={!draft.number} onClick={save}>
            {lang === 'en' ? 'Save' : '保存到列表'}
          </button>
        </div>

        <div className="form">
          <fieldset>
            <legend>{lang === 'en' ? 'Identity' : '身份'}</legend>
            <div className="row">
              <label className="field">
                <span>{lang === 'en' ? 'Number' : '编号'}</span>
                <input value={draft.number} onChange={(e) => update((record) => (record.number = e.target.value))} />
              </label>
              <label className="field grow">
                <span>{lang === 'en' ? 'Title' : '名称'}</span>
                <input
                  value={draft.title}
                  placeholder={lang === 'en' ? 'e.g. Plains · Magic glade' : '例如：平原 · 魔法林地'}
                  onChange={(e) => update((record) => (record.title = e.target.value))}
                />
              </label>
            </div>
            <div className="field">
              <span>{lang === 'en' ? 'Colour' : '颜色'}</span>
              <div className="summon-chips color-chips">
                {SUMMON_COLORS.map((color) => (
                  <button
                    type="button"
                    key={color}
                    className={`chip${draft.color === color ? ' on' : ''}`}
                    onClick={() => update((record) => (record.color = color))}
                  >
                    <i className={`swatch ${color}`} />
                    {SUMMON_COLOR_LABEL[color][lang]}
                  </button>
                ))}
              </div>
            </div>
          </fieldset>

          <fieldset>
            <legend>{lang === 'en' ? 'Terrain' : '地形'}</legend>
            <div className="terrain-picker">
              {TERRAINS.map((id) => (
                <button
                  type="button"
                  key={id}
                  className={`terrain-choice${(draft.terrain ?? 'plain') === id ? ' on' : ''}`}
                  onClick={() => update((record) => (record.terrain = id))}
                >
                  <img src={assetUrl(TERRAIN_ASSET[id])} alt="" loading="lazy" />
                  <span>{lang === 'en' ? TERRAIN_LABEL[id].en : TERRAIN_LABEL[id].zh}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>{lang === 'en' ? 'Location' : '地点'}</legend>
            <div className="location-current">
              {location ? (
                <>
                  <img src={assetUrl(locationPlacementAsset(location, locationAsset(location)))} alt="" />
                  <span className="location-current-name">{location}</span>
                  <button type="button" className="mini" onClick={() => setLocationPickerOpen((open) => !open)}>
                    {locationPickerOpen ? (lang === 'en' ? 'Close' : '收起') : lang === 'en' ? 'Change' : '更换'}
                  </button>
                  <button
                    type="button"
                    className="mini danger"
                    onClick={() =>
                      update((record) => {
                        delete record.location;
                        delete record.locationOffset;
                      })
                    }
                  >
                    {lang === 'en' ? 'Clear' : '清除'}
                  </button>
                </>
              ) : (
                <>
                  <span className="location-current-empty">{lang === 'en' ? 'No location' : '未选择地点'}</span>
                  <button type="button" className="mini" onClick={() => setLocationPickerOpen((open) => !open)}>
                    {locationPickerOpen ? (lang === 'en' ? 'Close' : '收起') : lang === 'en' ? 'Pick' : '选择地点'}
                  </button>
                </>
              )}
            </div>
            {locationPickerOpen && (
              <div className="location-picker">
                <button
                  type="button"
                  className={`location-choice${location ? '' : ' on'}`}
                  onClick={() =>
                    update((record) => {
                      delete record.location;
                      delete record.locationOffset;
                    })
                  }
                >
                  <span className="location-none">×</span>
                  <span>{lang === 'en' ? 'None' : '无'}</span>
                </button>
                {LOCATION_IDS.map((id) => (
                  <button
                    type="button"
                    key={id}
                    className={`location-choice${location === id ? ' on' : ''}`}
                    title={id}
                    onClick={() => update((record) => (record.location = id))}
                  >
                    <img src={assetUrl(locationPlacementAsset(id, locationAsset(id)))} alt="" loading="lazy" />
                    <span>{id}</span>
                  </button>
                ))}
              </div>
            )}
            {location && (
              <div className="location-offset">
                <div className="row">
                  <label className="field">
                    <span>dx</span>
                    <input
                      type="number"
                      value={draft.locationOffset?.dx ?? 0}
                      onChange={(e) =>
                        update((record) => (record.locationOffset = { ...(record.locationOffset ?? {}), dx: Number(e.target.value) || 0 }))
                      }
                    />
                  </label>
                  <label className="field">
                    <span>dy</span>
                    <input
                      type="number"
                      value={draft.locationOffset?.dy ?? 0}
                      onChange={(e) =>
                        update((record) => (record.locationOffset = { ...(record.locationOffset ?? {}), dy: Number(e.target.value) || 0 }))
                      }
                    />
                  </label>
                  <label className="field">
                    <span>scale</span>
                    <input
                      type="number"
                      step="0.05"
                      value={draft.locationOffset?.scale ?? 1}
                      onChange={(e) =>
                        update((record) => (record.locationOffset = { ...(record.locationOffset ?? {}), scale: Number(e.target.value) || 1 }))
                      }
                    />
                  </label>
                  <button type="button" className="mini" onClick={() => update((record) => { delete record.locationOffset; })}>
                    {lang === 'en' ? 'Reset' : '归位'}
                  </button>
                </div>
                <p className="hint">
                  {lang === 'en'
                    ? 'Position comes from the author PSD; these fields are a per-tile nudge in design px.'
                    : '位置取自作者 PSD「地点」组；这里只是单张板块的微调（设计画布像素）。'}
                </p>
              </div>
            )}
          </fieldset>

          <fieldset>
            <legend>{lang === 'en' ? 'Location trait' : '地点特性'}</legend>
            <div className="summon-chips">
              <button
                type="button"
                className={`chip${trait === '' ? ' on' : ''}`}
                onClick={() => update((record) => (record.traits = {}))}
              >
                {lang === 'en' ? 'None' : '无'}
              </button>
              <button
                type="button"
                className={`chip${trait === 'ambush' ? ' on' : ''}`}
                onClick={() => update((record) => (record.traits = { ambush: true }))}
              >
                <img src={assetUrl(TRAIT_ASSET.ambush)} alt="" />
                {lang === 'en' ? 'Ambush' : '伏击'}
              </button>
              <button
                type="button"
                className={`chip${trait === 'pursuit' ? ' on' : ''}`}
                onClick={() => update((record) => (record.traits = { pursuit: true }))}
              >
                <img src={assetUrl(TRAIT_ASSET.pursuit)} alt="" />
                {lang === 'en' ? 'Pursuit' : '追击'}
              </button>
            </div>
            <p className="hint">
              {lang === 'en' ? 'Ambush and pursuit are mutually exclusive.' : '伏击与追击二选一；都不选即无特性。'}
            </p>
          </fieldset>

          <fieldset ref={edgeSectionRef}>
            <legend>{lang === 'en' ? 'Edges' : '六条边'}</legend>
            <div className="edge-map-wrap">
              <div className="edge-map">
                <svg className="edge-map-hex" viewBox="0 0 604 690" preserveAspectRatio="none" aria-hidden="true">
                  <polygon points="302,4 598,174.5 598,515.5 302,686 6,515.5 6,174.5" />
                </svg>
                {EDGE_IDS.map((index) => {
                  const content = edges[index];
                  const kind = edgeKind(index);
                  const mid = edgeMidpoint(index);
                  const filled = !!(content?.wall || content?.marker);
                  return (
                    <button
                      type="button"
                      key={index}
                      className={[
                        'edge-node',
                        kind ?? '',
                        filled ? 'filled' : 'empty',
                        activeEdge === index ? 'on' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      style={{ left: `${(mid.x / DESIGN.width) * 100}%`, top: `${(mid.y / DESIGN.height) * 100}%` }}
                      title={edgeTitle(index, content)}
                      aria-label={edgeTitle(index, content)}
                      onClick={() => setActiveEdge(index)}
                    >
                      <EdgeThumb edge={index} content={content} lang={lang} />
                    </button>
                  );
                })}
              </div>
              <div className="edge-map-labels">
                <span><i className="edge-key wall" />{lang === 'en' ? 'Lower 4: walls' : '下方四边：墙'}</span>
                <span><i className="edge-key summon" />{lang === 'en' ? 'Upper 2: summon tokens' : '上方两边：召唤标记'}</span>
              </div>
            </div>
            <div className="edge-editor-head">
              <b>{edgeLabelOf(activeEdge, lang)}</b>
              <span className="muted">
                {activeKind === 'wall'
                  ? lang === 'en' ? 'Wall · city / ice / fire / wind' : '墙 · 城墙／冰／火／风'
                  : lang === 'en' ? 'Summon token · blue 1 / green 1 / brown 1' : '召唤标记 · 蓝1／绿1／棕1'}
              </span>
            </div>
            <EdgeOptions edge={activeEdge} value={activeContent} lang={lang} onPick={(patch) => setEdge(activeEdge, patch)} />
            <p className="hint">
              {activeKind === 'wall'
                ? lang === 'en'
                  ? 'Wall art has perspective, so it is only used on the four lower edges.'
                  : '墙面素材带立面透视，放在上方两条边会占掉太多画面，所以只在下方四条边使用。'
                : lang === 'en'
                  ? 'The upper edges only take the three “1” tokens that summon another hex tile.'
                  : '上方两条边只放召唤其他六角格的三个「1」号标记。'}
            </p>
          </fieldset>

          <fieldset>
            <legend>{lang === 'en' ? 'Notes' : '备注'}</legend>
            <label className="field">
              <textarea
                rows={3}
                value={draft.notes ?? ''}
                placeholder={lang === 'en' ? 'Notes for this tile' : '这张板块的备注'}
                onChange={(e) => update((record) => (record.notes = e.target.value))}
              />
            </label>
          </fieldset>
        </div>
      </section>
    </div>
  );
}
