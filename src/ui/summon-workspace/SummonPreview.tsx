import type { RefObject } from 'react';
import { DESIGN, HEX_SIZE, edgeMidpoint } from '../../core/summon/renderer';
import type { SummonTileRecord } from '../../core/summon/types';
import { SUMMON_MM, SUMMON_PAGE } from '../../core/summon/template';
import { EDGE_IDS, edgeKind } from '../../core/summon/elements';
import type { Lang } from '../i18n';
import { EdgeThumb, edgeTitle } from './shared';

interface Props {
  draft: SummonTileRecord;
  lang: Lang;
  previewRef: RefObject<HTMLCanvasElement>;
  activeEdge: number;
  onPickEdge: (edge: number) => void;
  busy: boolean;
  showGuides: boolean;
  onShowGuidesChange: (show: boolean) => void;
  onExportTile: (mode: 'page' | 'cut') => void;
  onExportPsd: () => void;
  onExportBatch: () => void;
  message: string;
}

export default function SummonPreview({
  draft,
  lang,
  previewRef,
  activeEdge,
  onPickEdge,
  busy,
  showGuides,
  onShowGuidesChange,
  onExportTile,
  onExportPsd,
  onExportBatch,
  message,
}: Props) {
  const edges = draft.edges ?? [];
  return (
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
                  title={edgeTitle(index, content, lang)}
                  aria-label={edgeTitle(index, content, lang)}
                  onClick={() => onPickEdge(index)}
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
        <button disabled={busy} onClick={() => onExportTile('page')}>
          {lang === 'en' ? `Export page ${SUMMON_PAGE.width}×${SUMMON_PAGE.height}` : `导出版面 ${SUMMON_PAGE.width}×${SUMMON_PAGE.height}`}
        </button>
        <button disabled={busy} onClick={() => onExportTile('cut')}>
          {lang === 'en' ? 'Cut crop' : '裁切对照'}
        </button>
        <button disabled={busy} onClick={onExportPsd}>
          {lang === 'en' ? 'Export layered PSD' : '导出分层 PSD'}
        </button>
        <button disabled={busy} onClick={onExportBatch}>
          {lang === 'en' ? 'Batch ZIP' : '批量 ZIP'}
        </button>
        <label className="check">
          <input type="checkbox" checked={showGuides} onChange={(e) => onShowGuidesChange(e.target.checked)} />
          {lang === 'en' ? 'Guides (bleed + trim)' : '参考线（出血＋裁切）'}
        </label>
        <span className="spacer" />
        {message && <span className="message">{message}</span>}
      </div>
    </main>
  );
}
