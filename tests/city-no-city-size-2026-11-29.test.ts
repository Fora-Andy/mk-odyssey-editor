import { describe, expect, it } from 'vitest';
import { visibleBoundsOf } from '../src/core/geometry';
import { buildDefenceLayout } from '../src/types/enemy/defence-layout';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { GHOST, SKELETON_TWINS } from '../src/data/enemies';

const maxVisible = (iconId: string, box: { x: number; y: number; width: number; height: number }) => {
  const bounds = visibleBoundsOf(iconId, box);
  return bounds ? Math.max(bounds.rect.width, bounds.rect.height) : 0;
};

describe('2026-11-29 城防 / 无城防尺寸归一', () => {
  it('默认城防与无城防的可见大小都约 70px', () => {
    const city = buildDefenceLayout({ resistances: [], abilities: [], cityDefence: 3 });
    const noCity = buildDefenceLayout({ resistances: [], abilities: [], fakeCityDefence: true });
    const cityPlacement = city.placements.find((p) => p.iconId === 'def.city')!;
    const noCityPlacement = noCity.placements.find((p) => p.iconId === 'def.noCity')!;
    const citySize = maxVisible(cityPlacement.iconId, cityPlacement.box);
    const noCitySize = maxVisible(noCityPlacement.iconId, noCityPlacement.box);
    expect(citySize).toBeGreaterThan(69);
    expect(citySize).toBeLessThan(71);
    expect(noCitySize).toBeGreaterThan(69);
    expect(noCitySize).toBeLessThan(71);
    expect(Math.abs(citySize - noCitySize)).toBeLessThan(1);
  });

  it('旧卡 34×44 城防和 99×99 无城防 override 也归一到约 70px', () => {
    const cityRecord = {
      ...GHOST,
      defence: { resistances: [], abilities: [], cityDefence: 3 },
      overrides: [{ key: 'def.0', x: 300, y: 100, width: 34, height: 44 }],
    };
    const cityVm = buildEnemyViewModel(cityRecord);
    const city = cityVm.vm.placements.find((p) => p.iconId === 'def.city')!;
    expect(maxVisible(city.iconId, city)).toBeCloseTo(70, 0);

    const noCity = buildEnemyViewModel(SKELETON_TWINS).vm.placements.find((p) => p.key === 'fakeCity.noCity')!;
    expect(noCity.iconId).toBe('def.noCity');
    expect(maxVisible(noCity.iconId, noCity)).toBeCloseTo(70, 0);
  });
});
