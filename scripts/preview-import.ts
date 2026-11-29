/**
 * 预览旧表导入结果（不写文件）。
 * 用法：npx vite-node scripts/preview-import.ts <fact.csv>
 */
import fs from 'node:fs';
import { importFactTable } from '../src/core/import/factTable';

const file = process.argv[2];
if (!file) {
  console.error('用法：npx vite-node scripts/preview-import.ts <fact.csv>');
  process.exit(1);
}
const result = importFactTable(fs.readFileSync(file, 'utf8'));
console.log('总行数', result.total, '可导入', result.records.length, '需人工整理', result.issues.length, '警告', result.warnings.length);

const byField = new Map<string, number>();
for (const i of result.issues) byField.set(i.field, (byField.get(i.field) ?? 0) + 1);
console.log('\n需人工整理按字段：');
for (const [field, n] of [...byField.entries()].sort((a, b) => b[1] - a[1])) console.log(' ', field, n);

console.log('\n需人工整理明细（前 40 条）：');
for (const i of result.issues.slice(0, 40)) {
  console.log(`  行${i.row} ${i.number}${i.name} [${i.field}] ${i.value} → ${i.message}`);
}

const warnByIcon = new Map<string, number>();
for (const w of result.warnings) {
  const key = w.value;
  warnByIcon.set(key, (warnByIcon.get(key) ?? 0) + 1);
}
console.log('\n缺图标（按 id）：');
for (const [id, n] of [...warnByIcon.entries()].sort((a, b) => b[1] - a[1])) console.log(' ', id, n);
