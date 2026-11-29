/** 右侧全局攻击能力组合档位（作者 PSD / overrides 实测）。
 *
 * ⚠ 2026-11-27 起：本表只保留图标参考尺寸与旧卡资料，**不再是无覆盖自动布局的
 * 位置真源**。自动布局固定按“第 1 项中、第 2 项下、第 3 项上”由
 * ability-geometry.ts 求解；旧卡的固定坐标只能通过显式 overrides 保留。
 */

import type { LayoutBox } from './layout';

export interface AbilityProfile {
  icons: string[];
  boxes: Record<string, LayoutBox>;
}

export const ABILITY_PROFILES: AbilityProfile[] = [
  {
    icons: ['ability.assassinate', 'ability.brutal'],
    boxes: {
      'ability.assassinate': { x: 325, y: 145, width: 87, height: 93 },
      'ability.brutal': { x: 309, y: 228, width: 117, height: 117 },
    },
  },
  {
    icons: ['ability.assassinate', 'ability.steal', 'ability.evolve'],
    boxes: {
      'ability.assassinate': { x: 328, y: 143, width: 87, height: 93 },
      'ability.steal': { x: 313, y: 226, width: 96, height: 96 },
      'ability.evolve': { x: 313, y: 292, width: 86, height: 86 },
    },
  },
  {
    icons: ['ability.incite', 'ability.brutal', 'ability.heavy'],
    boxes: {
      'ability.incite': { x: 316, y: 145, width: 92, height: 80 },
      'ability.brutal': { x: 308, y: 216, width: 118, height: 118 },
      'ability.heavy': { x: 277, y: 299, width: 95, height: 96 },
    },
  },
  {
    icons: ['ability.brutal', 'ability.poison'],
    boxes: {
      'ability.brutal': { x: 340, y: 171, width: 79, height: 118 },
      'ability.poison': { x: 315, y: 250, width: 74, height: 116 },
    },
  },
  {
    icons: ['ability.fast', 'ability.steal'],
    boxes: {
      'ability.fast': { x: 297, y: 270, width: 100, height: 103 },
      'ability.steal': { x: 324, y: 188, width: 92, height: 92 },
    },
  },
  {
    icons: ['ability.assassinate', 'ability.steal'],
    boxes: {
      'ability.assassinate': { x: 309, y: 138, width: 87, height: 93 },
      'ability.steal': { x: 307, y: 233, width: 86, height: 86 },
    },
  },
  {
    icons: ['ability.fast', 'ability.incite'],
    boxes: {
      'ability.fast': { x: 284, y: 282, width: 100, height: 103 },
      'ability.incite': { x: 316, y: 214, width: 92, height: 80 },
    },
  },
  {
    icons: ['ability.incite', 'ability.steal'],
    boxes: {
      'ability.incite': { x: 317, y: 206, width: 92, height: 80 },
      'ability.steal': { x: 270, y: 277, width: 96, height: 96 },
    },
  },
  {
    icons: ['ability.heavy', 'ability.poison'],
    boxes: {
      'ability.poison': { x: 313, y: 269, width: 63, height: 99 },
      'ability.heavy': { x: 330, y: 196, width: 86, height: 87 },
    },
  },
  {
    icons: ['ability.assassinate', 'ability.brutal', 'ability.incite'],
    boxes: {
      'ability.brutal': { x: 328, y: 113, width: 79, height: 118 },
      'ability.assassinate': { x: 333, y: 201, width: 87, height: 93 },
      'ability.incite': { x: 283, y: 287, width: 91, height: 79 },
    },
  },
  {
    icons: ['ability.assassinate', 'ability.incite', 'ability.paralyse'],
    boxes: {
      'ability.paralyse': { x: 319, y: 188, width: 95, height: 115 },
      'ability.assassinate': { x: 318, y: 119, width: 87, height: 93 },
      'ability.incite': { x: 274, y: 296, width: 92, height: 80 },
    },
  },
];

export function findAbilityProfile(icons: string[]): AbilityProfile | undefined {
  const key = [...icons].sort().join(',');
  return ABILITY_PROFILES.find((p) => [...p.icons].sort().join(',') === key);
}

