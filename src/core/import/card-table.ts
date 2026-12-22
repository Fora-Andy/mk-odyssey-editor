/**
 * 2026-12-14 卡牌表格导入 / 导出（行动 / 法术 / 神器 / 部队 / 增生）。
 *
 * - **表头双语**：导出时按当前界面语言出中文或英文表头；导入时两种表头都认。
 * - **取值双语**：枚举值（颜色、时机、类型…）导出成当前语言的文字，导入时中英文都认，
 *   也认内部 id（例如 `green` / `combat`）。
 * - 导出为 CSV（UTF-8 BOM，Excel 直接打开不乱码）；导入支持 CSV / XLSX。
 * - 与敌人事实表不同：这里只覆盖「可在表格里安全编辑」的字段；
 *   插画 / 卡面小图标 / 高亮区间 / 等级角标等复杂结构仍留在编辑器里改。
 */
import { parseCsv, parseCsvTable } from './csv';
import { UNIT_ACTION_LABEL, UNIT_RECRUIT_LABEL } from '../cards/template';
import {
  PROLIFERATION_COLOR_LABEL,
  PROLIFERATION_PUNISHMENT_LABEL,
  PROLIFERATION_REWARD_LABEL,
} from '../proliferation/template';

export type CardTableKind = 'action' | 'spell' | 'artifact' | 'unit' | 'proliferation';
type TableLang = 'zh' | 'en';
type TableRow = Record<string, string>;

/** 列定义：key 是内部字段名，zh/en 是表头文字 */
interface TableColumn {
  key: string;
  zh: string;
  en: string;
}

/** 双语的枚举字典（import 时 zh / en / 内部 id 都认） */
type Dict = Record<string, { zh: string; en: string }>;

function pick(value: string, dict: Dict): string | undefined {
  const v = value.trim();
  if (!v) return undefined;
  for (const [id, label] of Object.entries(dict)) {
    if (id === v || label.zh === v || label.en === v) return id;
  }
  // 不区分大小写再试一次（英文表头常见）
  const lower = v.toLowerCase();
  for (const [id, label] of Object.entries(dict)) {
    if (id.toLowerCase() === lower || label.en.toLowerCase() === lower) return id;
  }
  return undefined;
}

const TIER_DICT: Dict = {
  basic: { zh: '基础', en: 'Basic' },
  advanced: { zh: '高级', en: 'Advanced' },
};
/** 部队两档官方口径：普通部队 / 精英部队（Regular / Elite）。内部仍使用 basic/advanced。 */
const UNIT_TIER_DICT: Dict = {
  basic: { zh: '普通', en: 'Regular' },
  advanced: { zh: '精英', en: 'Elite' },
};

