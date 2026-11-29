import type { ActionRecord } from '../core/action/types';

export const ACTION_SAMPLES: ActionRecord[] = [
  {
    schemaVersion: 1,
    id: 'action-green-move',
    number: 'A01',
    title: '行进',
    colorSet: 'green',
    rank: 'I',
    tier: 'basic',
    badge: { kind: 'none' },
    timings: ['movement'],
    basicText: '移动力2',
    powerText: '移动力4',
    notes: '示例：绿 I 行进',
  },
  {
    schemaVersion: 1,
    id: 'action-blue-resolve',
    number: 'A02',
    title: '决心',
    colorSet: 'blue',
    rank: 'II',
    tier: 'advanced',
    timings: ['combat', 'heal'],
    basicText: '攻击2，格挡2，\n或者支付一点蓝色魔力以获得格挡5。',
    powerText: '治疗并重整你的1、2（魔力近乎枯竭时）\n或3（魔力完全枯竭时）级部队。',
    icons: [
      { assetId: 'action/icons/combat.png', x: 65, y: 69, width: 69, height: 68 },
      { assetId: 'action/icons/heal.png', x: 58, y: 165, width: 71, height: 92 },
      { assetId: 'action/icons/heavy.png', x: 550, y: 701, width: 35, height: 36 },
    ],
    notes: '示例：蓝 II 决心',
  },
];
