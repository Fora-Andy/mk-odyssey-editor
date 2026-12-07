/**
 * 旧表适配器：把《MK敌人数据_事实列_2026-11-17.csv》映射到 EnemyRecord。
 *
 * 原则（施工单 §6.2）：只映射明确列；认不出的语法标「需要人工整理」并保留原文，
 * 不猜、不产生半条记录。缺图标只记为 warning（记录仍可导入）。
 */

import { getIcon } from '../icons';
import type { AttackElement, AttackEntry, EnemyColor, EnemyRecord, PlacementOverride, SummonAttackType, SummonColor, SummonEntry } from '../types';
import { parseCsvTable } from './csv';
import overridesJson from '../../data/overrides.json';

/** 由 scripts/build-overrides.ts 从 PSD 布局生成 */
const BUILT_OVERRIDES = overridesJson as Record<
  string,
  { number: string; overrides: PlacementOverride[]; unresolved: string[] }
>;

export interface ImportIssue {
  row: number; // 1-based 数据行号（不含表头）
  number: string;
  name: string;
  field: string;
  value: string;
  message: string;
}

export interface ImportResult {
  records: EnemyRecord[];
  issues: ImportIssue[];
  warnings: ImportIssue[];
  total: number;
}

const COLOR: Record<string, EnemyColor> = { 绿: 'green', 棕: 'brown', 紫: 'purple', 灰: 'gray', 红: 'red' };
const SUMMON_COLOR: Record<string, EnemyColor | 'blue' | 'white'> = { ...COLOR, 蓝: 'blue', 白: 'white' };
const ELEMENT: Record<string, AttackElement> = {
  物理: 'physical',
  火焰: 'fire',
  寒冰: 'ice',
  精神: 'mental',
  瘴气: 'poison',
  冰火: 'coldfire',
};
const RESIST: Record<string, string> = { 冰抗: 'ice', 火抗: 'fire', 物抗: 'physical' };

/** 攻击能力 → 图标 id */
const ATTACK_ABILITY: Record<string, string> = {
  迅捷: 'ability.fast',
  残暴: 'ability.brutal',
  刺杀: 'ability.assassinate',
  胆小: 'ability.timid',
  剧毒: 'ability.poison',
  瘫痪: 'ability.paralyse',
  进化: 'ability.evolve',
  吸血: 'ability.vampire',
  偷窃: 'ability.steal',
  煽动: 'ability.incite',
  笨重: 'ability.heavy',
  屏障: 'def.barrier',
};

/** 防御能力 → 图标 id（城防/虚设/守卫/遁逸/弱点另有专门字段） */
const DEFENCE_ABILITY: Record<string, string> = {
  感知: 'def.sense',
  毅力: 'def.perseverance',
  耐药性: 'def.resistant',
  贪婪: 'def.greed',
  黑夜之子: 'def.nightChild',
  奥术免疫: 'def.arcaneImmunity',
  点燃: 'armour.ignite',
  屏障: 'def.barrier',
  共命: 'def.sharedFate',
  自毁: 'def.selfDestruct',
};

/** 召唤攻击的“类型”同一层级：控偶 / 绿 / 棕 / 紫 / 灰 / 红 / 白 */
const SUMMON_ATTACK_TYPE: Record<string, SummonAttackType> = {
  控偶: 'contraption',
  绿: 'green',
  棕: 'brown',
  紫: 'purple',
  灰: 'gray',
  红: 'red',
  白: 'white',
};

/** 派系 → 宗派图标 id */
const SECT: Record<string, string> = {
  元素: 'sect.element',
  黑暗: 'sect.dark',
  议会: 'sect.council',
};

