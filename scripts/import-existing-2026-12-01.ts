/**
 * 把作者现有的敌人与卡牌导入成编辑器记录（2026-12-01，分支 import-existing-content）。
 *
 * 原则：
 * - 只用现有代码：敌人走 `importFactTable`，法术/行动等走各自的 schema + renderer；
 * - 不为了某张卡改非通用代码；数据缺口只记录、不猜；
 * - 位置准确度不做要求，重点是「能不能装进现有数据结构并渲染出来」。
 *
 * 用法：
 *   node node_modules/vite-node/vite-node.mjs scripts/import-existing-2026-12-01.ts
 * 产物：
 *   tmp/import/enemies.json / spells.json / report.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { importFactTable } from '../src/core/import/factTable';
import { validateEnemyRecord } from '../src/core/schema';
import { renderDesign } from '../src/core/render-canvas';
import { ICONS } from '../src/core/icons';
import { getBakedAsset } from '../src/core/baked';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { allRenownAssets } from '../src/core/renown';
import { spellRecordSchema } from '../src/core/cards/schema';
import { renderSpellCard } from '../src/core/cards/renderer';
import { SPELL_BACKGROUND_ASSET, TIMING_ASSET } from '../src/core/cards/template';
import type { EnemyRecord } from '../src/core/types';
import type { SpellRecord, SpellColorChoice, TimingIcon } from '../src/core/cards/types';

const ROOT = path.resolve('public/assets');
const OUT = path.resolve('tmp/import');
fs.mkdirSync(OUT, { recursive: true });

const create = (w: number, h: number) => createCanvas(w, h);

/** 简易资产库：按路径读 public/assets（与测试里的做法一致） */
async function makeStore(paths: string[]) {
  const map = new Map<string, unknown>();
  const missing: string[] = [];
  for (const p of [...new Set(paths)]) {
    try {
      map.set(p, await loadImage(path.join(ROOT, p)));
    } catch {
      missing.push(p);
    }
  }
  return { get: (p: string) => map.get(p), missing };
}

// ---------------------------------------------------------------- 敌人

const ENEMY_CSV = 'F:/dsh/MK/奥德赛/MK敌人数据_事实列_2026-11-17.csv';
const enemyCsv = fs.readFileSync(ENEMY_CSV, 'utf8');
const imported = importFactTable(enemyCsv);

const enemyIconAssets = Object.values(ICONS).map((i) => i.asset);
const enemyArt = new Set(imported.records.map((r) => r.art?.assetId).filter((x): x is string => !!x));
const baked: string[] = [];
for (const record of imported.records) {
  try {
    const { vm } = buildEnemyViewModel(record);
    for (const placement of vm.placements) {
      const bakedPath = getBakedAsset(placement.iconId, placement.value);
      if (bakedPath) baked.push(bakedPath);
    }
  } catch {
    /* 视图模型失败不阻塞导入，渲染时会报出来 */
  }
}
const enemyAssets = await makeStore([
  ...enemyIconAssets,
  ...allRenownAssets(),
  ...baked,
  ...enemyArt,
]);

const enemyFailures: { number: string; name: string; stage: string; detail: string }[] = [];
const enemyWarnings: { number: string; name: string; warnings: string[] }[] = [];
for (const record of imported.records) {
  const check = validateEnemyRecord(record);
  if (!check.ok) {
    enemyFailures.push({ number: record.number, name: record.name, stage: 'schema', detail: JSON.stringify(check.errors ?? check) });
    continue;
  }
  try {
    const rendered = renderDesign(record, enemyAssets as never, create);
    if (rendered.warnings.length) {
      enemyWarnings.push({ number: record.number, name: record.name, warnings: rendered.warnings });
    }
  } catch (error) {
    enemyFailures.push({ number: record.number, name: record.name, stage: 'render', detail: String(error) });
  }
}

fs.writeFileSync(path.join(OUT, 'enemies.json'), JSON.stringify(imported.records, null, 2));

// ---------------------------------------------------------------- 法术 1-40

const SPELL_LIST = 'F:/dsh/MK/_归档_2026-11-17/02__work_AI工作区/_work/cards_1_40/卡牌清单_1-40.csv';
const SPELL_PSD = 'F:/dsh/MK/_归档_2026-11-17/02__work_AI工作区/_work/tmp/cards_psd_structured.json';

const listCsv = fs.readFileSync(SPELL_LIST, 'utf8').trim().split(/\r?\n/);
const parseCsvLine = (line: string) => {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
};
const header = parseCsvLine(listCsv[0]);
const rows = listCsv.slice(1).map((line) => {
  const cells = parseCsvLine(line);
  return Object.fromEntries(header.map((h, i) => [h, (cells[i] ?? '').trim()]));
});

