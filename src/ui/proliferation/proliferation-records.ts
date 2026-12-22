import type { ProliferationRecord } from '../../core/proliferation/types';
import { PROLIFERATION_SAMPLES } from '../../data/proliferation';

export const STORAGE_KEY = 'mk-odyssey-card-generator/proliferation-v1';
export const ART_PREFIX = 'proliferation-art:';

export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function loadRecords(): ProliferationRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProliferationRecord[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    /* ignore */
  }
  return PROLIFERATION_SAMPLES.map(clone);
}

/** 支持 ?record=P01 深链，便于验收截图；缺省选第一条。 */
export function preferredRecord(records: ProliferationRecord[]): ProliferationRecord {
  if (typeof window !== 'undefined') {
    const wanted = new URLSearchParams(window.location.search).get('record');
    const found = wanted ? records.find((record) => record.number === wanted) : undefined;
    if (found) return found;
  }
  return records[0];
}
