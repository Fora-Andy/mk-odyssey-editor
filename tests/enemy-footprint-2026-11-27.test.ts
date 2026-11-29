import { describe, expect, it } from 'vitest';
import { unionBounds, visibleBoundsOf } from '../src/core/geometry';
import {
  ABILITY_COUNT_SCALE,
  RIGHT_ABILITY_HALF_ANGLE,
  solveRightAbilityLayout,
} from '../src/types/enemy/ability-geometry';
import {
  REPUTATION_COMPANION_ANCHORS,
  SUMMON_PAIR_BOXES,
  resolveBottomProfile,
} from '../src/types/enemy/bottom-profiles';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { GHOST } from '../src/data/enemies';
import type { EnemyRecord } from '../src/core/types';

const clean = (): EnemyRecord => {
  const { overrides, slotIcons, decorations, ...rest } = GHOST;
  return JSON.parse(JSON.stringify(rest)) as EnemyRecord;
};

describe('2026-11-28 右侧攻击能力尺寸优先放射槽', () => {
  it('作者 59 同类三能力：全组同尺度、固定对称角、第一项略低于中线', () => {
    const { placements, issues } = solveRightAbilityLayout([
      'ability.steal',
      'ability.evolve',
      'ability.assassinate',
    ]);
    expect(issues).toEqual([]);
    const scales = placements.map((p) => p.box.width / (p.iconId === 'ability.steal' ? 96 : p.iconId === 'ability.evolve' ? 86 : 87));
    for (const scale of scales) expect(scale).toBeCloseTo(scales[0], 9);
    expect(scales[0]).toBeGreaterThanOrEqual(0.9);
    const tilt = placements[0].angle;
    expect(placements[1].angle - tilt).toBeCloseTo(RIGHT_ABILITY_HALF_ANGLE, 9);
    expect(tilt - placements[2].angle).toBeCloseTo(RIGHT_ABILITY_HALF_ANGLE, 9);
    expect(placements[0].center.y).toBeGreaterThanOrEqual(230.5 - 0.5);
    expect(placements[0].center.y).toBeLessThanOrEqual(270);
    expect(placements[1].center.y).toBeGreaterThan(placements[0].center.y);
    expect(placements[2].center.y).toBeLessThan(placements[0].center.y);
  });

  it('按数量整体缩放：1 项 100%，2／3 项组内同尺度且不逐个缩放', () => {
    expect(ABILITY_COUNT_SCALE[1]).toBe(1);
    expect(ABILITY_COUNT_SCALE[3]).toBeLessThan(1);
    const results = [
      solveRightAbilityLayout(['ability.fast']),
      solveRightAbilityLayout(['ability.fast', 'ability.brutal']),
      solveRightAbilityLayout(['ability.fast', 'ability.assassinate', 'ability.brutal']),
    ];
    results.forEach((result) => expect(result.issues).toEqual([]));
    expect(results[0].placements[0].box.width).toBe(100);
    for (const result of results.slice(1)) {
      const scale = result.placements[0].box.width / 100;
      for (const placement of result.placements) {
        const reference = placement.iconId === 'ability.fast' ? 100
          : placement.iconId === 'ability.assassinate' ? 87
            : 118;
        expect(placement.box.width).toBeCloseTo(reference * scale, 6);
      }
      expect(result.placements[0].box.width).toBeLessThanOrEqual(100);
    }
  });

  it('三项同时存在防御和声誉／派系时不产生跨区冲突', () => {
    const { vm } = buildEnemyViewModel({
      ...clean(),
      attackAbilities: ['ability.fast', 'ability.assassinate', 'ability.brutal'],
      defence: { resistances: ['fire', 'ice'], guard: 2, abilities: [] },
      rewards: { renown: 1, reputation: 1, sect: 'sect.element' },
      summons: [],
    });
    expect(vm.layoutIssues?.filter((issue) => issue.key === 'attackAbility')).toEqual([]);
  });
});

describe('2026-11-28 声誉伴生图标位于手腕／拇指夹角', () => {
  const envelopeTop = SUMMON_PAIR_BOXES[0].y;
  const envelopeBottom = SUMMON_PAIR_BOXES[1].y + SUMMON_PAIR_BOXES[1].height;

  it.each([
    ['sect.element'],
    ['sect.dark'],
    ['sect.council'],
  ] as const)('正／负声誉＋%s：左夹角锚点、尺寸优先且总高不超过 95px', (sectId) => {
    for (const reputation of [1, -1] as const) {
      const profile = resolveBottomProfile(['renown', 'reputation', 'sect'], 0, reputation, sectId)!;
      const rep = visibleBoundsOf(`reward.reputation.${reputation}`, profile.placements!.reputation)!;
      const sect = visibleBoundsOf(sectId, profile.placements!.sect)!;
      const union = unionBounds([rep.rect, sect.rect])!;
      const anchor = reputation > 0
        ? REPUTATION_COMPANION_ANCHORS.positive
        : REPUTATION_COMPANION_ANCHORS.negative;
      expect(Math.abs(sect.center.x - anchor.x)).toBeLessThanOrEqual(4);
      expect(Math.abs(sect.center.y - anchor.y)).toBeLessThanOrEqual(4);
      expect(sect.center.x).toBeLessThanOrEqual(290);
      expect(profile.placements!.sect.width).toBeGreaterThanOrEqual(80);
      expect(profile.placements!.sect.width).toBeLessThanOrEqual(96);
      expect(union.y).toBeGreaterThanOrEqual(envelopeTop);
      expect(union.y + union.height).toBeLessThanOrEqual(envelopeBottom);
      expect(union.height).toBeLessThanOrEqual(95);
    }
  });

  it.each([1, -1] as const)('声誉 %+d＋蛛网：同一夹角规则且尺寸优先', (reputation) => {
    const profile = resolveBottomProfile(['renown', 'reputation', 'web'], 0, reputation)!;
    const rep = visibleBoundsOf(`reward.reputation.${reputation}`, profile.placements!.reputation)!;
    const web = visibleBoundsOf('web', profile.placements!.web)!;
    const union = unionBounds([rep.rect, web.rect])!;
    const anchor = reputation > 0
      ? REPUTATION_COMPANION_ANCHORS.positive
      : REPUTATION_COMPANION_ANCHORS.negative;
    expect(Math.abs(web.center.x - anchor.x)).toBeLessThanOrEqual(4);
    expect(Math.abs(web.center.y - anchor.y)).toBeLessThanOrEqual(4);
    expect(profile.placements!.web.width).toBeGreaterThanOrEqual(60);
    expect(profile.placements!.web.width).toBeLessThanOrEqual(70);
    expect(union.y).toBeGreaterThanOrEqual(envelopeTop);
    expect(union.y + union.height).toBeLessThanOrEqual(envelopeBottom);
    expect(union.height).toBeLessThanOrEqual(95);
  });

  it.each([1, -1] as const)('声誉 %+d 始终在派系／蛛网上层', (reputation) => {
    for (const companion of [{ sect: 'sect.element' }, { spiderWebs: 1 }]) {
      const { vm } = buildEnemyViewModel({
        ...clean(),
        rewards: { renown: 2, reputation, ...companion },
      });
      const rep = vm.placements.find((p) => p.key === 'reputation')!;
      const other = vm.placements.find((p) => p.key === 'sect' || p.key === 'web')!;
      expect(rep.z).toBeGreaterThan(other.z);
      expect(vm.placements.indexOf(rep)).toBeGreaterThan(vm.placements.indexOf(other));
    }
  });
});
