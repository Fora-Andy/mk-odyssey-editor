/** WP4：overrides 迁移审计——列出未命中/冗余的覆盖键，以及保留的卡片专属例外。 */

import fs from 'node:fs';
import path from 'node:path';
import { importFactTable } from '../src/core/import/factTable';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';

const csvPath = process.argv[2];
if (!csvPath) {
  console.error('usage: vite-node scripts/audit-overrides.ts <csv>');
  process.exit(1);
}

const result = importFactTable(fs.readFileSync(csvPath, 'utf8'));
const rows: {
  number: string;
  id: string;
  name: string;
  overrideKeys: number;
  missing: string[];
  generated: number;
}[] = [];

for (const record of result.records) {
  const overrideKeys = record.overrides?.map((o) => o.key) ?? [];
  const { vm } = buildEnemyViewModel(record);
  const keys = new Set(vm.placements.map((p) => p.key));
  const missing = overrideKeys.filter((k) => !keys.has(k));
  rows.push({
    number: record.number,
    id: record.id,
    name: record.name,
    overrideKeys: overrideKeys.length,
    missing,
    generated: keys.size,
  });
}

const withMissing = rows.filter((r) => r.missing.length > 0);
const outDir = path.resolve('tests/output');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'overrides-audit.json'), JSON.stringify({ rows, withMissing }, null, 2));

console.log(`records: ${rows.length}, cards with overrides: ${rows.filter((r) => r.overrideKeys > 0).length}`);
console.log(`cards with missing override keys: ${withMissing.length}`);
for (const row of withMissing.slice(0, 30)) {
  console.log(`  ${row.number} ${row.name}: ${row.missing.join(', ')}`);
}

