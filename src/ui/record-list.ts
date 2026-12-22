/** 记录列表的删除、复制插入与连续编号辅助。 */

export interface RemoveRecordResult<T> {
  records: T[];
  next: T | undefined;
}

export function removeRecordById<T extends { id: string }>(
  records: readonly T[],
  id: string,
): RemoveRecordResult<T> {
  const index = records.findIndex((record) => record.id === id);
  if (index < 0) return { records: [...records], next: undefined };
  const nextRecords = records.filter((record) => record.id !== id);
  const nextIndex = Math.min(index, nextRecords.length - 1);
  return { records: nextRecords, next: nextRecords[nextIndex] };
}

/** 从现有编号推断“前缀 + 数字”的格式，例如 A01 → { prefix: 'A', width: 2, start: 1 }。 */
export interface RecordNumberFormat {
  prefix: string;
  width: number;
  start: number;
}

export function readRecordNumberFormat(records: readonly { number: string }[]): RecordNumberFormat | undefined {
  for (const record of records) {
    const value = String(record.number ?? '').trim();
    const match = /^(\D*)(\d+)/.exec(value);
    if (!match) continue;
    return {
      prefix: match[1],
      width: match[2].length,
      start: Number(match[2]),
    };
  }
  return undefined;
}

/** 按给定格式把整个列表重新编号为连续序列，保留第一张卡编号的起点、前缀与补零宽度。 */
export function applyRecordNumberFormat<T extends { number: string }>(
  records: readonly T[],
  format: RecordNumberFormat | undefined,
): T[] {
  if (!format) return [...records];
  return records.map((record, index) => ({
    ...record,
    number: `${format.prefix}${String(format.start + index).padStart(format.width, '0')}`,
  }));
}

/** 删除一条记录，并把剩余列表重新连续编号；返回接替选中的相邻记录。 */
export function deleteRecordAndRenumber<T extends { id: string; number: string }>(
  records: readonly T[],
  id: string,
): { records: T[]; next: T | undefined } {
  if (!records.some((record) => record.id === id)) {
    return { records: [...records], next: undefined };
  }
  const format = readRecordNumberFormat(records);
  const removed = removeRecordById(records, id);
  const renumbered = applyRecordNumberFormat(removed.records, format);
  const next = removed.next ? renumbered.find((record) => record.id === removed.next?.id) : undefined;
  return { records: renumbered, next };
}

/** 在当前记录后面插入副本，并把列表重新连续编号。 */
export function insertCopyBelow<T extends { id: string; number: string }>(
  records: readonly T[],
  afterId: string,
  copy: T,
): { records: T[]; copy: T } {
  const format = readRecordNumberFormat(records);
  const index = records.findIndex((record) => record.id === afterId);
  const inserted =
    index < 0
      ? [...records, copy]
      : [...records.slice(0, index + 1), copy, ...records.slice(index + 1)];
  const renumbered = applyRecordNumberFormat(inserted, format);
  return {
    records: renumbered,
    copy: renumbered.find((record) => record.id === copy.id) ?? copy,
  };
}
