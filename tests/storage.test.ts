import { describe, expect, it } from 'vitest';
import { circleGapOfBounds, visibleBoundsOf } from '../src/core/geometry';
import { parseProject, serializeProject } from '../src/core/storage';
import { GHOST } from '../src/data/enemies';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';

describe('项目文件', () => {
  it('序列化后可原样解析', () => {
    const json = serializeProject([GHOST], '2026-11-25T00:00:00.000Z');
    const parsed = parseProject(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.project.records).toHaveLength(1);
      expect(parsed.project.records[0].name).toBe('鬼魂');
      expect(parsed.project.savedAt).toBe('2026-11-25T00:00:00.000Z');
    }
  });

  it('非法 JSON 报错', () => {
    const parsed = parseProject('{oops');
    expect(parsed.ok).toBe(false);
  });

  it('结构不合法报错', () => {
    const parsed = parseProject(JSON.stringify({ version: 1, records: [{ name: 'x' }] }));
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toContain('项目结构不合法');
  });

  it('高版本项目拒绝载入', () => {
    const parsed = parseProject(JSON.stringify({ version: 99, records: [GHOST] }));
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toContain('高于当前程序支持');
  });

  it('重复 id 拒绝载入', () => {
    const parsed = parseProject(JSON.stringify({ version: 1, records: [GHOST, { ...GHOST }] }));
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toContain('id 重复');
  });

  it('空记录拒绝载入', () => {
    const parsed = parseProject(JSON.stringify({ version: 1, records: [] }));
    expect(parsed.ok).toBe(false);
  });

  it('载入旧项目时删除已废弃的治疗/追击攻击能力', () => {
    const legacy = { ...GHOST, attackAbilities: ['ability.heal', 'ability.fast', 'ability.chase'] };
    const parsed = parseProject(JSON.stringify({ version: 1, records: [legacy] }));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.project.records[0].attackAbilities).toEqual(['ability.fast']);
    }
  });

  it('守卫 0 载入时归一为无守卫', () => {
    const legacy = { ...GHOST, defence: { ...GHOST.defence, guard: 0 } };
    const parsed = parseProject(JSON.stringify({ version: 1, records: [legacy] }));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.project.records[0].defence.guard).toBeUndefined();
    }
  });

  it('旧召唤攻击“颜色 + 类型”迁移为单一 summonType', () => {
    const legacy = {
      ...GHOST,
      attacks: [{
        element: 'summon',
        value: 0,
        abilities: [],
        summonColor: 'green',
        summonKind: 'contraption',
      }],
    };
    const parsed = parseProject(JSON.stringify({ version: 1, records: [legacy] }));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.project.records[0].attacks).toEqual([{
        element: 'summon',
        value: 0,
        abilities: [],
        summonType: 'contraption',
      }]);
    }
  });

  it('旧 fakeCity.wall/cross 覆盖迁移为 fakeCity.noCity', () => {
    const legacy = {
      ...GHOST,
      defence: { resistances: [], fakeCityDefence: true, abilities: [] },
      overrides: [
        { key: 'fakeCity.wall', x: 129, y: 58, width: 99, height: 99 },
        { key: 'fakeCity.cross', x: 151, y: 93, width: 37, height: 38 },
      ],
    };
    const parsed = parseProject(JSON.stringify({ version: 1, records: [legacy] }));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.project.records[0].overrides).toEqual([
        { key: 'fakeCity.noCity', x: 142, y: 71, width: 74, height: 74 },
      ]);
    }
  });

  it('旧 94×96 声誉覆盖载入时按原中心收成 71×78', () => {
    const legacy = {
      ...GHOST,
      rewards: { ...GHOST.rewards, reputation: 2 },
      overrides: [
        { key: 'renown', x: 169, y: 310, width: 119, height: 122 },
        { key: 'reputation', x: 257, y: 310, width: 94, height: 96 },
      ],
    };
    const parsed = parseProject(JSON.stringify({ version: 1, records: [legacy] }));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.project.records[0].overrides).toEqual([
        { key: 'renown', x: 169, y: 310, width: 119, height: 122 },
        { key: 'reputation', x: 268.5, y: 319, width: 71, height: 78 },
      ]);
    }
  });

  it('已经是 71×78 的声誉覆盖保持原样', () => {
    const current = {
      ...GHOST,
      rewards: { ...GHOST.rewards, reputation: 2 },
      overrides: [{ key: 'reputation', x: 268.5, y: 319, width: 71, height: 78 }],
    };
    const parsed = parseProject(JSON.stringify({ version: 1, records: [current] }));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.project.records[0].overrides).toEqual([
        { key: 'reputation', x: 268.5, y: 319, width: 71, height: 78 },
      ]);
    }
  });

  it('旧 94×96 声誉覆盖经迁移后渲染不再越过裁切线', () => {
    const legacy = {
      ...GHOST,
      rewards: { ...GHOST.rewards, reputation: 2 },
      overrides: [{ key: 'reputation', x: 257, y: 310, width: 94, height: 96 }],
    };
    const parsed = parseProject(JSON.stringify({ version: 1, records: [legacy] }));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const { vm } = buildEnemyViewModel(parsed.project.records[0]);
    const reputation = vm.placements.find((placement) => placement.key === 'reputation')!;
    const bounds = visibleBoundsOf(reputation.iconId, reputation)!;
    expect(Math.max(bounds.rect.width, bounds.rect.height)).toBeLessThanOrEqual(78 + 1e-6);
    expect(circleGapOfBounds(bounds)).toBeGreaterThan(0);
  });

  it('旧 UI 写入的 resist.* 抗性还原为 ice/fire/physical 并去重', () => {
    const legacy = {
      ...GHOST,
      defence: {
        resistances: ['resist.ice', 'ice', 'fire', 'resist.physical', 'resist.fire'],
        fakeCityDefence: false,
        abilities: [],
      },
    };
    const parsed = parseProject(JSON.stringify({ version: 1, records: [legacy] }));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.project.records[0].defence.resistances).toEqual(['ice', 'fire', 'physical']);
    }
  });
});