/** 部队类型导入：认官方新词、内部 id，也兼容旧表的 基础/高级、基本、Basic/Advanced。 */
function pickUnitTier(value: string): string | undefined {
  const short = value.trim().replace(/部队$/, '').replace(/\s+Unit$/i, '');
  return pick(short, UNIT_TIER_DICT) ?? pick(short, TIER_DICT) ?? (short === '基本' ? 'basic' : undefined);
}
/** 行动卡等级：无 / I / II（I、II 使用与部队一致的等级徽标）。 */
const ACTION_RANK_DICT: Dict = {
  none: { zh: '无', en: 'None' },
  I: { zh: 'I', en: 'I' },
  II: { zh: 'II', en: 'II' },
};
const COLOR_DICT: Dict = {
  red: { zh: '红', en: 'Red' },
  green: { zh: '绿', en: 'Green' },
  blue: { zh: '蓝', en: 'Blue' },
  white: { zh: '白', en: 'White' },
};
const COLOR_SET_DICT: Dict = {
  green: { zh: '绿', en: 'Green' },
  blue: { zh: '蓝', en: 'Blue' },
  white: { zh: '白', en: 'White' },
  red: { zh: '红', en: 'Red' },
  'blue-green': { zh: '蓝绿', en: 'Blue-Green' },
  'blue-white': { zh: '蓝白', en: 'Blue-White' },
  'red-white': { zh: '红白', en: 'Red-White' },
  'red-green': { zh: '红绿', en: 'Red-Green' },
};
const TIMING_DICT: Dict = {
  round: { zh: '回合行动', en: 'Round Action' },
  combat: { zh: '战斗', en: 'Combat' },
  heal: { zh: '治疗', en: 'Heal' },
  influence: { zh: '影响力', en: 'Influence' },
  movement: { zh: '移动力', en: 'Movement' },
  special: { zh: '特殊', en: 'Special' },
};
const CATEGORY_DICT: Dict = {
  night: { zh: '黑夜法术', en: 'Night' },
  dual: { zh: '双色法术', en: 'Dual' },
  holy: { zh: '神圣法术', en: 'Holy' },
};
const EFFECT_MODE_DICT: Dict = {
  dual: { zh: '双效果', en: 'Dual' },
  single: { zh: '单效果', en: 'Single' },
};
/** 布尔列：中英文「是/否」、Yes/No 和 true/false 都认。 */
const YES_NO_DICT: Dict = {
  true: { zh: '是', en: 'Yes' },
  false: { zh: '否', en: 'No' },
};
const MAGIC_DICT: Dict = {
  red: { zh: '红', en: 'Red' },
  white: { zh: '白', en: 'White' },
  green: { zh: '绿', en: 'Green' },
  blue: { zh: '蓝', en: 'Blue' },
  gold: { zh: '金', en: 'Gold' },
  black: { zh: '黑', en: 'Black' },
};
const STATUS_DICT: Dict = {
  'cannot-recruit': { zh: '无法特殊招募', en: 'Cannot special recruit' },
  x2: { zh: 'x2', en: 'x2' },
  'plus-minus': { zh: '+-', en: '+-' },
  'mana-recruit-red': { zh: '魔力招募（红）', en: 'Mana Recruit (Red)' },
  'mana-recruit-white': { zh: '魔力招募（白）', en: 'Mana Recruit (White)' },
  'mana-recruit-green': { zh: '魔力招募（绿）', en: 'Mana Recruit (Green)' },
  'mana-recruit-blue': { zh: '魔力招募（蓝）', en: 'Mana Recruit (Blue)' },
  'mana-recruit-gold': { zh: '魔力招募（金）', en: 'Mana Recruit (Gold)' },
  'mana-recruit-black': { zh: '魔力招募（黑）', en: 'Mana Recruit (Black)' },
  'mana-recruit-all': { zh: '魔力招募（全魔力）', en: 'Mana Recruit (All Mana)' },
};
const ACTION_DICT: Dict = Object.fromEntries(
  Object.entries(UNIT_ACTION_LABEL).map(([id, label]) => [id, { zh: label.zh, en: label.en }]),
);
const RECRUIT_DICT: Dict = Object.fromEntries(
  Object.entries(UNIT_RECRUIT_LABEL).map(([id, label]) => [id, { zh: label.zh, en: label.en }]),
);
const PROLIFERATION_COLOR_DICT: Dict = PROLIFERATION_COLOR_LABEL;
const PROLIFERATION_REWARD_DICT: Dict = PROLIFERATION_REWARD_LABEL;
const PROLIFERATION_PUNISHMENT_DICT: Dict = PROLIFERATION_PUNISHMENT_LABEL;

