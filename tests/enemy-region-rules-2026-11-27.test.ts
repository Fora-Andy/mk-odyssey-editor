import { describe, expect, it } from 'vitest';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import {
  buildDefenceLayout,
  defenceSelectionCounts,
} from '../src/types/enemy/defence-layout';
import { GHOST } from '../src/data/enemies';
import {
  isInsideSafeCircle,
  shapeOverlapRatio,
  visibleBoundsOf,
} from '../src/core/geometry';
import type { EnemyRecord, Placement } from '../src/core/types';
import { parseAttackAbilities, parseDefenceLine } from '../src/core/import/factTable';

const clean = (): EnemyRecord => {
  const { overrides, slotIcons, decorations, ...rest } = GHOST;
  return JSON.parse(JSON.stringify(rest)) as EnemyRecord;
};

function bounds(placement: Placement) {
  const result = visibleBoundsOf(placement.iconId, placement);
  if (!result) throw new Error(`缺少图标形状：${placement.iconId}`);
  return result;
}

describe('2026-11-27 顶部防御三角簇', () => {
  it('左侧三项按上→左下→右下形成三角簇，不再沿外圈向下排列', () => {
    const placements = buildDefenceLayout({
      resistances: [],
      abilities: ['def.greed', 'def.selfDestruct', 'def.nightChild'],
    }).placements;
    const centers = placements.map((placement) =>
      visibleBoundsOf(placement.iconId, placement.box)!.center);
    expect(centers[0].y).toBeLessThan(centers[1].y);
    expect(centers[0].y).toBeLessThan(centers[2].y);
    expect(centers[1].x).toBeLessThan(centers[0].x);
    expect(centers[2].x).toBeGreaterThan(centers[0].x);
    placements.forEach((placement, i) => {
      expect(placement).toMatchObject({ side: 'left', slot: i });
      expect(isInsideSafeCircle(visibleBoundsOf(placement.iconId, placement.box)!)).toBe(true);
    });
    expect(placements[2].box.y - placements[0].box.y).toBeLessThan(50);
  });

  it('右侧三项复用三抗的上→左下→右下三角关系', () => {
    const placements = buildDefenceLayout({
      resistances: [],
      abilities: ['def.perseverance', 'def.sense', 'def.scarcity'],
    }).placements;
    const centers = placements.map((placement) =>
      visibleBoundsOf(placement.iconId, placement.box)!.center);
    expect(centers[0].y).toBeLessThan(centers[1].y);
    expect(centers[0].y).toBeLessThan(centers[2].y);
    expect(centers[1].x).toBeLessThan(centers[0].x);
    expect(centers[2].x).toBeGreaterThan(centers[0].x);
    placements.forEach((placement, i) => {
      expect(placement).toMatchObject({ side: 'right', slot: i });
      expect(isInsideSafeCircle(visibleBoundsOf(placement.iconId, placement.box)!)).toBe(true);
    });
    const scarcity = visibleBoundsOf('def.scarcity', placements[2].box)!;
    expect(scarcity.rect.width).toBeCloseTo(72, 1);
  });

  it('左侧白名单不会漏到右侧，右侧白名单不会漏到左侧', () => {
    const result = buildDefenceLayout({
      resistances: [],
      abilities: ['def.greed', 'def.selfDestruct', 'def.nightChild', 'def.sense'],
    });
    expect(result.placements.filter((p) => p.side === 'left').map((p) => p.iconId))
      .toEqual(['def.greed', 'def.selfDestruct', 'def.nightChild']);
    expect(result.placements.filter((p) => p.side === 'right').map((p) => p.iconId))
      .toEqual(['def.sense']);
  });

  it('城防／无城防与守卫都计入对应侧三槽上限', () => {
    expect(defenceSelectionCounts({
      resistances: [],
      fakeCityDefence: true,
      guard: 2,
      abilities: ['def.greed', 'def.selfDestruct', 'def.sense', 'def.resistant'],
    })).toEqual({ left: 3, right: 3 });
  });

  it('左右三槽普通图标可见凸包均在安全圆内', () => {
    const result = buildDefenceLayout({
      resistances: [],
      abilities: [
        'def.greed', 'def.selfDestruct', 'def.nightChild',
        'def.perseverance', 'def.sense', 'def.scarcity',
      ],
    });
    expect(result.issues).toEqual([]);
    for (const placement of result.placements) {
      const shape = visibleBoundsOf(placement.iconId, placement.box);
      expect(shape && isInsideSafeCircle(shape), placement.iconId).toBe(true);
    }
  });

  it('超过任意一侧三槽会明确阻止自动导出', () => {
    const result = buildDefenceLayout({
      resistances: [],
      abilities: ['def.greed', 'def.selfDestruct', 'def.nightChild', 'def.city'],
    });
    // def.city 不是 abilities 白名单，另行验证真正超员的右槽。
    expect(result.issues).toEqual([]);
    const overflow = buildDefenceLayout({
      resistances: [],
      guard: 1,
      abilities: ['def.perseverance', 'def.sense', 'def.scarcity'],
    });
    expect(overflow.issues.some((issue) => issue.key === 'defence.right')).toBe(true);
  });
});

