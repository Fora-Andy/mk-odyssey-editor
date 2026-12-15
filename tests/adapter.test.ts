import { describe, expect, it } from 'vitest';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { GHOST, HOLY_WATER_SPIDER, HUNGRY_GOOSE, NEWBIE, SKELETON_TWINS } from '../src/data/enemies';
import {
  circleGapOfBounds,
  SAFE_RADIUS,
  visibleBoundsOf,
} from '../src/core/geometry';
import type { AttackEntry, EnemyRecord, Placement } from '../src/core/types';

/** 可见内容中心 y（右侧槽位顺序判定用）。 */
function visibleCenterY(placement: Placement): number {
  const bounds = visibleBoundsOf(placement.iconId, placement);
  if (!bounds) throw new Error(`缺少形状：${placement.iconId}`);
  return bounds.center.y;
}

/** 可见内容凸包上离圆心最远的点是否仍在安全圆内。 */
function insideSafeCircle(placement: Placement): boolean {
  const bounds = visibleBoundsOf(placement.iconId, placement);
  if (!bounds) return false;
  return bounds.hull.every((p) => Math.hypot(p.x - 230.5, p.y - 230.5) <= SAFE_RADIUS + 1e-6);
}

describe('敌人适配器', () => {
  it('01 鬼魂展开出 7 个图标放置', () => {
    const { vm, warnings } = buildEnemyViewModel(GHOST);
    expect(warnings).toEqual([]);
    expect(vm.placements).toHaveLength(7);
    expect(vm.backgroundColor).toBe('#BFCA64');
  });

  it('数值进入放置项：护甲 4、攻击 2、名望 2、召唤 0', () => {
    const { vm } = buildEnemyViewModel(GHOST);
    const byKey = Object.fromEntries(vm.placements.map((p) => [p.key, p]));
    expect(byKey['armour'].value).toBe('4');
    expect(byKey['attack.0'].value).toBe('2');
    expect(byKey['renown'].value).toBe('2');
    expect(byKey['summon.0'].value).toBeUndefined();
    expect(byKey['summon.0'].iconId).toBe('summon.token.green.0');
  });

  it('overrides 覆盖既有卡位置', () => {
    const { vm } = buildEnemyViewModel(GHOST);
    const armour = vm.placements.find((p) => p.key === 'armour');
    expect(armour).toMatchObject({ x: 169, y: 44, width: 123, height: 113 });
  });

  it('遁逸缺第二值会给出警告', () => {
    const record = {
      ...GHOST,
      armour: { value: 6, variant: 'escape' as const },
    };
    const { warnings } = buildEnemyViewModel(record);
    expect(warnings.some((w) => w.includes('第二个护甲值'))).toBe(true);
  });

  it('未知攻击元素不会静默吞掉', () => {
    const record = {
      ...GHOST,
      attacks: [{ element: 'holy' as never, value: 1, abilities: [] }],
    };
    const { warnings } = buildEnemyViewModel(record);
    expect(warnings.some((w) => w.includes('未知攻击元素'))).toBe(true);
  });

  it('三抗保留 65 三角可见中心，只统一主体尺寸', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = { ...rest, defence: { resistances: ['fire', 'ice', 'physical'], abilities: [] } };
    const { vm } = buildEnemyViewModel(record);
    const resists = vm.placements.filter((p) => p.key.startsWith('resist.'));
    const shapes = resists.map((p) => visibleBoundsOf(p.iconId, p)!);
    // 2026-12-10：三防区域只统一主体尺寸，作者三角的可见中心保持（允许安全圆整体平移 ≤2.5px）。
    const expected = [[306, 90], [286, 117], [323, 119]];
    shapes.forEach((shape, index) => {
      expect(Math.abs(shape.center.x - expected[index][0])).toBeLessThanOrEqual(2.5);
      expect(Math.abs(shape.center.y - expected[index][1])).toBeLessThanOrEqual(2.5);
    });
    expect(shapes.map((shape) => Math.round(Math.max(shape.rect.width, shape.rect.height))))
      .toEqual([62, 62, 62]);
    resists.forEach((p) => expect(insideSafeCircle(p)).toBe(true));
  });

  it('四段攻击明确报告未标定档位', () => {
    const record = {
      ...GHOST,
      attacks: [
        { element: 'physical' as const, value: 1, abilities: [] },
        { element: 'fire' as const, value: 1, abilities: [] },
        { element: 'ice' as const, value: 1, abilities: [] },
        { element: 'poison' as const, value: 1, abilities: [] },
      ],
    };
    const { warnings, vm } = buildEnemyViewModel(record);
    expect(warnings.some((w) => w.includes('未标定'))).toBe(true);
    expect(vm.placements.filter((p) => /^attack\.\d+$/.test(p.key)).length).toBe(4);
  });

  it('45 圣甲虫群四段签名使用作者档位', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = {
      ...rest,
      attacks: [
        { element: 'poison' as const, value: 2, abilities: [] },
        { element: 'physical' as const, value: 3, abilities: [] },
        { element: 'physical' as const, value: 3, abilities: [] },
        { element: 'physical' as const, value: 3, abilities: [] },
      ],
    };
    const { vm, warnings } = buildEnemyViewModel(record);
    expect(vm.placements.filter((p) => p.key.startsWith('attack.')).length).toBe(4);
    expect(warnings.some((w) => w.includes('未标定'))).toBe(false);
  });
  it('普通护甲严格水平居中，只有遁逸允许偏置', () => {
    for (const record of [GHOST, SKELETON_TWINS, HUNGRY_GOOSE, NEWBIE]) {
      const { vm } = buildEnemyViewModel(record);
      const armour = vm.placements.find((p) => p.key === 'armour')!;
      expect(armour.x + armour.width / 2).toBeCloseTo(230.5, 6);
    }
    const { vm } = buildEnemyViewModel(HOLY_WATER_SPIDER);
    const escape = vm.placements.find((p) => p.key === 'armour')!;
    expect(escape.x).toBe(145);
    expect(escape.x + escape.width / 2).toBeLessThan(230.5);
  });

  it('59 三项能力按固定顺序：第 1 项中、第 2 项下、第 3 项上', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = {
      ...rest,
      attacks: [
        { element: 'fire' as const, value: 2, abilities: [] },
        { element: 'ice' as const, value: 2, abilities: [] },
      ],
      attackAbilities: ['ability.assassinate', 'ability.steal', 'ability.evolve'],
    };
    const { vm, warnings } = buildEnemyViewModel(record);
    expect(warnings.some((w) => w.includes('未标定'))).toBe(false);
    const attacks = vm.placements.filter((p) => /^attack\.\d+$/.test(p.key));
    expect(attacks.map((p) => [p.width, p.height])).toEqual([
      [127, 131],
      [127, 131],
    ]);
    const attackBounds = attacks.map((p) => visibleBoundsOf(p.iconId, p)!);
    expect(Math.abs(attackBounds[0].center.x - attackBounds[1].center.x)).toBeLessThanOrEqual(0.5);
    for (const p of attacks) expect(insideSafeCircle(p), p.key).toBe(true);
    const abilities = vm.placements.filter((p) => p.key.startsWith('attackAbility.'));
    expect(abilities.map((p) => p.iconId)).toEqual([
      'ability.assassinate',
      'ability.steal',
      'ability.evolve',
    ]);
    // 输入顺序 = 中、下、上（2026-12-11 恢复作者顺序）
    expect(visibleCenterY(abilities[0])).toBeLessThan(visibleCenterY(abilities[1]));
    expect(visibleCenterY(abilities[2])).toBeLessThan(visibleCenterY(abilities[0]));
    expect(vm.layoutIssues ?? []).toHaveLength(0);
    for (const p of abilities) {
      expect(insideSafeCircle(p), `${p.iconId} 应在安全圆内`).toBe(true);
      const bounds = visibleBoundsOf(p.iconId, p)!;
      expect(circleGapOfBounds(bounds)).toBeCloseTo(3, 1);
    }
  });
  it('声誉＋派系双组件使用复合布局，不再误报未登记', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = {
      ...rest,
      rewards: { renown: 2, reputation: 1, sect: 'sect.element' },
    };
    const { vm } = buildEnemyViewModel(record);
    expect(vm.layoutIssues?.some((i) => i.key === 'bottom')).toBe(false);
  });
  it('无覆盖单攻击命中 01 基准锚点', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = { ...rest, attacks: [{ element: 'physical' as const, value: 1, abilities: [] }] };
    const { vm } = buildEnemyViewModel(record);
    const a = vm.placements.find((p) => p.key === 'attack.0');
    expect([Math.round(a!.x), Math.round(a!.y), a!.width, a!.height]).toEqual([45, 173, 101, 123]);
  });

  it('无覆盖单能力落在水平中轴（中槽 0°）', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = { ...rest, attackAbilities: ['ability.fast'] };
    const { vm } = buildEnemyViewModel(record);
    const a = vm.placements.find((p) => p.key === 'attackAbility.0');
    expect([Math.round(a!.x), Math.round(a!.y), a!.width, a!.height]).toEqual([323, 178, 100, 103]);
    const bounds = visibleBoundsOf(a!.iconId, a!)!;
    expect(Math.abs(bounds.center.y - 230.5)).toBeLessThanOrEqual(0.5);
    expect(insideSafeCircle(a!)).toBe(true);
  });

  it('13 双攻击保留签名尺寸，可见中心共线且不越安全圆', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = {
      ...rest,
      attacks: [
        { element: 'fire' as const, value: 1, abilities: [] },
        { element: 'ice' as const, value: 1, abilities: [] },
      ],
    };
    const { vm } = buildEnemyViewModel(record);
    const a0 = vm.placements.find((p) => p.key === 'attack.0')!;
    const a1 = vm.placements.find((p) => p.key === 'attack.1')!;
    expect([a0.width, a0.height, a1.width, a1.height]).toEqual([127, 131, 127, 131]);
    const b0 = visibleBoundsOf(a0.iconId, a0)!;
    const b1 = visibleBoundsOf(a1.iconId, a1)!;
    expect(Math.abs(b0.center.x - b1.center.x)).toBeLessThanOrEqual(0.5);
    expect(b1.center.y).toBeGreaterThan(b0.center.y);
    expect(insideSafeCircle(a0)).toBe(true);
    expect(insideSafeCircle(a1)).toBe(true);
  });
  it('遁逸使用 50 基准双甲与 0.6 透明度', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = { ...rest, armour: { value: 6, variant: 'escape' as const, second: 12 } };
    const { vm, warnings } = buildEnemyViewModel(record);
    expect(warnings).toEqual([]);
    const main = vm.placements.find((p) => p.key === 'armour');
    const second = vm.placements.find((p) => p.key === 'armour.second');
    expect([main?.x, main?.y, main?.width, main?.height]).toEqual([145, 44, 123, 113]);
    expect([second?.x, second?.y, second?.width, second?.height]).toEqual([224, 67, 84, 78]);
    expect(second?.opacity).toBe(0.6);
  });

  it('弱点无双甲覆盖时进入手工模式并报告', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = { ...rest, armour: { value: 3, variant: 'weakness' as const, second: 6 } };
    const { vm, warnings } = buildEnemyViewModel(record);
    expect(vm.placements.some((p) => p.key === 'armour.second')).toBe(false);
    expect(vm.layoutIssues?.some((i) => i.key === 'armour.second')).toBe(true);
    expect(warnings.some((w) => w.includes('手工模式'))).toBe(true);
  });
  it('五段攻击保留全部并报告未标定', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = {
      ...rest,
      attacks: [
        { element: 'physical' as const, value: 1, abilities: [] },
        { element: 'physical' as const, value: 1, abilities: [] },
        { element: 'physical' as const, value: 1, abilities: [] },
        { element: 'physical' as const, value: 1, abilities: [] },
        { element: 'physical' as const, value: 1, abilities: [] },
      ],
    };
    const { vm } = buildEnemyViewModel(record);
    const attacks = vm.placements.filter((p) => /^attack\.\d+$/.test(p.key));
    expect(attacks).toHaveLength(5);
    const boxes = new Set(attacks.map((p) => `${p.x},${p.y},${p.width},${p.height}`));
    expect(boxes.size).toBe(5);
    expect(vm.layoutIssues?.some((i) => i.key === 'attack')).toBe(true);
  });

  it('第四项抗性计入共享上限并明确阻止自动导出', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = {
      ...rest,
      defence: { resistances: ['ice', 'fire', 'physical', 'arcane'], abilities: [] },
    };
    const { vm } = buildEnemyViewModel(record);
    expect(vm.placements.filter((p) => /^resist\.\d+$/.test(p.key)).length).toBe(3);
    expect(vm.layoutIssues?.some((i) => i.key === 'defence.right'
      && i.reason.includes('共有 4 项'))).toBe(true);
  });
  it('显式旧卡覆盖仍使用 18 作者锚点', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = {
      ...rest,
      rewards: { renown: 2, reputation: 1 },
      overrides: [{ key: 'reputation', x: 257, y: 310, width: 94, height: 96 }],
    };
    const { vm } = buildEnemyViewModel(record);
    const rep = vm.placements.find((p) => p.key === 'reputation');
    expect([rep?.x, rep?.y, rep?.width, rep?.height]).toEqual([257, 310, 94, 96]);
  });
  it('单段精神使用 136×135 参考框，不再报未标定', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = { ...rest, attacks: [{ element: 'mental' as const, value: 1, abilities: [] }] };
    const { vm } = buildEnemyViewModel(record);
    const a = vm.placements.find((p) => p.key === 'attack.0');
    expect([Math.round(a!.x), Math.round(a!.y), a!.width, a!.height]).toEqual([29, 168, 136, 135]);
    expect(insideSafeCircle(a!)).toBe(true);
    expect(vm.layoutIssues ?? []).toHaveLength(0);
  });
  it('62 单段火焰优先命中内容签名', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = {
      ...rest,
      attacks: [{ element: 'fire' as const, value: 4, abilities: [] }],
      attackAbilities: ['ability.incite', 'ability.brutal', 'ability.heavy'],
    };
    const { vm, warnings } = buildEnemyViewModel(record);
    const fire = vm.placements.find((p) => p.key === 'attack.0');
    expect([fire?.x, fire?.y, fire?.width, fire?.height]).toEqual([27, 180, 129, 133]);
    expect(warnings.some((w) => w.includes('未标定'))).toBe(false);
  });

  it('45 四段签名优先于单段/通用分支', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = {
      ...rest,
      attacks: [
        { element: 'poison' as const, value: 2, abilities: [] },
        { element: 'physical' as const, value: 3, abilities: [] },
        { element: 'physical' as const, value: 3, abilities: [] },
        { element: 'physical' as const, value: 3, abilities: [] },
      ],
    };
    const { vm } = buildEnemyViewModel(record);
    const boxes = vm.placements
      .filter((p) => /^attack\.\d+$/.test(p.key))
      .map((p) => [p.x, p.y, p.width, p.height]);
    expect(boxes).toEqual([
      [49, 86, 144, 156],
      [43, 211, 68, 84],
      [66, 265, 68, 84],
      [107, 307, 68, 84],
    ]);
    expect(vm.layoutIssues ?? []).toHaveLength(0);
  });

  it('双能力按固定顺序：第 1 项中、第 2 项下；2 防固定 62px，能力不动', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = {
      ...rest,
      attacks: [
        { element: 'physical' as const, value: 1, abilities: [] },
        { element: 'physical' as const, value: 1, abilities: [] },
        { element: 'physical' as const, value: 1, abilities: [] },
      ],
      attackAbilities: ['ability.brutal', 'ability.assassinate'],
    };
    const { vm, warnings } = buildEnemyViewModel(record);
    expect(warnings).toEqual([]);
    expect(vm.layoutIssues ?? []).toEqual([]);
    const abilities = vm.placements.filter((p) => p.key.startsWith('attackAbility.'));
    expect(abilities.map((p) => p.iconId)).toEqual(['ability.brutal', 'ability.assassinate']);
    // 第 1 项在中、第 2 项在下（中在上、下槽更靠下）
    expect(visibleCenterY(abilities[0])).toBeLessThan(visibleCenterY(abilities[1]));
    for (const p of abilities) expect(insideSafeCircle(p)).toBe(true);
    const defence = vm.placements.filter((p) => p.key.startsWith('resist.'));
    for (const p of defence) {
      const shape = visibleBoundsOf(p.iconId, p)!;
      expect(Math.round(Math.max(shape.rect.width, shape.rect.height))).toBe(62);
    }
  });

  it('未登记双能力按中/下顺序求解', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = {
      ...rest,
      attacks: [{ element: 'physical' as const, value: 1, abilities: [] }],
      attackAbilities: ['ability.fast', 'ability.poison'],
    };
    const { vm } = buildEnemyViewModel(record);
    const abilities = vm.placements.filter((p) => p.key.startsWith('attackAbility.'));
    expect(abilities).toHaveLength(2);
    expect(visibleCenterY(abilities[0])).toBeLessThan(visibleCenterY(abilities[1]));
    expect(vm.layoutIssues ?? []).toHaveLength(0);
    for (const p of abilities) expect(insideSafeCircle(p)).toBe(true);
  });
  it('召唤标记只允许 6 种白名单', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const bad = {
      ...rest,
      summons: [{ color: 'purple' as never, count: 1 }],
    };
    const badVm = buildEnemyViewModel(bad).vm;
    expect(badVm.placements.some((p) => p.key === 'summon.0')).toBe(false);
    expect(badVm.layoutIssues?.some((i) => i.key === 'summon.0')).toBe(true);

    const good = { ...rest, summons: [{ color: 'brown' as const, count: 1 }] };
    const goodVm = buildEnemyViewModel(good).vm;
    const token = goodVm.placements.find((p) => p.key === 'summon.0');
    expect(token?.iconId).toBe('summon.token.brown.1');
    expect(token?.value).toBeUndefined();
  });
  it('单段非物理使用各自参考尺寸，不再套物理框', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const expected: Record<string, [number, number]> = {
      fire: [129, 133],
      ice: [129, 133],
      poison: [144, 156],
      mental: [136, 135],
      coldfire: [132, 137],
    };
    for (const [el, size] of Object.entries(expected)) {
      const record = { ...rest, attacks: [{ element: el as never, value: 1, abilities: [] }] };
      const a = buildEnemyViewModel(record).vm.placements.find((p) => p.key === 'attack.0');
      expect([a?.width, a?.height], el).toEqual(size);
    }
    const physical = buildEnemyViewModel({
      ...rest,
      attacks: [{ element: 'physical' as const, value: 1, abilities: [] }],
    }).vm.placements.find((p) => p.key === 'attack.0');
    expect([physical?.width, physical?.height]).toEqual([101, 123]);
  });

  it('13／68／75 无覆盖攻击保留签名尺寸并通过安全圆', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const cases: { attacks: AttackEntry[]; sizes: number[][] }[] = [
      {
        attacks: [
          { element: 'fire', value: 1, abilities: [] },
          { element: 'ice', value: 1, abilities: [] },
        ],
        sizes: [[127, 131], [127, 131]],
      },
      {
        attacks: [
          { element: 'fire', value: 1, abilities: [] },
          { element: 'ice', value: 1, abilities: [] },
          { element: 'physical', value: 1, abilities: [] },
        ],
        sizes: [[129, 133], [129, 133], [85, 103]],
      },
      {
        attacks: [
          { element: 'fire', value: 1, abilities: [] },
          { element: 'coldfire', value: 1, abilities: [] },
          { element: 'ice', value: 1, abilities: [] },
        ],
        sizes: [[132, 137], [132, 137], [132, 137]],
      },
    ];
    for (const { attacks, sizes } of cases) {
      // 本例隔离签名尺寸与圆界；跨组件避障由 enemy-component-compatibility 覆盖。
      const { vm } = buildEnemyViewModel({ ...rest, rewards: {}, summons: [], attacks });
      const placements = vm.placements.filter((p) => /^attack\.\d+$/.test(p.key));
      expect(placements.map((p) => [p.width, p.height])).toEqual(sizes);
      for (const p of placements) expect(insideSafeCircle(p), p.key).toBe(true);
    }
  });

  it('18 三物理保留签名尺寸并通过安全圆', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = {
      ...rest,
      attacks: [
        { element: 'physical' as const, value: 1, abilities: [] },
        { element: 'physical' as const, value: 1, abilities: [] },
        { element: 'physical' as const, value: 1, abilities: [] },
      ],
    };
    const { vm } = buildEnemyViewModel(record);
    const attacks = vm.placements.filter((p) => /^attack\.\d+$/.test(p.key));
    expect(attacks.map((p) => [p.width, p.height])).toEqual([
      [80, 98],
      [80, 98],
      [80, 98],
    ]);
    for (const p of attacks) expect(insideSafeCircle(p), p.key).toBe(true);
  });

  it('底部未标定组合产生布局问题', () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    const record = {
      ...rest,
      rewards: { renown: 2, reputation: 1, sect: 'sect.element', spiderWebs: 1 },
      summons: [
        { color: 'green' as const, count: 0 },
        { color: 'blue' as const, count: 1 },
      ],
    };
    const { vm } = buildEnemyViewModel(record);
    expect(vm.layoutIssues?.some((i) => i.key === 'bottom')).toBe(true);
  });
});
describe('黄金样本适配', () => {
  it('13 双头骷髅兵：两段属性攻击 + 虚设城防（新版无城防图标）+ 双色召唤', () => {
    const { vm, warnings } = buildEnemyViewModel(SKELETON_TWINS);
    expect(warnings).toEqual([]);
    const keys = vm.placements.map((p) => p.key);
    expect(keys).toContain('attack.0');
    expect(keys).toContain('attack.1');
    expect(keys).toContain('fakeCity.noCity');
    expect(keys).toContain('summon.0');
    const summon = vm.placements.find((p) => p.key === 'summon.0');
    expect(summon?.iconId).toBe('summon.token.blue.0');
  });

  it('18 恶饿鹅：三段攻击、守卫、残暴/刺杀、声誉 +2', () => {
    const { vm, warnings } = buildEnemyViewModel(HUNGRY_GOOSE);
    expect(warnings.filter((w) => !w.includes('未标定'))).toEqual([]);
    expect(vm.placements).toHaveLength(9);
    const keys = Object.fromEntries(vm.placements.map((p) => [p.key, p]));
    expect(keys['attack.2'].value).toBe('2');
    expect(keys['def.0'].value).toBe('2');
    expect(keys['reputation'].value).toBe('2');
    expect(keys['renown'].iconId).toBe('reward.renown.gold');
  });

  it('声誉越界值夹到 +3，使用新的 +3 图标且不再告警', () => {
    const record = { ...HUNGRY_GOOSE, rewards: { ...HUNGRY_GOOSE.rewards, reputation: 4 } };
    const { vm, warnings } = buildEnemyViewModel(record);
    const rep = vm.placements.find((p) => p.key === 'reputation');
    expect(rep?.iconId).toBe('reward.reputation.3');
    expect(rep?.value).toBe('3');
    expect(warnings.some((w) => w.includes('已烘焙为 2'))).toBe(false);
  });

  it('89 菜鸟：物抗 + 胆小 + 金色名望', () => {
    const { vm, warnings } = buildEnemyViewModel(NEWBIE);
    expect(warnings).toEqual([]);
    const keys = vm.placements.map((p) => p.key);
    expect(keys).toContain('resist.0');
    expect(keys).toContain('attackAbility.0');
    expect(vm.placements.find((p) => p.key === 'renown')?.iconId).toBe('reward.renown.gold');
  });

  it('点燃不生成图标，护甲改用烘焙红字', () => {
    const record = { ...HUNGRY_GOOSE, defence: { ...HUNGRY_GOOSE.defence, abilities: ['def.ignite'] } };
    const { vm, warnings } = buildEnemyViewModel(record);
    expect(warnings.filter((w) => !w.includes('未标定'))).toEqual([]);
    expect(vm.placements.some((p) => p.iconId === 'def.ignite')).toBe(false);
    const armour = vm.placements.find((p) => p.key === 'armour');
    expect(armour?.iconId).toBe('armour.ignite');
  });

  it('冰火攻击映射到 attack.coldfire', () => {
    const record = {
      ...HUNGRY_GOOSE,
      attacks: [{ element: 'coldfire' as const, value: 2, abilities: [] }],
    };
    const { vm, warnings } = buildEnemyViewModel(record);
    expect(warnings.filter((w) => !w.includes('未标定'))).toEqual([]);
    expect(vm.placements.find((p) => p.key === 'attack.0')?.iconId).toBe('attack.coldfire');
  });

  it('50 圣水蜘蛛：遁逸双甲（第二枚 0.6）+ 耐药/宗派/蜘蛛网 + 复合装饰', () => {
    const { vm, warnings } = buildEnemyViewModel(HOLY_WATER_SPIDER);
    expect(warnings).toEqual([]);
    expect(vm.placements).toHaveLength(11);
    const byKey = Object.fromEntries(vm.placements.map((p) => [p.key, p]));
    expect(byKey['armour'].value).toBe('6');
    expect(byKey['armour.second'].value).toBe('12');
    expect(byKey['armour.second'].opacity).toBe(0.6);
    expect(byKey['sect'].iconId).toBe('sect.element');
    expect(byKey['web'].iconId).toBe('web');
    expect(vm.placements.filter((p) => p.key.startsWith('decor.')).length).toBe(3);
  });
});

