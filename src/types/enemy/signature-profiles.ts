/**
 * 攻击/单能力的内容签名档位（作者 PSD quad 实测，2026-11-27）。
 *
 * 命中签名时以这些框作为尺寸与起始位置；其余 1／2／3 段走 attack-geometry
 * 的通用起点。2026-11-27 双段共线／圆界返修后，签名不再豁免真实凸包安全圆、
 * 双段实际可见中心共线与解叠约束；4 段以上未标定组合继续显式报告。
 */

import type { LayoutBox } from './layout';
import type { EnemyRecord } from '../../core/types';

export interface AttackSignature {
  id: string;
  elements: string[];
  /** 全局攻击能力集合（排序后比较）；缺省表示不限制 */
  abilities?: string[];
  /** 防御能力必须包含（如 65 的屏障） */
  defenceIncludes?: string[];
  boxes: LayoutBox[];
  source: string;
}

export const ATTACK_SIGNATURES: AttackSignature[] = [
  {
    id: '45-poison-3physical',
    elements: ['poison', 'physical', 'physical', 'physical'],
    boxes: [
      { x: 49, y: 86, width: 144, height: 156 },
      { x: 43, y: 211, width: 68, height: 84 },
      { x: 66, y: 265, width: 68, height: 84 },
      { x: 107, y: 307, width: 68, height: 84 },
    ],
    source: '45 圣甲虫群（大瘴气 + 三物理，既有特例保留）',
  },
  {
    id: '59-fire-ice-assassinate-steal-evolve',
    elements: ['fire', 'ice'],
    abilities: ['ability.assassinate', 'ability.steal', 'ability.evolve'],
    boxes: [
      { x: 35, y: 143, width: 127, height: 131 },
      { x: 36, y: 217, width: 127, height: 131 },
    ],
    source: '59 护法',
  },
  {
    id: '62-fire-incite-brutal-heavy',
    elements: ['fire'],
    abilities: ['ability.incite', 'ability.brutal', 'ability.heavy'],
    boxes: [{ x: 27, y: 180, width: 129, height: 133 }],
    source: '62 诵经团',
  },
  {
    id: '65-double-physical-steal-barrier',
    elements: ['physical', 'physical'],
    abilities: ['ability.steal'],
    defenceIncludes: ['def.barrier'],
    boxes: [
      { x: 54, y: 139, width: 85, height: 103 },
      { x: 54, y: 242, width: 85, height: 103 },
    ],
    source: '65 屏障 + 偷窃（跨区组合）',
  },
  {
    id: '13-fire-ice',
    elements: ['fire', 'ice'],
    boxes: [
      { x: 33, y: 131, width: 127, height: 131 },
      { x: 34, y: 212, width: 127, height: 131 },
    ],
    source: '13 双头骷髅兵',
  },
  {
    id: '68-fire-ice-physical',
    elements: ['fire', 'ice', 'physical'],
    boxes: [
      { x: 40, y: 116, width: 129, height: 133 },
      { x: 23, y: 181, width: 129, height: 133 },
      { x: 102, y: 268, width: 85, height: 103 },
    ],
    source: '68 诡异人偶（作者尺寸；2026-11-27 已验收安全槽位）',
  },
  {
    id: '75-fire-coldfire-ice',
    elements: ['fire', 'coldfire', 'ice'],
    boxes: [
      { x: 47, y: 101, width: 132, height: 137 },
      { x: 27, y: 187, width: 132, height: 137 },
      { x: 87, y: 256, width: 132, height: 137 },
    ],
    source: '75 龙骑兵（作者尺寸；2026-11-27 已验收安全槽位）',
  },
  {
    id: '18-3physical',
    elements: ['physical', 'physical', 'physical'],
    boxes: [
      { x: 69, y: 107, width: 80, height: 98 },
      { x: 46, y: 189, width: 80, height: 98 },
      { x: 75, y: 271, width: 80, height: 98 },
    ],
    source: '18 恶饿鹅（作者尺寸；2026-11-27 已验收安全槽位）',
  },
];

export function findAttackSignature(record: EnemyRecord): AttackSignature | undefined {
  const elements = record.attacks.map((a) => a.element);
  const abilities = [...record.attackAbilities].sort().join(',');
  return ATTACK_SIGNATURES.find((sig) => {
    if (sig.elements.length !== elements.length) return false;
    if (sig.elements.some((e, i) => e !== elements[i])) return false;
    if (sig.abilities && [...sig.abilities].sort().join(',') !== abilities) return false;
    if (sig.defenceIncludes?.some((d) => !record.defence.abilities.includes(d))) return false;
    return true;
  });
}

/**
 * 65 单偷窃 + 屏障的跨区避障锚点（作者旧卡）。
 * ⚠ 2026-11-27 作者验收后：自动布局不再使用该偏轴锚点（中槽必须 y=230.5）；
 * 仅作为显式 legacy overrides 的参考值保留，见 `docs/修改施工单_敌人Token混合攻击与中轴续修_2026-11-27.md`。
 */
export const STEAL_WITH_BARRIER_ANCHOR: LayoutBox = { x: 270, y: 277, width: 96, height: 96 };