describe('2026-11-27 奖励复合布局', () => {
  it('派系层级高于蛛网，03 式上下框保持不变', () => {
    const { vm } = buildEnemyViewModel({
      ...clean(),
      rewards: { renown: 2, sect: 'sect.element', spiderWebs: 1 },
      summons: [{ color: 'green', count: 0 }, { color: 'green', count: 1 }],
    });
    const sect = vm.placements.find((p) => p.key === 'sect')!;
    const web = vm.placements.find((p) => p.key === 'web')!;
    expect(sect.z).toBeGreaterThan(web.z);
    expect([sect.x, sect.y, sect.width, sect.height]).toEqual([234, 285, 112, 112]);
  });

  it.each(['sect.element', 'sect.dark', 'sect.council'])(
    '正／负声誉＋%s：有效重叠、保留辨识度且不超过双召唤高度',
    (sectId) => {
      const placements = ([1, -1] as const).map((reputation) => {
        const { vm } = buildEnemyViewModel({
          ...clean(),
          attackAbilities: [],
          rewards: { renown: 2, reputation, sect: sectId },
          summons: [],
        });
        expect(vm.layoutIssues?.filter((issue) => issue.key === 'bottom')).toEqual([]);
        const sect = vm.placements.find((p) => p.key === 'sect')!;
        const rep = vm.placements.find((p) => p.key === 'reputation')!;
        const sectShape = bounds(sect);
        const repShape = bounds(rep);
        expect(isInsideSafeCircle(sectShape)).toBe(true);
        expect(isInsideSafeCircle(repShape)).toBe(true);
        const overlap = shapeOverlapRatio(sectShape, repShape);
        expect(overlap).toBeGreaterThan(0.05);
        expect(overlap).toBeLessThanOrEqual(0.9);
        const top = Math.min(sectShape.rect.y, repShape.rect.y);
        const bottom = Math.max(
          sectShape.rect.y + sectShape.rect.height,
          repShape.rect.y + repShape.rect.height,
        );
        expect(top).toBeGreaterThanOrEqual(309);
        expect(bottom).toBeLessThanOrEqual(404);
        expect(bottom - top).toBeLessThanOrEqual(95);
        return sectShape.center;
      });
      expect(placements[0].y).toBeLessThan(placements[1].y);
    },
  );

  it.each([1, -1] as const)('声誉 %+d＋蛛网：有效重叠并压缩到拇指／手腕区域', (reputation) => {
    const { vm } = buildEnemyViewModel({
      ...clean(),
      attackAbilities: [],
      rewards: { renown: 2, reputation, spiderWebs: 1 },
      summons: [],
    });
    expect(vm.layoutIssues?.filter((issue) => issue.key === 'bottom')).toEqual([]);
    const rep = bounds(vm.placements.find((p) => p.key === 'reputation')!);
    const web = bounds(vm.placements.find((p) => p.key === 'web')!);
    expect(isInsideSafeCircle(web)).toBe(true);
    expect(isInsideSafeCircle(rep)).toBe(true);
    const overlap = shapeOverlapRatio(rep, web);
    expect(overlap).toBeGreaterThan(0.05);
    expect(overlap).toBeLessThanOrEqual(0.9);
    const top = Math.min(rep.rect.y, web.rect.y);
    const bottom = Math.max(rep.rect.y + rep.rect.height, web.rect.y + web.rect.height);
    expect(top).toBeGreaterThanOrEqual(309);
    expect(bottom).toBeLessThanOrEqual(404);
    expect(bottom - top).toBeLessThanOrEqual(95);
    expect(web.center.y)[reputation > 0 ? 'toBeLessThan' : 'toBeGreaterThan'](353);
  });

  it('声誉／派系／蛛网三项同时存在时明确阻止自动导出', () => {
    const { vm } = buildEnemyViewModel({
      ...clean(),
      rewards: { renown: 2, reputation: 1, sect: 'sect.element', spiderWebs: 1 },
    });
    expect(vm.layoutIssues?.some((issue) => issue.reason.includes('最多两项'))).toBe(true);
  });
});

describe('2026-11-27 数据归一与清除', () => {
  it('屏障/黑夜之子 两列都能导入（2026-12-01 起不再按列丢弃）', () => {
    const context = () => ({
      row: 1,
      number: 'T',
      name: '测试',
      issues: [] as unknown[],
      warnings: [] as unknown[],
      usedIcons: new Set<string>(),
      summonAttacks: [] as unknown[],
      defenceExtras: [] as string[],
    });
    const attackCtx = context();
    expect(parseAttackAbilities(attackCtx as never, '屏障')).toEqual(['def.barrier']);
    // 黑夜之子写在攻击能力列时归入防御
    expect(parseAttackAbilities(attackCtx as never, '黑夜之子')).toEqual([]);
    expect(attackCtx.defenceExtras).toEqual(['def.nightChild']);
    expect(attackCtx.issues).toEqual([]);

    const defenceCtx = context();
    expect(parseDefenceLine(defenceCtx as never, '黑夜之子').abilities).toEqual(['def.nightChild']);
    expect(parseDefenceLine(defenceCtx as never, '屏障').abilities).toEqual(['def.barrier']);
    expect(defenceCtx.issues).toEqual([]);
  });

  it('守卫字段清空后，即使存在旧 def.0 覆盖也不会生成守卫图标', () => {
    const record = clean();
    record.defence = { resistances: [], abilities: [] };
    record.overrides = [{ key: 'def.0', x: 271, y: 101, width: 34, height: 44 }];
    const { vm } = buildEnemyViewModel(record);
    expect(vm.placements.some((p) => p.iconId === 'def.guard')).toBe(false);
    expect(vm.placements.some((p) => p.key === 'def.0')).toBe(false);
  });

  it('旧攻击字段中的黑夜之子被归到护甲左侧', () => {
    const { vm } = buildEnemyViewModel({
      ...clean(),
      attackAbilities: ['def.nightChild'],
      defence: { resistances: [], abilities: [] },
    });
    const night = vm.placements.find((p) => p.iconId === 'def.nightChild')!;
    expect(night.key).toMatch(/^def\./);
    expect(night.x).toBeLessThan(230.5);
    expect(vm.placements.some((p) => p.key.startsWith('attackAbility.'))).toBe(false);
  });
});