describe('2026-11-27 三区域返修：右侧能力与双召唤', () => {
  const clean = () => {
    const { overrides, slotIcons, decorations, ...rest } = GHOST;
    return rest;
  };

  it('注册组合与未注册组合都按 中／下／上 分槽', () => {
    const cases = [
      ['ability.assassinate', 'ability.steal', 'ability.evolve'],
      ['ability.fast', 'ability.brutal', 'ability.heavy'],
      ['ability.paralyse', 'ability.assassinate', 'ability.incite'],
    ];
    for (const icons of cases) {
      const { vm } = buildEnemyViewModel({ ...clean(), attackAbilities: icons });
      const abilities = vm.placements.filter((p) => p.key.startsWith('attackAbility.'));
      expect(abilities.map((p) => p.iconId), icons.join('+')).toEqual(icons);
      const ys = abilities.map(visibleCenterY);
      expect(ys[0]).toBeLessThan(ys[1]); // 中 < 下
      expect(ys[2]).toBeLessThan(ys[0]); // 上 < 中
      for (const p of abilities) expect(insideSafeCircle(p), p.iconId).toBe(true);
    }
  });

  it('右侧能力贴圆：凸包最外点与裁切圆间隙在 2–4px', () => {
    const { vm } = buildEnemyViewModel({
      ...clean(),
      attackAbilities: ['ability.incite', 'ability.brutal', 'ability.heavy'],
    });
    for (const p of vm.placements.filter((x) => x.key.startsWith('attackAbility.'))) {
      const bounds = visibleBoundsOf(p.iconId, p)!;
      const gap = circleGapOfBounds(bounds);
      expect(gap, p.iconId).toBeGreaterThanOrEqual(2);
      expect(gap, p.iconId).toBeLessThanOrEqual(4);
    }
  });

  it('4 项能力超出中/下/上三槽位 → LayoutIssue', () => {
    const { vm } = buildEnemyViewModel({
      ...clean(),
      attackAbilities: ['ability.fast', 'ability.brutal', 'ability.heavy', 'ability.steal'],
    });
    expect(vm.layoutIssues?.some((i) => i.reason.includes('超出'))).toBe(true);
  });

  it('65 屏障＋偷窃：旧防御字段也归一到攻击能力，不再制造顶部冲突', () => {
    const { vm, warnings } = buildEnemyViewModel({
      ...clean(),
      attacks: [
        { element: 'physical', value: 3, abilities: [] },
        { element: 'physical', value: 4, abilities: [] },
      ],
      attackAbilities: ['ability.steal'],
      defence: { resistances: ['fire', 'ice', 'physical'], abilities: ['def.barrier'] },
    });
    const abilities = vm.placements.filter((p) => /^attackAbility\.\d+$/.test(p.key));
    expect(abilities.map((p) => p.iconId)).toEqual(['ability.steal', 'def.barrier']);
    expect(vm.placements.some((p) => /^def\./.test(p.key) && p.iconId === 'def.barrier')).toBe(false);
    const bounds = visibleBoundsOf(abilities[0].iconId, abilities[0])!;
    expect(bounds.center.y).toBeLessThan(visibleCenterY(abilities[1]));
    expect(vm.layoutIssues?.some((i) => i.reason.includes('跨区重叠'))).toBe(false);
    expect(warnings.some((w) => w.includes('跨区重叠'))).toBe(false);
    for (const p of abilities) expect(insideSafeCircle(p), p.key).toBe(true);
    // 双物理保留签名尺寸，实际可见中心同 x 且都在安全圆内
    const attacks = vm.placements.filter((p) => /^attack\.\d+$/.test(p.key));
    expect(attacks.map((p) => [p.width, p.height])).toEqual([
      [85, 103],
      [85, 103],
    ]);
    const attackBounds = attacks.map((p) => visibleBoundsOf(p.iconId, p)!);
    expect(Math.abs(attackBounds[0].center.x - attackBounds[1].center.x)).toBeLessThanOrEqual(0.5);
    for (const p of attacks) expect(insideSafeCircle(p), p.key).toBe(true);
  });

  it('68 单吸血＋屏障：两个图标都走攻击能力槽，城防仍在左侧', () => {
    const { vm } = buildEnemyViewModel({
      ...clean(),
      attacks: [
        { element: 'fire', value: 1, abilities: [] },
        { element: 'ice', value: 2, abilities: [] },
        { element: 'physical', value: 3, abilities: [] },
      ],
      attackAbilities: ['ability.vampire'],
      defence: { resistances: ['physical'], cityDefence: 1, abilities: ['def.barrier'] },
    });
    expect(
      vm.layoutIssues?.some(
        (i) => i.key === 'attackAbility' && i.reason.includes('跨区重叠'),
      ),
    ).toBe(false);
    expect(vm.placements.filter((p) => /^attackAbility\.\d+$/.test(p.key)).map((p) => p.iconId))
      .toEqual(['ability.vampire', 'def.barrier']);
    expect(vm.placements.some((p) => p.iconId === 'def.city' && p.x < 230.5)).toBe(true);
  });

  it('双召唤 03 式：两枚同 x、同宽、上下排列，第二枚不再缩小', () => {
    const { vm } = buildEnemyViewModel({
      ...clean(),
      rewards: { renown: 2 },
      summons: [
        { color: 'green', count: 0 },
        { color: 'green', count: 1 },
      ],
    });
    const s0 = vm.placements.find((p) => p.key === 'summon.0')!;
    const s1 = vm.placements.find((p) => p.key === 'summon.1')!;
    expect([s0.x, s0.y, s0.width, s0.height]).toEqual([135, 309, 57, 49]);
    expect([s1.x, s1.y, s1.width, s1.height]).toEqual([135, 354, 57, 50]);
    expect(vm.layoutIssues ?? []).toHaveLength(0);
  });

  it('名望数字保护：旧 summon.1 横向槽位覆盖数字时报告 LayoutIssue', () => {
    const { vm } = buildEnemyViewModel({
      ...clean(),
      rewards: { renown: 2 },
      summons: [
        { color: 'green', count: 0 },
        { color: 'green', count: 1 },
      ],
      overrides: [{ key: 'summon.1', x: 210, y: 344, width: 34, height: 55 }],
    });
    expect(vm.layoutIssues?.some((i) => i.reason.includes('遮挡名望数字'))).toBe(true);
  });

  it('03 组合（名望+宗派+蛛网+双召唤）使用 03 宗派框且无 LayoutIssue', () => {
    const { vm } = buildEnemyViewModel({
      ...clean(),
      defence: { resistances: ['ice'], guard: 2, abilities: [] },
      rewards: { renown: 2, sect: 'sect.element', spiderWebs: 1 },
      summons: [
        { color: 'green', count: 0 },
        { color: 'green', count: 1 },
      ],
    });
    expect(vm.layoutIssues ?? []).toHaveLength(0);
    const sect = vm.placements.find((p) => p.key === 'sect')!;
    expect([sect.x, sect.y, sect.width, sect.height]).toEqual([234, 285, 112, 112]);
  });
});

