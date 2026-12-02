/**
 * 导入作者现有卡牌：基础行动 60–123、强力行动 124–137（2026-12-01）
 *
 * 数据来源（都是工作区里已有的结构化转录，不是新造数据）：
 * - 基础行动 I 级：`_work/ii_actions/奥德赛基础行动PSD_文本层.txt`（红I/白I/蓝I/绿I 四个 PSD 的文本层转储）
 * - 强力行动 II 级：`_work/ii_actions/II级基础行动_最终表_2026-11-16.csv` + `card_images.md` §1.2 的编号对照
 *
 * 只用现有代码：ActionRecord 类型、actionRecordSchema、renderActionCard。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { actionRecordSchema } from '../src/core/action/schema';
import { renderActionCard } from '../src/core/action/renderer';
import {
  ACTION_BADGE_ASSET,
  ACTION_FRAME_BACK_ASSET,
  ACTION_FRAME_PANEL_ASSET,
  ACTION_ICON_ASSETS,
} from '../src/core/action/template';
import { TIMING_ASSET } from '../src/core/cards/template';
import type { ActionRecord, ActionColorSet, TimingIcon } from '../src/core/action/types';

const ROOT = path.resolve('public/assets');
const OUT = path.resolve('tmp/import');
fs.mkdirSync(OUT, { recursive: true });
const create = (w: number, h: number) => createCanvas(w, h);

const TEXT_DUMP = 'F:/dsh/MK/_归档_2026-11-17/02__work_AI工作区/_work/ii_actions/奥德赛基础行动PSD_文本层.txt';
const ADVANCED_CSV = 'F:/dsh/MK/_归档_2026-11-17/02__work_AI工作区/_work/ii_actions/II级基础行动_最终表_2026-11-16.csv';

const TIMING_MAP: Record<string, TimingIcon> = {
  行动: 'round',
  combat: 'combat',
  'combat 拷贝': 'combat',
  治疗: 'heal',
  infulence: 'influence',
  影响力: 'influence',
  movment: 'movement',
  移动: 'movement',
  special: 'special',
  特殊: 'special',
};

const COLOR_BY_PSD: Record<string, { color: ActionColorSet; base: number }> = {
  红I: { color: 'red', base: 60 },
  白I: { color: 'white', base: 76 },
  蓝I: { color: 'blue', base: 92 },
  绿I: { color: 'green', base: 108 },
};

interface ParsedAction {
  title: string;
  basicText: string;
  powerText: string;
  timings: TimingIcon[];
}

/** 解析 PSD 文本层转储：每个 PSD 的顶层 [GROUP 卡名] 块 = 一张卡 */
function parseActionDump(text: string): Map<string, ParsedAction[]> {
  const result = new Map<string, ParsedAction[]>();
  const lines = text.split(/\r?\n/);
  let psd = '';
  let current: ParsedAction | null = null;
  let list: ParsedAction[] = [];

  const flush = () => {
    if (current && current.title) list.push(current);
    current = null;
  };

  for (const line of lines) {
    const psdMatch = line.match(/^PSD: .*?\\([^\\]+)\.psd$/);
    if (psdMatch) {
      flush();
      if (list.length) result.set(psd, list);
      psd = psdMatch[1];
      list = [];
      continue;
    }
    const groupMatch = line.match(/^\[GROUP ([^\]]+)\]/);
    if (groupMatch) {
      const name = groupMatch[1].trim();
      if (name === '基础行动') {
        flush();
        continue;
      }
      flush();
      current = { title: name, basicText: '', powerText: '', timings: [] };
      continue;
    }
    if (!current) continue;
    const textMatch = line.match(/\[TEXT [^\]]*size=([\d.]+)\] '(.*)'$/);
    if (textMatch) {
      const size = Number(textMatch[1]);
      const value = textMatch[2].replace(/\\r/g, '\n').replace(/'\\''/g, "'").trim();
      if (size > 35) {
        current.title = current.title || value;
      } else if (!current.basicText) {
        current.basicText = value;
      } else if (!current.powerText) {
        current.powerText = value;
      }
      continue;
    }
    const soMatch = line.match(/\[smartobject\] (.+)$/);
    if (soMatch) {
      const icon = TIMING_MAP[soMatch[1].trim().toLowerCase()];
      if (icon && !current.timings.includes(icon)) current.timings.push(icon);
    }
  }
  flush();
  if (list.length) result.set(psd, list);
  return result;
}

const records: ActionRecord[] = [];
const issues: { number: string; title: string; stage: string; detail: string }[] = [];

// ---- 基础行动 60–123
const dump = parseActionDump(fs.readFileSync(TEXT_DUMP, 'utf8'));
for (const [psdName, meta] of Object.entries(COLOR_BY_PSD)) {
  const cards = dump.get(psdName) ?? [];
  if (!cards.length) {
    issues.push({ number: String(meta.base), title: psdName, stage: 'psd', detail: '文本层转储里没有这个 PSD 的卡组' });
    continue;
  }
  cards.forEach((card, index) => {
    const number = String(meta.base + index);
    const record = {
      schemaVersion: 1,
      id: `action-${number}`,
      number,
      tier: 'basic',
      rank: 'I',
      title: card.title,
      colorSet: meta.color,
      basicText: card.basicText,
      powerText: card.powerText,
      timings: card.timings.slice(0, 1),
      badge: { kind: 'none' },
      notes: `来源：${psdName}.psd（组 ${card.title}）`,
    } as unknown as ActionRecord;
    const parsed = actionRecordSchema.safeParse(record);
    if (!parsed.success) {
      issues.push({ number, title: card.title, stage: 'schema', detail: JSON.stringify(parsed.error.issues.slice(0, 2)) });
      return;
    }
    records.push(parsed.data as ActionRecord);
  });
}

