/** 召唤板块：示例记录（组合式：地形 + 地点 + 边 + 特性）。 */

import type { SummonTileRecord } from '../core/summon/types';

export const SUMMON_TILE_SAMPLES: SummonTileRecord[] = [
  {
    schemaVersion: 1,
    id: 'summon-plain-1',
    number: '1',
    title: '平原 · 魔法林地',
    color: 'green',
    terrain: 'plain',
    location: '魔法林地',
    edges: [{ wall: 'wall' }, null, { marker: 'green1' }, null, null, null],
    traits: {},
    notes: '组合示例：平原 + 魔法林地，右边城墙、左下绿 1',
  },
  {
    schemaVersion: 1,
    id: 'summon-forest-2',
    number: '2',
    title: '森林 · 蜘蛛巢穴',
    color: 'green',
    terrain: 'forest',
    location: '蜘蛛巢穴',
    edges: [null, null, null, { wall: 'ice' }, { marker: 'brown0' }, null],
    traits: { ambush: true },
    notes: '组合示例：森林 + 蜘蛛巢穴 + 伏击',
  },
  {
    schemaVersion: 1,
    id: 'summon-desert-3',
    number: '3',
    title: '沙漠 · 金字塔',
    color: 'brown',
    terrain: 'desert',
    location: '金字塔',
    edges: [{ wall: 'fire_diag' }, null, null, null, null, { wall: 'wind_vert' }],
    traits: { pursuit: true },
    notes: '组合示例：沙漠 + 金字塔 + 追击',
  },
  {
    schemaVersion: 1,
    id: 'summon-waste-4',
    number: '4',
    title: '废土 · 遗迹',
    color: 'gray',
    terrain: 'waste',
    location: '遗迹',
    edges: [{ marker: 'blue0' }, { wall: 'wall' }, null, null, null, null],
    traits: {},
    notes: '组合示例：废土 + 遗迹',
  },
];
