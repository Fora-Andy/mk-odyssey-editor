import { ACTION_HEROES } from '../../core/action/template';
import type { ActionRecord } from '../../core/action/types';
import { ACTION_SAMPLES } from '../../data/actions';

export const STORAGE_KEY = 'mk-odyssey-card-generator/actions-v1';
export const ART_PREFIX = 'action-art:';

export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function loadRecords(): ActionRecord[] {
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
export function normalizeActionRecord(record: ActionRecord): ActionRecord {
  const legacy = record.badge as { kind?: string; hero?: string } | undefined;
  if (legacy?.kind === 'hero' && legacy.hero) {
    record.badge = { kind: 'character', character: legacy.hero as never };
  }
  return record;
}

/** 支持 ?record=A02 深链，便于验收截图；缺省选第一条。 */
export function preferredRecord(records: ActionRecord[]): ActionRecord {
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

export function initialDraft(records: ActionRecord[]): ActionRecord {
  const draft = clone(preferredRecord(records));
  const badge = badgeFromQuery();
  if (badge) draft.badge = badge;
  return draft;
}
