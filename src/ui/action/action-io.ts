import type { ActionRecord } from '../../core/action/types';
import { downloadText } from '../../core/download';
import {
  applyCardTable,
  exportCardTableCsv,
  parseCardTableText,
  parseCardTableXlsx,
} from '../../core/import/card-table';
import type { CardTableIssue } from '../../core/import/card-table';
import type { Lang } from '../i18n';
import { normalizeActionRecord } from './action-records';

/** 解析行动卡项目 JSON；空列表/非数组视为无效项目。 */
export function parseActionProject(text: string): ActionRecord[] {
  const parsed = JSON.parse(text) as ActionRecord[];
  if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('empty');
  return parsed.map(normalizeActionRecord);
}

export function downloadActionProject(records: ActionRecord[]): void {
  downloadText(JSON.stringify(records, null, 2), 'odyssey-actions-project.json', 'application/json');
}

export function downloadActionTable(records: ActionRecord[], lang: Lang): void {
  const csv = exportCardTableCsv('action', records, lang);
  downloadText(csv, `odyssey-action-table-${lang}.csv`, 'text/csv');
}

export interface ActionTableImportResult {
  records: ActionRecord[];
  created: number;
  updated: number;
  issues: CardTableIssue[];
  firstTouched?: ActionRecord;
}

/** 读 CSV/XLSX 表格并合并到现有记录；返回合并结果与第一条命中的记录。 */
export async function importActionTable(file: File, records: ActionRecord[]): Promise<ActionTableImportResult> {
  const parsed = /\.(xlsx|xls)$/i.test(file.name)
    ? await parseCardTableXlsx('action', await file.arrayBuffer())
    : parseCardTableText('action', await file.text());
  const applied = applyCardTable('action', parsed.rows, records);
  const nextRecords = applied.records as ActionRecord[];
  const firstTouched = nextRecords.find((record) =>
    parsed.rows.some((row) => row.number === String((record as { number: string }).number)),
  );
  return {
    records: nextRecords,
    created: applied.created,
    updated: applied.updated,
    issues: applied.issues,
    firstTouched,
  };
}