function parseNumber(raw: string): number | undefined {
  const t = raw.trim();
  if (!t || t === '—' || t === '-' || t === '?') return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

interface RowContext {
  row: number;
  number: string;
  name: string;
  issues: ImportIssue[];
  warnings: ImportIssue[];
  usedIcons: Set<string>;
  /** 攻击能力列里写成了「召唤攻击（X圆饼）」的条目，最终并入 attacks */
  summonAttacks: AttackEntry[];
  /** 攻击能力列里写成防御能力（黑夜之子）的条目，最终并入 defence.abilities */
  defenceExtras: string[];
}

function issue(ctx: RowContext, field: string, value: string, message: string): void {
  ctx.issues.push({ row: ctx.row, number: ctx.number, name: ctx.name, field, value, message });
}

function warn(ctx: RowContext, field: string, value: string, message: string): void {
  ctx.warnings.push({ row: ctx.row, number: ctx.number, name: ctx.name, field, value, message });
}

function noteIcon(ctx: RowContext, iconId: string, field: string): void {
  ctx.usedIcons.add(iconId);
  if (!getIcon(iconId)) {
    warn(ctx, field, iconId, `图标 ${iconId} 尚未提取，暂不能完整渲染`);
  }
}

/** 攻击段：物理2 / 火焰1+寒冰1 / 瘴气1(去除1手牌创伤)+控偶 */
export function parseAttackLine(ctx: RowContext, raw: string): AttackEntry[] {
  const text = raw.trim();
  if (!text || text === '—') return [];
  const segments = text.split(/\s*\+\s*/);
  const attacks: AttackEntry[] = [];
  for (const seg of segments) {
    const summon = seg.match(/^(召唤攻击|控偶)(?:[（(]([^）)]*)[）)])?$/);
    if (summon) {
      const inner = summon[2]?.trim() ?? '';
      const type = SUMMON_ATTACK_TYPE[inner] ?? 'contraption';
      attacks.push({
        element: 'summon',
        value: 0,
        abilities: [],
        summonType: type,
        // 括号里不是类型名时（例如「控偶(≈3.08)」）当备注保留，不编造数值
        ...(inner && !SUMMON_ATTACK_TYPE[inner] ? { modifier: inner } : {}),
      });
      continue;
    }
    // 沃卡里攻击：独立攻击类别，没有数值、不挂能力（规则书：骰子决定攻击能力）
    if (/^沃卡里$/.test(seg)) {
      attacks.push({ element: 'vokar', abilities: [] });
      continue;
    }
    const m = seg.match(/^(物理|火焰|寒冰|精神|瘴气|冰火)(\d+)(?:[（(](.+?)[）)])?$/);
    if (!m) {
      issue(ctx, '攻击段', seg, '攻击段语法不在白名单内（需要人工整理）');
      continue;
    }
    const element = ELEMENT[m[1]];
    attacks.push({
      element,
      value: Number(m[2]),
      abilities: [],
      modifier: m[3],
    });
  }
  return attacks;
}

