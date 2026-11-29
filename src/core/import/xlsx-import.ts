/** XLSX 导入：读取「敌人」工作表，转成与 CSV 相同的行对象后走同一套白名单校验。 */

import * as XLSX from 'xlsx';
import { importFactTableRows, type ImportResult } from './factTable';

export function importXlsx(data: ArrayBuffer | Uint8Array): ImportResult {
  const wb = XLSX.read(data, { type: 'array' });
  const sheetName = wb.SheetNames.includes('敌人') ? '敌人' : wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];
  if (!sheet) return { records: [], issues: [], warnings: [], total: 0 };
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  const rows = raw.map((row) => {
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(row)) out[String(key).trim()] = String(value ?? '').trim();
    return out;
  });
  return importFactTableRows(rows);
}
