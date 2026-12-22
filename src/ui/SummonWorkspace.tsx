/** 召唤板块工作台：地形 / 地点 / 特性 / 六条边，统一使用编辑器的深色＋金色控件，不用原生下拉框。 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { ImageAssetStore } from '../core/assets';
import { loadWebFonts, setFontLang } from '../core/fonts';
import { SUMMON_TILE_SAMPLES } from '../data/summon-tiles';
import { DESIGN, renderSummonExport, renderSummonPreview } from '../core/summon/renderer';
import { normalizeSummonColor, type SummonTileRecord } from '../core/summon/types';
import { SUMMON_HEX, SUMMON_PAGE } from '../core/summon/template';
import {
  CITY_WALL_ASSETS,
  ELEMENT_WALL_ASSETS,
  LOCATION_IDS,
  MARKER_ASSET,
  TERRAIN_ASSET,
  TRAIT_ASSET,
  edgeKind,
  locationAsset,
  type SummonMarkerId,
  type WallId,
} from '../core/summon/elements';
import { migrateEdges } from '../core/summon/edge-rules';
import { canvasToJpegDataUrl } from '../core/export-jpeg';
import { numberedJpgName } from '../core/export-pair';
import { locationPlacementAsset } from '../core/summon/location-layout';
import {
  SUMMON_PSD_MIME,
  buildSummonPsd,
  summonPsdFileName,
  writeSummonPsd,
} from '../core/summon/export-psd';
import { PAGE, SUMMON_TEMPLATE_PAGE_ASSET } from '../core/summon/page';
import { downloadBlob } from '../core/download';
import JSZip from 'jszip';
import type { Lang } from './i18n';
import SummonPreview from './summon-workspace/SummonPreview';
import SummonProperties from './summon-workspace/SummonProperties';
import SummonSidebar from './summon-workspace/SummonSidebar';
import { useDraftHistory } from './editor-history';
import { useEditorShortcuts } from './editor-shortcuts';
import { deleteRecordAndRenumber, insertCopyBelow } from './record-list';
import { STORAGE_KEY, clone, loadRecords, newRecord } from './summon-workspace/shared';

interface Props {
  lang: Lang;
  t: (key: string) => string;
}

export default function SummonWorkspace({ lang, t }: Props) {
  const [records, setRecords] = useState<SummonTileRecord[]>(loadRecords);
  const { draft, update, replaceDraft, undo, redo } = useDraftHistory<SummonTileRecord>(
    () => records[0],
    clone,
  );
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
    canSave: Boolean(draft.number),
  });

  const create = () => {
    const next = newRecord(records.length + 1);
    setRecords((previous) => [...previous, next]);
    replaceDraft(next);
    setMessage('');
  };

  const duplicateRecord = () => {
    const copy = clone(draft);
    copy.id = `summon-${Date.now()}-copy`;
    const result = insertCopyBelow(records, draft.id, copy);
    setRecords(result.records);
    replaceDraft(result.copy);
    setMessage(lang === 'en' ? 'Duplicated' : '已复制');
  };

  const deleteRecord = () => {
    if (records.length <= 1) return;
    const result = deleteRecordAndRenumber(records, draft.id);
    if (!result.next) return;
    setRecords(result.records);
    replaceDraft(result.next);
    setMessage(lang === 'en' ? 'Deleted' : '已删除');
  };

  const selectRecord = (id: string) => {
    const found = records.find((record) => record.id === id);
    if (!found) return;
    replaceDraft(found);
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

  const resetSamples = () => {
    const samples = SUMMON_TILE_SAMPLES.map((record) =>
      clone({ ...record, color: normalizeSummonColor(record.color), edges: migrateEdges(record.edges) }),
    );
    setRecords(samples);
    replaceDraft(samples[0]);
    setMessage(lang === 'en' ? 'Samples restored' : '已恢复示例');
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
          `${lang === 'en' ? 'Tiles' : '板块'}/${numberedJpgName(index)}`,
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

  return (
    <div className="workspace">
      <SummonSidebar
        records={records}
        draftId={draft.id}
        lang={lang}
        onCreate={create}
        onSelect={selectRecord}
        onResetSamples={resetSamples}
      />
      <SummonPreview
        draft={draft}
        lang={lang}
        previewRef={previewRef}
        activeEdge={activeEdge}
        onPickEdge={pickEdge}
        busy={busy}
        showGuides={showGuides}
        onShowGuidesChange={setShowGuides}
        onExportTile={(mode) => void exportTile(mode)}
        onExportPsd={() => void exportLayeredPsd()}
        onExportBatch={() => void exportBatch()}
        message={message}
      />
      <SummonProperties
        draft={draft}
        lang={lang}
        t={t}
        update={update}
        onSave={save}
        onDuplicate={duplicateRecord}
        onDelete={deleteRecord}
        deleteDisabled={records.length <= 1}
        activeEdge={activeEdge}
        onSelectEdge={setActiveEdge}
        edgeSectionRef={edgeSectionRef}
        locationPickerOpen={locationPickerOpen}
        onToggleLocationPicker={() => setLocationPickerOpen((open) => !open)}
        onPickEdgeContent={(patch) => setEdge(activeEdge, patch)}
      />
    </div>
  );
}
