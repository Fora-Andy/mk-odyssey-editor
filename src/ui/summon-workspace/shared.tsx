import { assetUrl } from '../../core/assets';
import { SUMMON_TILE_SAMPLES } from '../../data/summon-tiles';
import {
  normalizeSummonColor,
  type EdgeContent,
  type SummonTileRecord,
} from '../../core/summon/types';
import {
  MARKER_ASSET,
  MARKER_LABEL,
  SUMMON_MARKER_IDS,
  TERRAIN_LABEL,
  WALL_IDS,
  WALL_LABEL,
  cityWallPlacement,
  edgeKind,
  elementWallPlacement,
  type MarkerId,
  type SummonMarkerId,
  type TerrainId,
  type WallId,
} from '../../core/summon/elements';
import { migrateEdges } from '../../core/summon/edge-rules';
import type { Lang } from '../i18n';

export const STORAGE_KEY = 'mk-odyssey-card-generator/summon-tiles-v2';

export const TERRAINS = Object.keys(TERRAIN_LABEL) as TerrainId[];
export const EDGE_NAMES = {
  zh: ['右', '右下', '左下', '左', '左上', '右上'],
  en: ['Right', 'Lower-right', 'Lower-left', 'Left', 'Upper-left', 'Upper-right'],
};
/** 热区 / 小地图里放得下的短名 */
const EDGE_SHORT = {
  zh: ['右', '右下', '左下', '左', '左上', '右上'],
  en: ['R', 'LR', 'LL', 'L', 'UL', 'UR'],
};

export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function loadRecords(): SummonTileRecord[] {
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

export function newRecord(index: number): SummonTileRecord {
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

export function edgeLabelOf(edge: number, lang: Lang): string {
  return (lang === 'en' ? EDGE_NAMES.en : EDGE_NAMES.zh)[edge] ?? String(edge);
}

/** 某条边、某种墙对应的作者 PSD 素材（弹层缩略图与图例共用） */
export function wallAssetFor(edge: number, id: WallId): string | undefined {
  return id === 'wall' ? cityWallPlacement(edge)?.asset : elementWallPlacement(id, edge)?.asset;
}

export function markerAssetFor(id: string): string | undefined {
  return MARKER_ASSET[id as MarkerId];
}

export function edgeTitle(index: number, content: EdgeContent | null | undefined, lang: Lang): string {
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
}

/** 画布热区 / 小地图节点共用的缩略内容：空边显示边名，已放置显示素材缩略图。 */
export function EdgeThumb({ edge, content, lang }: { edge: number; content?: EdgeContent | null; lang: Lang }) {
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
export function EdgeOptions({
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
