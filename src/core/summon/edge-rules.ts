/**
 * 召唤板块的「边内容」规则与旧记录迁移。
 *
 * 作者 2026-12-04 规则：
 *  - 下方四条边（右／右下／左下／左）只能放墙：城墙、冰墙、火墙、风墙。
 *  - 上方两条边（左上／右上）只能放召唤标记：蓝1、绿1、棕1。
 *  - 同一个边上不允许同时出现墙和标记；渲染器也按同一套规则判定并警告。
 *
 * 旧记录（墙 + 标记混放、上方边放过墙、0 号标记）在载入时迁移：
 *  - 下方边上的合法召唤标记尽量搬到同侧上方边（右侧 → 右上，左侧 → 左上）；
 *  - 上方边上的墙、0 号标记、以及搬不动的标记丢弃。
 */
import {
  EDGE_IDS,
  SUMMON_EDGES,
  edgeKind,
  isSummonMarkerId,
  normalizeWallId,
  type SummonMarkerId,
} from './elements';
import type { EdgeContent } from './types';

/** 只保留某条边规则允许的内容；不合法返回 null。 */
export function sanitizeEdge(edge: number, content: EdgeContent | null | undefined): EdgeContent | null {
  if (!content) return null;
  const kind = edgeKind(edge);
  if (kind === 'wall') {
    const wall = content.wall ? normalizeWallId(content.wall) : undefined;
    return wall ? { wall } : null;
  }
  if (kind === 'summon') {
    return isSummonMarkerId(content.marker) ? { marker: content.marker } : null;
  }
  return null;
}

/** 六条边按规则清洗；长度固定为 6。 */
export function sanitizeEdges(edges: (EdgeContent | null)[] | undefined): (EdgeContent | null)[] {
  return EDGE_IDS.map((edge) => sanitizeEdge(edge, edges?.[edge] ?? null));
}

/** 旧记录迁移：规则内直接保留，规则外的召唤标记尽量挪到同侧上方边。 */
export function migrateEdges(edges: (EdgeContent | null)[] | undefined): (EdgeContent | null)[] {
  const next: (EdgeContent | null)[] = EDGE_IDS.map((edge) => sanitizeEdge(edge, edges?.[edge] ?? null));
  const pending: { marker: SummonMarkerId; from: number }[] = [];
  for (const edge of EDGE_IDS) {
    const marker = edges?.[edge]?.marker;
    if (edgeKind(edge) === 'wall' && isSummonMarkerId(marker)) pending.push({ marker, from: edge });
  }
  for (const { marker, from } of pending) {
    // 右半边两条下方边 → 右上；左半边两条下方边 → 左上。
    const target = from <= 1 ? SUMMON_EDGES[1] : SUMMON_EDGES[0];
    if (!next[target]) next[target] = { marker };
  }
  return next;
}