type PsdCard = { idx: number; group: string; title_layers: string[]; texts: string[]; icons: string[] };
const psd = JSON.parse(fs.readFileSync(SPELL_PSD, 'utf8')) as Record<string, PsdCard[]>;
const byTitle = new Map<string, PsdCard>();
for (const group of Object.values(psd)) {
  for (const card of group) {
    if (card.title_layers?.length) byTitle.set(card.title_layers[0].replace(/\s+/g, ''), card);
  }
}

const TIMING_MAP: Record<string, TimingIcon> = {
  action: 'round',
  'round': 'round',
  combat: 'combat',
  heal: 'heal',
  infulence: 'influence',
  influence: 'influence',
  movment: 'movement',
  movement: 'movement',
  special: 'special',
};

const COLOR_MAP: Record<string, SpellColorChoice> = {
  红白: 'red-white',
  红绿: 'red-green',
  蓝白: 'blue-white',
  蓝绿: 'blue-green',
};

const spellRecords: SpellRecord[] = [];
const spellIssues: { number: string; title: string; stage: string; detail: string }[] = [];
for (const row of rows) {
  const number = row['编号'];
  const title = row['基本名'];
  const psdCard = byTitle.get(title.replace(/\s+/g, ''));
  if (!psdCard) {
    spellIssues.push({ number, title, stage: 'psd', detail: 'PSD 数据里找不到同名卡' });
    continue;
  }
  const isHoly = row['类型']?.includes('神圣') ?? false;
  const category = isHoly ? 'holy' : 'dual';
  const color = isHoly ? undefined : COLOR_MAP[row['颜色'] ?? ''];
  if (!isHoly && !color) {
    spellIssues.push({ number, title, stage: 'color', detail: `颜色无法映射：${row['颜色']}` });
    continue;
  }
  const timingIcons = (psdCard.icons ?? [])
    .map((name) => TIMING_MAP[name.trim().toLowerCase().split(' ')[0]])
    .filter((x): x is TimingIcon => !!x);
  const record: SpellRecord = {
    schemaVersion: 1,
    id: `spell-${number.padStart(2, '0')}`,
    number: String(number),
    title,
    powerTitle: (row['强力名'] ?? '').trim() || undefined,
    category,
    ...(color ? { color } : {}),
    timings: timingIcons.slice(0, 1),
    powerTimings: timingIcons.slice(1, 2),
    basicText: (psdCard.texts?.[0] ?? '').replace(/\r/g, '\n').trim(),
    powerText: (psdCard.texts?.[1] ?? '').replace(/\r/g, '\n').trim(),
    notes: `来源：${row['卡图'] ?? ''}`,
  };
  const parsed = spellRecordSchema.safeParse(record);
  if (!parsed.success) {
    spellIssues.push({ number, title, stage: 'schema', detail: JSON.stringify(parsed.error.issues.slice(0, 3)) });
    continue;
  }
  spellRecords.push(parsed.data as SpellRecord);
}

const spellAssets = await makeStore([
  ...Object.values(SPELL_BACKGROUND_ASSET),
  ...Object.values(TIMING_ASSET),
]);
const spellFailures: { number: string; title: string; stage: string; detail: string }[] = [];
const spellWarnings: { number: string; title: string; warnings: string[] }[] = [];
for (const record of spellRecords) {
  try {
    const rendered = renderSpellCard(record, create, spellAssets as never);
    if (rendered.warnings.length) {
      spellWarnings.push({ number: record.number, title: record.title, warnings: rendered.warnings });
    }
  } catch (error) {
    spellFailures.push({ number: record.number, title: record.title, stage: 'render', detail: String(error) });
  }
}
fs.writeFileSync(path.join(OUT, 'spells.json'), JSON.stringify(spellRecords, null, 2));

// ---------------------------------------------------------------- 报告

const report = {
  generatedAt: new Date().toISOString(),
  enemies: {
    source: ENEMY_CSV,
    totalRows: imported.total,
    imported: imported.records.length,
    dropped: imported.total - imported.records.length,
    importIssues: imported.issues,
    importWarnings: imported.warnings,
    schemaFailures: enemyFailures,
    renderWarnings: enemyWarnings,
    missingAssets: enemyAssets.missing,
  },
  spells: {
    source: `${SPELL_LIST} + ${SPELL_PSD}`,
    totalRows: rows.length,
    imported: spellRecords.length,
    issues: spellIssues,
    renderFailures: spellFailures,
    renderWarnings: spellWarnings,
    missingAssets: spellAssets.missing,
  },
};
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));

console.log(
  JSON.stringify(
    {
      enemies: {
        total: imported.total,
        imported: imported.records.length,
        dropped: imported.total - imported.records.length,
        issues: imported.issues.length,
        renderWarnings: enemyWarnings.length,
        renderFailures: enemyFailures.length,
      },
      spells: {
        total: rows.length,
        imported: spellRecords.length,
        issues: spellIssues.length,
        renderWarnings: spellWarnings.length,
        renderFailures: spellFailures.length,
      },
    },
    null,
    2,
  ),
);
