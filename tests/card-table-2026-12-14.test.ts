/**
 * 2026-12-14 卡牌表格导入/导出：双语表头 + 双语取值识别。
 */
import { describe, expect, it } from 'vitest';
import {
  applyCardTable,
  cardTableHeaders,
  exportCardTableCsv,
  parseCardTableText,
} from '../src/core/import/card-table';
import { ACTION_SAMPLES } from '../src/data/actions';
import { ARTIFACT_SAMPLES, SPELL_SAMPLES, UNIT_SAMPLES } from '../src/core/cards/samples';
import { PROLIFERATION_SAMPLES } from '../src/data/proliferation';

const csvHeader = (text: string) => text.replace(/^\uFEFF/, '').split(/\r?\n/)[0];

describe('卡牌表格导入 / 导出（2026-12-14）', () => {
  it('中文 / 英文表头都能导出', () => {
    const zh = exportCardTableCsv('spell', [], 'zh');
    const en = exportCardTableCsv('spell', [], 'en');
    expect(csvHeader(zh)).toContain('法术类型');
    expect(csvHeader(zh)).toContain('强力机会'.replace('机会', '时机'));
    expect(csvHeader(en)).toContain('Spell type');
    expect(csvHeader(en)).toContain('Strong timings');
    expect(csvHeader(zh)).not.toEqual(csvHeader(en));
  });

  it('导出包含 BOM 与字段值（中文枚举）', () => {
    const text = exportCardTableCsv('action', ACTION_SAMPLES, 'zh');
    expect(text.startsWith('\uFEFF')).toBe(true);
    const rows = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
    expect(rows.length).toBeGreaterThan(1);
    expect(rows[0]).toContain('颜色组');
  });

  it('英文表头导出：枚举值是英文标签', () => {
    const text = exportCardTableCsv('action', [ACTION_SAMPLES[0]], 'en');
    const rows = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
    const header = rows[0].split(',');
    const row = rows[1].split(',');
    const idx = header.indexOf('Type');
    expect(row[idx]).toBe('Basic');
  });

  it('中文导出可以原样导回；英文表头也能认', () => {
    const zh = exportCardTableCsv('spell', SPELL_SAMPLES, 'zh');
    const parsedZh = parseCardTableText('spell', zh);
    expect(parsedZh.rows.length).toBe(SPELL_SAMPLES.length);
    expect(parsedZh.rows[0].number).toBe(SPELL_SAMPLES[0].number);

    const en = exportCardTableCsv('spell', SPELL_SAMPLES, 'en');
    const parsedEn = parseCardTableText('spell', en);
    expect(parsedEn.rows.length).toBe(SPELL_SAMPLES.length);
    expect(parsedEn.rows[0].number).toBe(SPELL_SAMPLES[0].number);
    expect(parsedEn.unknown).toEqual([]);
  });

  it('枚举值中英文都认（时机 / 法术类型 / 类型）', () => {
    const zh = '\uFEFF编号,标题,法术类型,颜色,强力效果标题,基本时机,强力时机,基本效果,强力效果,份数,备注\r\n' +
      'T1,测试,黑夜法术,红,,战斗,治疗,效果A,效果B,1,\r\n';
    const en = 'Number,Title,Spell type,Colour,Strong effect title,Basic timings,Strong timings,Basic effect,Strong effect,Quantity,Notes\r\n' +
      'T1,Test,Night,Red,,Combat,Heal,effectA,effectB,1,\r\n';
    const a = parseCardTableText('spell', zh);
    const b = parseCardTableText('spell', en);
    expect(a.rows[0].category).toBeTruthy();
    expect(b.rows[0].number).toBe('T1');
    const applied = applyCardTable('spell', b.rows, []);
    expect(applied.created).toBe(1);
    expect(applied.records[0].category).toBe('night');
    expect(applied.records[0].timings).toEqual(['combat']);
    expect(applied.records[0].color).toBe('red');
  });

  it('applyCardTable：同编号更新、不存在则新建、不覆盖未出现的字段', () => {
    const existing = SPELL_SAMPLES.map((s) => ({ ...s }));
    const target = existing[0];
    const csv = '\uFEFF编号,标题,法术类型,颜色,强力效果标题,基本时机,强力时机,基本效果,强力效果,份数,备注\r\n' +
      `${target.number},新标题,黑夜法术,红,,战斗,战斗,新效果,\u003c保留\u003e,3,\r\n` +
      'NEW-1,新卡,双色法术,红白,,战斗,,效果X,效果Y,1,\r\n';
    const parsed = parseCardTableText('spell', csv);
    const applied = applyCardTable('spell', parsed.rows, existing);
    expect(applied.updated).toBe(1);
    expect(applied.created).toBe(1);
    const updated = applied.records.find((r: any) => r.number === target.number);
    expect(updated.title).toBe('新标题');
    expect(updated.quantity).toBe(3);
    // 未在表格里出现的字段保持原样
    expect(updated.powerTitle).toBe(target.powerTitle);
    const created = applied.records.find((r: any) => r.number === 'NEW-1');
    expect(created.category).toBe('dual');
    expect(created.basicText).toBe('效果X');
  });

  it('部队：官方普通/精英类型、效果 / 魔力 / 招募地点 / 特殊标记 中英文都认，旧表仍兼容', () => {
    const header = 'Number,Title,Type,Cost,Level,Armour,Effect 1,Effect 2,Effect 3,Effect 4,Magic 1,Magic 2,Magic 3,Magic 4,Recruit locations,Special markers,Quantity,Notes\r\n';
    const en = header + 'U-T,Test Unit,Regular,5,2,3,Atk 1,Block 2,,,Red,White,,,Village / Keep,x2 / +-,1,\r\n';
    const parsed = parseCardTableText('unit', en);
    const applied = applyCardTable('unit', parsed.rows, []);
    expect(applied.created).toBe(1);
    const u = applied.records[0];
    expect(u.tier).toBe('basic');
    expect(u.cost).toBe(5);
    expect(u.level).toBe(2);
    expect(u.armour).toBe(3);
    expect(u.effects.slice(0, 2)).toEqual(['Atk 1', 'Block 2']);
    expect(u.effectMagic.slice(0, 2)).toEqual(['red', 'white']);
    expect(u.recruits).toEqual(['village', 'keep']);
    expect(u.statusMarkers).toEqual(['x2', 'plus-minus']);

    const legacy = parseCardTableText('unit', header + 'U-L,Legacy Unit,Basic,5,2,3,,,,,,,,,,,,\r\n');
    expect(applyCardTable('unit', legacy.rows, []).records[0].tier).toBe('basic');
    const zh = exportCardTableCsv('unit', UNIT_SAMPLES, 'zh');
    expect(zh).toContain('普通');
    expect(zh).toContain('精英');
    const enOut = exportCardTableCsv('unit', UNIT_SAMPLES, 'en');
    expect(enOut).toContain('Regular');
    expect(enOut).toContain('Elite');
  });

  it('行动等级 无 / I / II 可导出并导回', () => {
    const noneRecord = { ...ACTION_SAMPLES[1], rank: 'none' as const };
    const zh = exportCardTableCsv('action', [noneRecord], 'zh');
    const zhApplied = applyCardTable('action', parseCardTableText('action', zh).rows, []);
    expect(zhApplied.records[0].rank).toBe('none');

    const en = exportCardTableCsv('action', [noneRecord], 'en');
    expect(en).toContain('None');
    const enApplied = applyCardTable('action', parseCardTableText('action', en).rows, []);
    expect(enApplied.records[0].rank).toBe('none');

    const csv = '\uFEFF编号,标题,类型,颜色组,等级,时机,基础效果,强力效果,份数,备注\r\n' +
      'A-R,导回无等级,高级,蓝,无,战斗,,,1,\r\n';
    const applied = applyCardTable('action', parseCardTableText('action', csv).rows, []);
    expect(applied.records[0].rank).toBe('none');
    expect(applied.issues.some((i) => i.column === 'rank')).toBe(false);
  });

  it('未知表头与非法取值会报出来，不静默吞掉', () => {
    const csv = '\uFEFF编号,标题,类型,乱七八糟,颜色组,等级,时机,基础效果,强力效果,份数,备注\r\n' +
      'A1,卡,不存在的类型,x,红色,III,乱写,a,b,1,\r\n';
    const parsed = parseCardTableText('action', csv);
    expect(parsed.unknown).toContain('乱七八糟');
    const applied = applyCardTable('action', parsed.rows, []);
    expect(applied.issues.some((i) => i.column === 'tier')).toBe(true);
    expect(applied.issues.some((i) => i.column === 'colorSet')).toBe(true);
    expect(applied.issues.some((i) => i.column === 'timings')).toBe(true);
  });

  it('增生：颜色 / 奖励 / 惩罚中英文都能导出并导回，插画不进入表格', () => {
    const record = {
      ...PROLIFERATION_SAMPLES[0],
      quantity: 2,
      reward: 'reputation+3' as const,
      punishment: 'reputation-3' as const,
    };
    const zh = exportCardTableCsv('proliferation', [record], 'zh');
    expect(zh).toContain('颜色组');
    expect(zh).toContain('奖励');
    expect(zh).toContain('惩罚');
    expect(zh).toContain('声誉+3');
    expect(zh).toContain('声誉-3');
    const zhApplied = applyCardTable('proliferation', parseCardTableText('proliferation', zh).rows, []);
    expect(zhApplied.records[0].colorSet).toBe('green');
    expect(zhApplied.records[0].quantity).toBe(2);
    expect(zhApplied.records[0].reward).toBe('reputation+3');
    expect(zhApplied.records[0].punishment).toBe('reputation-3');
    expect(zhApplied.records[0].art).toBeUndefined();

    const en = 'Number,Title,Colour set,Quantity,Reward,Punishment\r\nP-NEW,Test,Blue,3,Reputation +3,Reputation -3\r\n';
    const enApplied = applyCardTable('proliferation', parseCardTableText('proliferation', en).rows, []);
    expect(enApplied.created).toBe(1);
    expect(enApplied.records[0].colorSet).toBe('blue');
    expect(enApplied.records[0].quantity).toBe(3);
    expect(enApplied.records[0].reward).toBe('reputation+3');
    expect(enApplied.records[0].punishment).toBe('reputation-3');

    const bad = '\uFEFF编号,标题,颜色组,份数,奖励,惩罚\r\nP-BAD,Bad,紫,1,乱写,乱写\r\n';
    const badApplied = applyCardTable('proliferation', parseCardTableText('proliferation', bad).rows, []);
    expect(badApplied.issues.some((issue) => issue.column === 'colorSet')).toBe(true);
    expect(badApplied.issues.some((issue) => issue.column === 'reward')).toBe(true);
    expect(badApplied.issues.some((issue) => issue.column === 'punishment')).toBe(true);
  });

  it('五种卡的表头都齐全（按当前语言取）', () => {
    for (const kind of ['action', 'spell', 'artifact', 'unit', 'proliferation'] as const) {
      expect(cardTableHeaders(kind, 'zh').length).toBeGreaterThan(5);
      expect(cardTableHeaders(kind, 'en').length).toBe(cardTableHeaders(kind, 'zh').length);
      for (const header of cardTableHeaders(kind, 'zh')) expect(header.length).toBeGreaterThan(0);
      for (const header of cardTableHeaders(kind, 'en')) expect(header.length).toBeGreaterThan(0);
    }
    expect(exportCardTableCsv('unit', UNIT_SAMPLES, 'zh')).toContain('招募地点');
    expect(exportCardTableCsv('artifact', ARTIFACT_SAMPLES, 'en')).toContain('Effect template');
  });
});