/** 列表型字段的分隔符：中英文逗号、顿号、斜杠都认 */
function splitList(value: string): string[] {
  return value
    .split(/[,，、/|]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const COMMON_COLUMNS: TableColumn[] = [
  { key: 'number', zh: '编号', en: 'Number' },
  { key: 'title', zh: '标题', en: 'Title' },
];

const ACTION_COLUMNS: TableColumn[] = [
  ...COMMON_COLUMNS,
  { key: 'tier', zh: '类型', en: 'Type' },
  { key: 'colorSet', zh: '颜色组', en: 'Colour set' },
  { key: 'rank', zh: '等级', en: 'Rank' },
  { key: 'timings', zh: '时机', en: 'Timings' },
  { key: 'basicText', zh: '基础效果', en: 'Basic effect' },
  { key: 'powerText', zh: '强力效果', en: 'Strong effect' },
  { key: 'quantity', zh: '份数', en: 'Quantity' },
  { key: 'notes', zh: '备注', en: 'Notes' },
];

const SPELL_COLUMNS: TableColumn[] = [
  ...COMMON_COLUMNS,
  { key: 'category', zh: '法术类型', en: 'Spell type' },
  { key: 'color', zh: '颜色', en: 'Colour' },
  { key: 'powerTitle', zh: '强力效果标题', en: 'Strong effect title' },
  { key: 'timings', zh: '基本时机', en: 'Basic timings' },
  { key: 'powerTimings', zh: '强力时机', en: 'Strong timings' },
  { key: 'basicText', zh: '基本效果', en: 'Basic effect' },
  { key: 'powerText', zh: '强力效果', en: 'Strong effect' },
  { key: 'quantity', zh: '份数', en: 'Quantity' },
  { key: 'notes', zh: '备注', en: 'Notes' },
];

const ARTIFACT_COLUMNS: TableColumn[] = [
  ...COMMON_COLUMNS,
  { key: 'effectMode', zh: '效果模板', en: 'Effect template' },
  { key: 'timings', zh: '时机', en: 'Timings' },
  { key: 'basicText', zh: '基础效果', en: 'Basic effect' },
  { key: 'powerText', zh: '强力效果', en: 'Strong effect' },
  { key: 'quantity', zh: '份数', en: 'Quantity' },
  { key: 'notes', zh: '备注', en: 'Notes' },
];

const UNIT_COLUMNS: TableColumn[] = [
  ...COMMON_COLUMNS,
  { key: 'tier', zh: '类型', en: 'Type' },
  { key: 'cost', zh: '费用', en: 'Cost' },
  { key: 'level', zh: '等级', en: 'Level' },
  { key: 'armour', zh: '护甲', en: 'Armour' },
  { key: 'effect1', zh: '效果1', en: 'Effect 1' },
  { key: 'effect2', zh: '效果2', en: 'Effect 2' },
  { key: 'effect3', zh: '效果3', en: 'Effect 3' },
  { key: 'effect4', zh: '效果4', en: 'Effect 4' },
  { key: 'magic1', zh: '魔力1', en: 'Magic 1' },
  { key: 'magic2', zh: '魔力2', en: 'Magic 2' },
  { key: 'magic3', zh: '魔力3', en: 'Magic 3' },
  { key: 'magic4', zh: '魔力4', en: 'Magic 4' },
  { key: 'action1', zh: '行动1', en: 'Action 1' },
  { key: 'action2', zh: '行动2', en: 'Action 2' },
  { key: 'action3', zh: '行动3', en: 'Action 3' },
  { key: 'action4', zh: '行动4', en: 'Action 4' },
  { key: 'recruits', zh: '招募地点', en: 'Recruit locations' },
  { key: 'statusMarkers', zh: '特殊标记', en: 'Special markers' },
  { key: 'quantity', zh: '份数', en: 'Quantity' },
  { key: 'notes', zh: '备注', en: 'Notes' },
  /** 新列追加在最后，避免改变已有部队表的列顺序。 */
  { key: 'odysseyUnit', zh: '奥德赛部队', en: 'Odyssey unit' },
];

/** 增生表的表格编辑范围：图片（插画）仍通过项目 JSON / 编辑器管理。 */
const PROLIFERATION_COLUMNS: TableColumn[] = [
  ...COMMON_COLUMNS,
  { key: 'colorSet', zh: '颜色组', en: 'Colour set' },
  { key: 'quantity', zh: '份数', en: 'Quantity' },
  { key: 'reward', zh: '奖励', en: 'Reward' },
  { key: 'punishment', zh: '惩罚', en: 'Punishment' },
];

const CARD_TABLE_COLUMNS: Record<CardTableKind, TableColumn[]> = {
  action: ACTION_COLUMNS,
  spell: SPELL_COLUMNS,
  artifact: ARTIFACT_COLUMNS,
  unit: UNIT_COLUMNS,
  proliferation: PROLIFERATION_COLUMNS,
};

function labelOf(dict: Dict, id: string | undefined, lang: TableLang): string {
  if (!id) return '';
  const entry = dict[id];
  return entry ? entry[lang] : id;
}

function labelsOfList(dict: Dict, ids: readonly string[] | undefined, lang: TableLang): string {
  if (!ids || !ids.length) return '';
  return ids.map((id) => labelOf(dict, id, lang)).join(' / ');
}

/** 记录 → 表格行（按当前语言把枚举值翻成文字） */
function cardRecordToRow(kind: CardTableKind, record: any, lang: TableLang): TableRow {
  const row: TableRow = {};
  row.number = String(record.number ?? '');
  row.title = String(record.title ?? '');
  row.quantity = record.quantity != null ? String(record.quantity) : '';
  row.notes = String(record.notes ?? '');
  if (kind === 'action') {
    row.tier = labelOf(TIER_DICT, record.tier ?? 'basic', lang);
    row.colorSet = labelOf(COLOR_SET_DICT, record.colorSet, lang);
    row.rank = labelOf(ACTION_RANK_DICT, record.rank ?? 'none', lang);
    row.timings = labelsOfList(TIMING_DICT, record.timings, lang);
    row.basicText = String(record.basicText ?? '');
    row.powerText = String(record.powerText ?? '');
  } else if (kind === 'spell') {
    row.category = labelOf(CATEGORY_DICT, record.category, lang);
    row.color = labelOf(COLOR_DICT, record.color, lang);
    row.powerTitle = String(record.powerTitle ?? '');
    row.timings = labelsOfList(TIMING_DICT, record.timings, lang);
    row.powerTimings = labelsOfList(TIMING_DICT, record.powerTimings, lang);
    row.basicText = String(record.basicText ?? '');
    row.powerText = String(record.powerText ?? '');
  } else if (kind === 'artifact') {
    row.effectMode = labelOf(EFFECT_MODE_DICT, record.effectMode ?? 'dual', lang);
    row.timings = labelsOfList(TIMING_DICT, record.timings, lang);
    row.basicText = String(record.basicText ?? '');
    row.powerText = String(record.powerText ?? '');
  } else if (kind === 'unit') {
    row.tier = labelOf(UNIT_TIER_DICT, record.tier ?? 'basic', lang);
    row.odysseyUnit = labelOf(YES_NO_DICT, record.odysseyUnit ? 'true' : 'false', lang);
    row.cost = record.cost != null ? String(record.cost) : '';
    row.level = record.level != null ? String(record.level) : '';
    row.armour = record.armour != null ? String(record.armour) : record.defence != null ? String(record.defence) : '';
    const effects: string[] = Array.isArray(record.effects) && record.effects.length ? record.effects : [];
    const magic: Array<string | null> = Array.isArray(record.effectMagic) ? record.effectMagic : [];
    const actions: Array<string | null> = Array.isArray(record.effectActions) ? record.effectActions : [];
    for (let i = 0; i < 4; i += 1) {
      row[`effect${i + 1}`] = String(effects[i] ?? '');
      row[`magic${i + 1}`] = magic[i] ? labelOf(MAGIC_DICT, magic[i] as string, lang) : '';
      row[`action${i + 1}`] = actions[i] ? labelOf(ACTION_DICT, actions[i] as string, lang) : '';
    }
    row.recruits = labelsOfList(RECRUIT_DICT, record.recruits, lang);
    row.statusMarkers = labelsOfList(STATUS_DICT, record.statusMarkers, lang);
  } else if (kind === 'proliferation') {
    row.colorSet = labelOf(PROLIFERATION_COLOR_DICT, record.colorSet, lang);
    row.reward = record.reward ? labelOf(PROLIFERATION_REWARD_DICT, record.reward, lang) : '';
    row.punishment = record.punishment ? labelOf(PROLIFERATION_PUNISHMENT_DICT, record.punishment, lang) : '';
  }
  return row;
}

/** 表头（当前语言） */
export function cardTableHeaders(kind: CardTableKind, lang: TableLang): string[] {
  return CARD_TABLE_COLUMNS[kind].map((col) => col[lang]);
}

function csvCell(value: string): string {
  const v = value ?? '';
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** 导出 CSV（UTF-8 BOM，Excel 打开中文不乱码） */
export function exportCardTableCsv(kind: CardTableKind, records: readonly any[], lang: TableLang): string {
  const headers = cardTableHeaders(kind, lang);
  const keys = CARD_TABLE_COLUMNS[kind].map((c) => c.key);
  const lines = [headers.map(csvCell).join(',')];
  for (const record of records) {
    const row = cardRecordToRow(kind, record, lang);
    lines.push(keys.map((key) => csvCell(row[key] ?? '')).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export interface CardTableIssue {
  row: number;
  column: string;
  message: string;
}

interface CardTableParseResult {
  /** 已按内部字段名整理好的行（键是 key，不是表头文字） */
  rows: TableRow[];
  issues: CardTableIssue[];
  /** 认出了哪些列 */
  recognized: string[];
  /** 表里出现但没认出的表头 */
  unknown: string[];
}

/** 把一行「表头文字 → 值」映射成「内部 key → 值」（中英文表头都认） */
function cardTableRowToKeys(kind: CardTableKind, raw: TableRow): { row: TableRow; unknown: string[] } {
  const byHeader = new Map<string, string>();
  for (const col of CARD_TABLE_COLUMNS[kind]) {
    byHeader.set(col.zh, col.key);
    byHeader.set(col.en, col.key);
    byHeader.set(col.en.toLowerCase(), col.key);
    byHeader.set(col.key, col.key);
  }
  const row: TableRow = {};
  const unknown: string[] = [];
  for (const [header, value] of Object.entries(raw)) {
    const key = byHeader.get(header) ?? byHeader.get(header.trim()) ?? byHeader.get(header.trim().toLowerCase());
    if (!key) {
      if (String(value ?? '').trim()) unknown.push(header);
      continue;
    }
    row[key] = String(value ?? '').trim();
  }
  return { row, unknown };
}

/** 把表格行解析成「该卡种可用的部分字段」+ 问题列表 */
function parseCardTableRows(kind: CardTableKind, rawRows: TableRow[]): CardTableParseResult {
  const rows: TableRow[] = [];
  const issues: CardTableIssue[] = [];
  const unknownSet = new Set<string>();
  const recognized = new Set<string>();

  rawRows.forEach((raw, index) => {
    const { row: keys, unknown } = cardTableRowToKeys(kind, raw);
    for (const u of unknown) unknownSet.add(u);
    for (const key of Object.keys(keys)) recognized.add(key);
    if (!keys.number && !keys.title) return; // 空行
    if (!keys.number) issues.push({ row: index + 2, column: 'number', message: '缺少编号' });
    if (!keys.title) issues.push({ row: index + 2, column: 'title', message: '缺少标题' });
    rows.push(keys);
  });

  return { rows, issues, recognized: [...recognized], unknown: [...unknownSet] };
}

/** 从 CSV 文本解析 */
function parseCardTableCsv(kind: CardTableKind, text: string): CardTableParseResult {
  const table = parseCsvTable(text);
  if (!table.header.length) return { rows: [], issues: [], recognized: [], unknown: [] };
  return parseCardTableRows(kind, table.rows);
}

export function parseCardTableText(kind: CardTableKind, text: string): CardTableParseResult {
  void parseCsv; // 保留引用：CSV 解析走 parseCsvTable
  return parseCardTableCsv(kind, text);
}

/** 从 XLSX 读取第一张工作表（与 CSV 同一套表头/取值识别） */
export async function parseCardTableXlsx(kind: CardTableKind, data: ArrayBuffer): Promise<CardTableParseResult> {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(data, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return { rows: [], issues: [], recognized: [], unknown: [] };
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  const rows = raw.map((row) => {
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(row)) out[String(key).trim()] = String(value ?? '').trim();
    return out;
  });
  return parseCardTableRows(kind, rows);
}

/* ------------------------------------------------------------------ */
/* 导入 → 记录                                                         */
/* ------------------------------------------------------------------ */

interface CardTableApplyResult {
  /** 合并后的完整列表 */
  records: any[];
  created: number;
  updated: number;
  issues: CardTableIssue[];
}

function newId(kind: CardTableKind, number: string): string {
  return `${kind}-${number}-${Date.now().toString(36)}`;
}

function listValues(value: string | undefined, dict: Dict, column: string, issues: CardTableIssue[], rowNo: number): string[] | undefined {
  if (!value) return undefined;
  const out: string[] = [];
  for (const part of splitList(value)) {
    const id = pick(part, dict);
    if (!id) {
      issues.push({ row: rowNo, column, message: `无法识别的值「${part}」` });
      continue;
    }
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

function numValue(value: string | undefined, column: string, issues: CardTableIssue[], rowNo: number): number | undefined {
  if (!value) return undefined;
  const n = Number(value);
  if (!Number.isFinite(n)) {
    issues.push({ row: rowNo, column, message: `不是数字：「${value}」` });
    return undefined;
  }
  return n;
}

/**
 * 把解析好的行应用到现有记录列表：
 *  - 同 `number` 的记录就地更新（只覆盖表格里有值的字段）；
 *  - 没有对应 `number` 的则新建一条；
 *  - 返回合并后的列表 + 新增/更新计数 + 问题。
 */
export function applyCardTable(
  kind: CardTableKind,
  rows: TableRow[],
  existing: readonly any[],
): CardTableApplyResult {
  const records = existing.map((record) => ({ ...record }));
  const issues: CardTableIssue[] = [];
  let created = 0;
  let updated = 0;

  rows.forEach((row, index) => {
    const rowNo = index + 2;
    const number = row.number ?? '';
    if (!number) return;
    let target = records.find((record) => String(record.number) === number);
    const isNew = !target;
    if (!target) {
      target = { schemaVersion: 1, id: newId(kind, number), number, title: row.title ?? '' };
      records.push(target);
    }
    const r = target as any;

    if (row.title) r.title = row.title;
    const quantity = numValue(row.quantity, 'quantity', issues, rowNo);
    if (quantity != null) r.quantity = quantity;
    if (row.notes != null) r.notes = row.notes || undefined;

    if (kind === 'action') {
      if (row.tier) {
        const tier = pick(row.tier, TIER_DICT);
        if (tier) r.tier = tier;
        else issues.push({ row: rowNo, column: 'tier', message: `无法识别的类型「${row.tier}」` });
      }
      if (row.colorSet) {
        const colorSet = pick(row.colorSet, COLOR_SET_DICT);
        if (colorSet) r.colorSet = colorSet;
        else issues.push({ row: rowNo, column: 'colorSet', message: `无法识别的颜色组「${row.colorSet}」` });
      }
      if (row.rank) {
        const rank = pick(row.rank, ACTION_RANK_DICT);
        if (rank) r.rank = rank;
        else issues.push({ row: rowNo, column: 'rank', message: `无法识别的等级「${row.rank}」` });
      }
      if (row.timings) {
        const timings = listValues(row.timings, TIMING_DICT, 'timings', issues, rowNo);
        if (timings) r.timings = timings;
      }
      if (row.basicText != null) r.basicText = row.basicText;
      if (row.powerText != null) r.powerText = row.powerText;
      if (isNew) {
        r.colorSet = r.colorSet ?? 'green';
        r.rank = r.rank ?? 'I';
        r.timings = r.timings ?? [];
        r.basicText = r.basicText ?? '';
        r.powerText = r.powerText ?? '';
      }
    } else if (kind === 'spell') {
      if (row.category) {
        const category = pick(row.category, CATEGORY_DICT);
        if (category) r.category = category;
        else issues.push({ row: rowNo, column: 'category', message: `无法识别的法术类型「${row.category}」` });
      }
      if (row.color) {
        const color = pick(row.color, COLOR_DICT);
        if (color) r.color = color;
        else issues.push({ row: rowNo, column: 'color', message: `无法识别的颜色「${row.color}」` });
      }
      if (row.powerTitle != null) r.powerTitle = row.powerTitle || undefined;
      if (row.timings) {
        const timings = listValues(row.timings, TIMING_DICT, 'timings', issues, rowNo);
        if (timings) r.timings = timings;
      }
      if (row.powerTimings) {
        const powerTimings = listValues(row.powerTimings, TIMING_DICT, 'powerTimings', issues, rowNo);
        if (powerTimings) r.powerTimings = powerTimings;
      }
      if (row.basicText != null) r.basicText = row.basicText;
      if (row.powerText != null) r.powerText = row.powerText;
      if (isNew) {
        r.category = r.category ?? 'night';
        r.timings = r.timings ?? [];
        r.powerTimings = r.powerTimings ?? [];
        r.basicText = r.basicText ?? '';
        r.powerText = r.powerText ?? '';
      }
    } else if (kind === 'artifact') {
      if (row.effectMode) {
        const mode = pick(row.effectMode, EFFECT_MODE_DICT);
        if (mode) r.effectMode = mode;
        else issues.push({ row: rowNo, column: 'effectMode', message: `无法识别的模板「${row.effectMode}」` });
      }
      if (row.timings) {
        const timings = listValues(row.timings, TIMING_DICT, 'timings', issues, rowNo);
        if (timings) r.timings = timings;
      }
      if (row.basicText != null) r.basicText = row.basicText;
      if (row.powerText != null) r.powerText = row.powerText;
      if (isNew) {
        r.timings = r.timings ?? [];
        r.basicText = r.basicText ?? '';
        r.powerText = r.powerText ?? '';
      }
    } else if (kind === 'unit') {
      if (row.tier) {
        const tier = pickUnitTier(row.tier);
        if (tier) r.tier = tier;
        else issues.push({ row: rowNo, column: 'tier', message: `无法识别的类型「${row.tier}」` });
      }
      if (row.odysseyUnit != null && row.odysseyUnit.trim() !== '') {
        const flag = pick(row.odysseyUnit, YES_NO_DICT);
        if (flag === 'true') r.odysseyUnit = true;
        else if (flag === 'false') delete r.odysseyUnit;
        else {
          issues.push({
            row: rowNo,
            column: 'odysseyUnit',
            message: `无法识别的奥德赛部队取值「${row.odysseyUnit}」`,
          });
        }
      }
      const cost = numValue(row.cost, 'cost', issues, rowNo);
      if (cost != null) r.cost = cost;
      const level = numValue(row.level, 'level', issues, rowNo);
      if (level != null) r.level = level;
      const armour = numValue(row.armour, 'armour', issues, rowNo);
      if (armour != null) r.armour = armour;

      const effects = [row.effect1, row.effect2, row.effect3, row.effect4].map((v) => String(v ?? ''));
      const hasEffects = effects.some((v) => v.trim() !== '');
      if (hasEffects) {
        const trimmed = effects.map((v) => v.trim());
        r.effects = trimmed;
        r.bodyText = trimmed.join('\n\n');
      }
      const magic = [row.magic1, row.magic2, row.magic3, row.magic4];
      if (magic.some((v) => String(v ?? '').trim() !== '')) {
        r.effectMagic = magic.map((v) => (v ? pick(String(v), MAGIC_DICT) ?? null : null));
      }
      const actions = [row.action1, row.action2, row.action3, row.action4];
      if (actions.some((v) => String(v ?? '').trim() !== '')) {
        r.effectActions = actions.map((v) => (v ? pick(String(v), ACTION_DICT) ?? null : null));
      }
      if (row.recruits !== undefined) {
        const recruits = listValues(row.recruits, RECRUIT_DICT, 'recruits', issues, rowNo);
        if (recruits) {
          if (recruits.length) r.recruits = recruits.slice(0, 3);
          else delete r.recruits;
        }
      }
      if (row.statusMarkers !== undefined) {
        const markers = listValues(row.statusMarkers, STATUS_DICT, 'statusMarkers', issues, rowNo);
        if (markers) {
          delete r.statusMarker;
          if (markers.length) r.statusMarkers = markers.slice(0, 3);
          else delete r.statusMarkers;
        }
      }
      if (isNew) {
        r.tier = r.tier ?? 'basic';
        r.cost = r.cost ?? 1;
        r.level = r.level ?? 1;
        r.armour = r.armour ?? 0;
        r.effects = r.effects ?? [''];
        r.bodyText = r.bodyText ?? '';
      }
    } else if (kind === 'proliferation') {
      if (row.colorSet) {
        const colorSet = pick(row.colorSet, PROLIFERATION_COLOR_DICT);
        if (colorSet) r.colorSet = colorSet;
        else issues.push({ row: rowNo, column: 'colorSet', message: `无法识别的颜色组「${row.colorSet}」` });
      }
      if (row.reward !== undefined) {
        if (!row.reward.trim()) delete r.reward;
        else {
          const reward = pick(row.reward, PROLIFERATION_REWARD_DICT);
          if (reward) r.reward = reward;
          else issues.push({ row: rowNo, column: 'reward', message: `无法识别的奖励「${row.reward}」` });
        }
      }
      if (row.punishment !== undefined) {
        if (!row.punishment.trim()) delete r.punishment;
        else {
          const punishment = pick(row.punishment, PROLIFERATION_PUNISHMENT_DICT);
          if (punishment) r.punishment = punishment;
          else issues.push({ row: rowNo, column: 'punishment', message: `无法识别的惩罚「${row.punishment}」` });
        }
      }
      if (isNew) {
        r.colorSet = r.colorSet ?? 'green';
        r.quantity = r.quantity ?? 1;
      }
    }

    if (isNew) created += 1;
    else updated += 1;
  });

  return { records, created, updated, issues };
}