// ---- 强力行动 124–137（card_images.md §1.2 的编号对照）
const ADVANCED_MAP: { png: number; name: string; color: string; row: number; colorSet: ActionColorSet }[] = [
  { png: 124, name: '狂怒', color: '绿', row: 1, colorSet: 'green' },
  { png: 125, name: '狂怒', color: '白', row: 4, colorSet: 'white' },
  { png: 126, name: '狂怒', color: '蓝', row: 3, colorSet: 'blue' },
  { png: 127, name: '狂怒', color: '红', row: 2, colorSet: 'red' },
  { png: 128, name: '威胁', color: '红', row: 5, colorSet: 'red' },
  { png: 129, name: '威胁', color: '白', row: 6, colorSet: 'white' },
  { png: 130, name: '随机应变', color: '红绿', row: 8, colorSet: 'red-green' },
  { png: 131, name: '随机应变', color: '红', row: 7, colorSet: 'red' },
  { png: 132, name: '决心', color: '蓝', row: 23, colorSet: 'blue' },
  { png: 133, name: '决心', color: '绿', row: 24, colorSet: 'green' },
  { png: 134, name: '敏捷', color: '白', row: 12, colorSet: 'white' },
  { png: 135, name: '敏捷', color: '绿', row: 9, colorSet: 'green' },
  { png: 136, name: '敏捷', color: '红', row: 10, colorSet: 'red' },
  { png: 137, name: '敏捷', color: '蓝', row: 11, colorSet: 'blue' },
];

const csvLines = fs.readFileSync(ADVANCED_CSV, 'utf8').trim().split(/\r?\n/);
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
const advHeader = parseCsvLine(csvLines[0]);
const advRows = csvLines.slice(1).map((line) => {
  const cells = parseCsvLine(line);
  return Object.fromEntries(advHeader.map((h, i) => [h, (cells[i] ?? '').trim()])) as Record<string, string>;
});

for (const item of ADVANCED_MAP) {
  const row = advRows[item.row - 1];
  if (!row) {
    issues.push({ number: String(item.png), title: item.name, stage: 'csv', detail: `最终表第 ${item.row} 行不存在` });
    continue;
  }
  if ((row['名称'] ?? '') !== item.name) {
    issues.push({
      number: String(item.png),
      title: item.name,
      stage: 'csv',
      detail: `最终表第 ${item.row} 行名称是「${row['名称']}」，与对照表不一致`,
    });
    continue;
  }
  const record = {
    schemaVersion: 1,
    id: `action-${item.png}`,
    number: String(item.png),
    tier: 'advanced',
    rank: 'II',
    title: item.name,
    colorSet: item.colorSet,
    basicText: row['基本效果'] ?? '',
    powerText: row['强力效果'] ?? '',
    timings: [],
    badge: { kind: 'none' },
    notes: `来源：II级基础行动_最终表 第 ${item.row} 行（${item.color}）`,
  } as unknown as ActionRecord;
  const parsed = actionRecordSchema.safeParse(record);
  if (!parsed.success) {
    issues.push({ number: String(item.png), title: item.name, stage: 'schema', detail: JSON.stringify(parsed.error.issues.slice(0, 2)) });
    continue;
  }
  records.push(parsed.data as ActionRecord);
}

// ---- 渲染验证
const map = new Map<string, unknown>();
const assetPaths = [
  ...Object.values(ACTION_FRAME_BACK_ASSET),
  ...Object.values(ACTION_FRAME_PANEL_ASSET),
  ...ACTION_ICON_ASSETS,
  ...Object.values(ACTION_BADGE_ASSET.character),
  ...Object.values(ACTION_BADGE_ASSET.level),
  ...Object.values(TIMING_ASSET),
];
for (const p of assetPaths) map.set(p, await loadImage(path.join(ROOT, p)));
const store = { get: (p: string) => map.get(p) };

const renderFailures: { number: string; title: string; detail: string }[] = [];
const renderWarnings: { number: string; title: string; warnings: string[] }[] = [];
for (const record of records) {
  try {
    const rendered = renderActionCard(record, store as never, create);
    if (rendered.warnings.length) {
      renderWarnings.push({ number: record.number, title: record.title, warnings: rendered.warnings });
    }
  } catch (error) {
    renderFailures.push({ number: record.number, title: record.title, detail: String(error) });
  }
}

fs.writeFileSync(path.join(OUT, 'actions.json'), JSON.stringify(records, null, 2));
fs.writeFileSync(
  path.join(OUT, 'actions-report.json'),
  JSON.stringify({ imported: records.length, basic: records.filter((r) => r.tier === 'basic').length, advanced: records.filter((r) => r.tier === 'advanced').length, issues, renderFailures, renderWarnings }, null, 2),
);

console.log(JSON.stringify({ imported: records.length, basic: records.filter((r) => r.tier === 'basic').length, advanced: records.filter((r) => r.tier === 'advanced').length, issues: issues.length, renderFailures: renderFailures.length, renderWarnings: renderWarnings.length }, null, 2));