export function parseDefenceLine(
  ctx: RowContext,
  raw: string,
): { resistances: string[]; cityDefence?: number; fakeCityDefence?: boolean; guard?: number; abilities: string[] } {
  const resistances: string[] = [];
  const abilities: string[] = [];
  let cityDefence: number | undefined;
  let fakeCityDefence = false;
  let guard: number | undefined;
  const text = raw.trim();
  if (!text || text === '—' || /^—[（(]/.test(text)) {
    return { resistances, abilities, cityDefence, fakeCityDefence, guard };
  }

  for (const token of text.split('、').map((t) => t.trim()).filter(Boolean)) {
    if (token === '城防') {
      cityDefence = 1;
      continue;
    }
    if (token === '虚设城防' || token === '无城防') {
      fakeCityDefence = true;
      continue;
    }
    const guardMatch = token.match(/^守卫(\d+)$/);
    if (guardMatch) {
      guard = Number(guardMatch[1]);
      continue;
    }
    if (/^遁逸\d+\/\d+$/.test(token)) {
      // 双甲列已给出，这里只核对
      continue;
    }
    if (/^弱点[（(]/.test(token) || token === '弱点') {
      continue;
    }
    const selfDestruct = token.match(/^自爆×(\d+)$/);
    if (selfDestruct) {
      noteIcon(ctx, 'def.selfDestruct', '防御能力列表');
      abilities.push('def.selfDestruct');
      continue;
    }
    if (RESIST[token]) {
      resistances.push(RESIST[token]);
      noteIcon(ctx, `resist.${RESIST[token]}`, '防御能力列表');
      continue;
    }
    if (DEFENCE_ABILITY[token]) {
      noteIcon(ctx, DEFENCE_ABILITY[token], '防御能力列表');
      abilities.push(DEFENCE_ABILITY[token]);
      continue;
    }
    issue(ctx, '防御能力列表', token, '防御能力不在白名单内（需要人工整理）');
  }
  return { resistances, abilities, cityDefence, fakeCityDefence, guard };
}

export function parseAttackAbilities(ctx: RowContext, raw: string): string[] {
  const text = raw.trim();
  if (!text || text === '—') return [];
  const globalAbilities: string[] = [];
  for (const token of text.split('、').map((t) => t.trim()).filter(Boolean)) {
    // 「召唤攻击（绿圆饼）×2」这类写法：本质是召唤攻击段，拆到 attacks 里
    const summonAttack = token.match(/^召唤攻击[（(](控偶|绿|棕|紫|灰|红|白)圆饼[）)](?:×([0-9]+))?$/);
    if (summonAttack) {
      const type = SUMMON_ATTACK_TYPE[summonAttack[1]] ?? 'contraption';
      const times = summonAttack[2] ? Number(summonAttack[2]) : 1;
      for (let i = 0; i < times; i += 1) {
        ctx.summonAttacks.push({ element: 'summon', value: 0, abilities: [], summonType: type });
      }
      warn(ctx, '攻击能力列表', token, '已按召唤攻击段录入（源表写在能力列）');
      continue;
    }
    // 黑夜之子实际是防御类能力，写错列了：归到防御
    if (token === '黑夜之子') {
      ctx.defenceExtras.push('def.nightChild');
      noteIcon(ctx, 'def.nightChild', '攻击能力列表');
      warn(ctx, '攻击能力列表', token, '黑夜之子是防御类，已归入防御能力');
      continue;
    }
    const iconId = ATTACK_ABILITY[token];
    if (!iconId) {
      issue(ctx, '攻击能力列表', token, '攻击能力不在白名单内（需要人工整理）');
      continue;
    }
    noteIcon(ctx, iconId, '攻击能力列表');
    globalAbilities.push(iconId);
  }
  return globalAbilities;
}

export function parseSummons(ctx: RowContext, raw: string): SummonEntry[] {
  const text = raw.trim();
  if (!text || text === '—') return [];
  const summons: SummonEntry[] = [];
  for (const token of text.split('+').map((t) => t.trim()).filter(Boolean)) {
    const m = token.match(/^(绿|蓝|棕|紫|灰|红|白)(\d+)(?:×(\d+))?$/);
    if (!m) {
      issue(ctx, '召唤类型', token, '召唤语法不在白名单内（需要人工整理）');
      continue;
    }
    const color = SUMMON_COLOR[m[1]] ?? 'white';
    const count = Number(m[2]);
    const times = m[3] ? Number(m[3]) : 1;
    if (!['green', 'brown', 'blue'].includes(color) || (count !== 0 && count !== 1)) {
      issue(ctx, '召唤类型', token, '召唤标记不在 6 种白名单（绿/棕/蓝 × 0/1）');
      continue;
    }
    for (let i = 0; i < times; i++) summons.push({ color: color as SummonColor, count });
  }
  return summons;
}

export function importFactTable(csvText: string): ImportResult {
  const table = parseCsvTable(csvText);
  return importFactTableRows(table.rows);
}

/** 已解析成“表头 → 值”的行（CSV / XLSX 共用） */
export function importFactTableRows(tableRows: Record<string, string>[]): ImportResult {
  const records: EnemyRecord[] = [];
  const issues: ImportIssue[] = [];
  const warnings: ImportIssue[] = [];
  const usedIds = new Set<string>();

  tableRows.forEach((row, index) => {
    const number = (row['编号'] ?? '').trim();
    const name = (row['名称'] ?? '').trim();
    const ctx: RowContext = { row: index + 1, number, name, issues: [], warnings: [], usedIcons: new Set(), summonAttacks: [], defenceExtras: [] };
    if (!number || !name) {
      issue(ctx, '编号/名称', `${number}/${name}`, '缺少编号或名称');
      issues.push(...ctx.issues);
      return;
    }
    const color = COLOR[(row['颜色'] ?? '').trim()];
    if (!color) issue(ctx, '颜色', row['颜色'] ?? '', '未知颜色');
    if (color) noteIcon(ctx, 'armour', '护甲');

    const armourValue = parseNumber(row['护甲'] ?? '');
    if (armourValue == null) issue(ctx, '护甲', row['护甲'] ?? '', '护甲不是数字');
    const variantRaw = (row['双甲类型'] ?? '').trim();
    const variant = variantRaw === '遁逸' ? 'escape' : variantRaw === '弱点' ? 'weakness' : 'none';
    const second = parseNumber(row['双甲高值'] ?? '');
    if (variant !== 'none' && second == null) {
      issue(ctx, '双甲高值', row['双甲高值'] ?? '', '双甲缺少高值');
    }

    const attacks = parseAttackLine(ctx, row['攻击段'] ?? '');
    const attackAbilities = parseAttackAbilities(ctx, row['攻击能力列表'] ?? '');
    const defence = parseDefenceLine(ctx, row['防御能力列表'] ?? '');
    // 攻击能力列里写成召唤攻击 / 黑夜之子的，按语义并到对应字段
    attacks.push(...ctx.summonAttacks);
    defence.abilities.push(...ctx.defenceExtras);
    const summons = parseSummons(ctx, row['召唤类型'] ?? '');

    const renown = parseNumber(row['名望'] ?? '');
    const reputation = parseNumber(row['声誉'] ?? '');
    const sectRaw = (row['派系'] ?? '').trim();
    let sect: string | undefined;
    if (sectRaw && sectRaw !== '—') {
      if (sectRaw.endsWith('?')) {
        const base = sectRaw.replace(/\?+$/, '').trim();
        if (SECT[base]) {
          sect = SECT[base];
          noteIcon(ctx, sect, '派系');
          warn(ctx, '派系', sectRaw, '派系带问号，已按去掉问号后的名称映射');
        } else {
          issue(ctx, '派系', sectRaw, '派系带问号，需要人工确认');
        }
      } else if (SECT[sectRaw]) {
        sect = SECT[sectRaw];
        noteIcon(ctx, sect, '派系');
      } else {
        issue(ctx, '派系', sectRaw, '派系不在白名单内（需要人工整理）');
      }
    }
    const webRaw = (row['蜘蛛网'] ?? '').trim();
    if (webRaw && webRaw !== '是' && webRaw !== '否') {
      issue(ctx, '蜘蛛网', webRaw, '蜘蛛网只接受 是/否');
    }
    let spiderWebs = webRaw === '是' ? 1 : undefined;
    if (spiderWebs) {
      // 蜘蛛网（蜘蛛标记）只允许红/棕/绿：其它颜色按未勾选处理并告警
      if (!['red', 'brown', 'green'].includes(color)) {
        warn(ctx, '蜘蛛网', webRaw, '只有红/棕/绿敌人可以勾选蜘蛛网，已忽略该标记');
        spiderWebs = undefined;
      } else {
        noteIcon(ctx, 'web', '蜘蛛网');
      }
    }

    const quantity = parseNumber(row['数量'] ?? '');

    if (ctx.issues.length > 0) {
      issues.push(...ctx.issues);
      warnings.push(...ctx.warnings);
      return;
    }

    const id = `enemy-${number}`;
    if (usedIds.has(id)) {
      issue(ctx, '编号', number, '编号重复');
      issues.push(...ctx.issues);
      warnings.push(...ctx.warnings);
      return;
    }
    usedIds.add(id);

    const notesParts = [row['备注'] ?? ''];
    if (row['源PSD']) notesParts.push(`源PSD：${row['源PSD']}`);
    if (row['有效名望'] && row['有效名望'] !== row['名望']) {
      notesParts.push(`有效名望：${row['有效名望']}`);
    }

    records.push({
      schemaVersion: 1,
      id,
      number,
      name,
      kind: 'enemy',
      color: color as EnemyColor,
      templateId: 'enemy-v1',
      templateVersion: 1,
      quantity: quantity ?? undefined,
      armour: {
        value: armourValue as number,
        variant,
        second: second ?? undefined,
      },
      attacks,
      attackAbilities,
      defence,
      rewards: {
        renown: renown ?? undefined,
        reputation: reputation ?? undefined,
        sect,
        spiderWebs,
      },
      summons,
      overrides: BUILT_OVERRIDES[id]?.overrides,
      // 旧表没有插画字段；底图按编号从 assets/enemy/base/imported/<编号>.png 取（由批量导出脚本生成）
      art: { assetId: `enemy/base/imported/${number}.png` },
      output: { enabled: true },
      notes: notesParts.filter(Boolean).join('\n'),
    });

    warnings.push(...ctx.warnings);
  });

  return { records, issues, warnings, total: tableRows.length };
}


