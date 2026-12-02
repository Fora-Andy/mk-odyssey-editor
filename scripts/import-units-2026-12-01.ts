/**
 * 导入作者现有部队卡（2026-12-01）
 *
 * 数据来源：`_归档_2026-11-17/03_转录内容_衍生分析/10_价值体系重建/_部队/部队定价表.csv`
 * （30 支部队：名称/稀有度/招募费用/等级/护甲/能力1–4 文本）
 *
 * 只用现有代码：UnitRecord 类型、unitRecordSchema、renderUnitCard。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { unitRecordSchema } from '../src/core/cards/schema';
import { renderUnitCard } from '../src/core/cards/renderer';
import { LEVEL_BADGE_ASSET } from '../src/core/cards/template';
import type { UnitRecord } from '../src/core/cards/types';

const ROOT = path.resolve('public/assets');
const OUT = path.resolve('tmp/import');
fs.mkdirSync(OUT, { recursive: true });
const create = (w: number, h: number) => createCanvas(w, h);

const CSV = 'F:/dsh/MK/_归档_2026-11-17/03_转录内容_衍生分析/10_价值体系重建/_部队/部队定价表.csv';

const parseCsv = (text: string): Record<string, string>[] => {
  const lines: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else quoted = !quoted;
    } else if (ch === ',' && !quoted) {
      row.push(cur);
      cur = '';
    } else if ((ch === '\n' || ch === '\r') && !quoted) {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cur);
      cur = '';
      lines.push(row);
      row = [];
    } else cur += ch;
  }
  if (cur || row.length) {
    row.push(cur);
    lines.push(row);
  }
  const header = lines[0].map((h) => h.replace(/^\uFEFF/, '').trim());
  return lines.slice(1).filter((cells) => cells.some((c) => c.trim())).map((cells) => Object.fromEntries(header.map((h, i) => [h, (cells[i] ?? '').trim()])));
};

const rows = parseCsv(fs.readFileSync(CSV, 'utf8'));
const records: UnitRecord[] = [];
const issues: { number: string; title: string; stage: string; detail: string }[] = [];

rows.forEach((row, index) => {
  const title = row['名称'];
  const number = row['序号'] ?? String(index + 1);
  if (!title) return;
  const rare = row['稀有度'] ?? '';
  const tier = rare.includes('高级') ? 'advanced' : 'basic';
  const cost = Number(row['招募费用']);
  const level = Number(row['等级']);
  const defence = Number(row['护甲']);
  const abilities = [row['能力1'], row['能力2'], row['能力3'], row['能力4']].filter((x) => x && x !== '');
  const bodyText = abilities.join('\n\n');
  const record = {
    schemaVersion: 1,
    id: `unit-${String(Number(number)).padStart(2, '0')}`,
    number: String(number),
    title,
    tier,
    cost: Number.isFinite(cost) ? cost : 0,
    level: (Number.isFinite(level) ? level : 1) as 1 | 2 | 3 | 4 | 5,
    defence: Number.isFinite(defence) ? defence : 0,
    bodyText,
    notes: `来源：部队定价表 第 ${index + 2} 行；招募地点 ${row['招募地点'] ?? ''}`,
  } as unknown as UnitRecord;
  const parsed = unitRecordSchema.safeParse(record);
  if (!parsed.success) {
    issues.push({ number, title, stage: 'schema', detail: JSON.stringify(parsed.error.issues.slice(0, 2)) });
    return;
  }
  records.push(parsed.data as UnitRecord);
});

const map = new Map<string, unknown>();
for (const p of Object.values(LEVEL_BADGE_ASSET)) map.set(p, await loadImage(path.join(ROOT, p)));
const store = { get: (p: string) => map.get(p) };
const renderFailures: { number: string; title: string; detail: string }[] = [];
const renderWarnings: { number: string; title: string; warnings: string[] }[] = [];
for (const record of records) {
  try {
    const rendered = renderUnitCard(record, create, store as never);
    if (rendered.warnings.length) renderWarnings.push({ number: record.number, title: record.title, warnings: rendered.warnings });
  } catch (error) {
    renderFailures.push({ number: record.number, title: record.title, detail: String(error) });
  }
}

fs.writeFileSync(path.join(OUT, 'units.json'), JSON.stringify(records, null, 2));
fs.writeFileSync(path.join(OUT, 'units-report.json'), JSON.stringify({ imported: records.length, issues, renderFailures, renderWarnings }, null, 2));
console.log(JSON.stringify({ imported: records.length, basic: records.filter((r) => r.tier === 'basic').length, advanced: records.filter((r) => r.tier === 'advanced').length, issues: issues.length, renderFailures: renderFailures.length, renderWarnings: renderWarnings.length }, null, 2));