describe('残骸奖励布局', () => {
  function wreckageRecord(rewards: EnemyRecord['rewards']): EnemyRecord {
    return {
      ...GHOST,
      id: 'enemy-wreckage-test',
      number: '990',
      name: '残骸奖励测试',
      color: 'wreckage',
      attacks: [{ element: 'fire', value: 3, abilities: [] }],
      attackAbilities: [],
      topAttacks: [],
      topAbilities: [],
      summons: [],
      rewards,
      overrides: [],
      art: undefined,
    };
  }

  it('残骸选择派系后，派系图标进入布局', () => {
    const { vm, warnings } = buildEnemyViewModel(wreckageRecord({ renown: -1, sect: 'sect.dark' }));
    const sect = vm.placements.find((p) => p.key === 'sect');
    expect(sect).toMatchObject({ iconId: 'sect.dark', z: 75 });
    expect(vm.placements.find((p) => p.key === 'renown')).toMatchObject({
      iconId: 'reward.renown.wreckage',
      value: '-1',
    });
    expect(warnings).toEqual([]);
  });

  it('残骸同时选择声誉和派系时，两个图标都出现且声誉在上层', () => {
    const { vm, warnings } = buildEnemyViewModel(
      wreckageRecord({ renown: -1, reputation: 2, sect: 'sect.dark' }),
    );
    const byKey = Object.fromEntries(vm.placements.map((p) => [p.key, p]));
    expect(byKey.reputation).toMatchObject({ iconId: 'reward.reputation.2', value: '2', z: 80 });
    expect(byKey.sect).toMatchObject({ iconId: 'sect.dark', z: 75 });
    expect(byKey.reputation.z).toBeGreaterThan(byKey.sect.z);
    expect(warnings).toEqual([]);
  });
});































