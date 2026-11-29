/** 敌人 Token 布局档位（来自作者 PSD 实测）。
 *
 * 2026-11-27 三区域返修后：
 *   - 攻击段参考几何见 attack-geometry.ts / signature-profiles.ts（本文件不再保存攻击框）；
 *   - 右侧能力槽位见 ability-geometry.ts；
 *   - 底部双召唤见 bottom-profiles.ts。
 * 本文件只保留已验收的护甲/抗性/防御/顶部锚点。
 */

export interface LayoutBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayoutIssue {
  key: string;
  iconId?: string;
  reason: string;
  combination: string;
}

/** 遁逸双甲（作者 50 圣水蜘蛛）。 */
export const ESCAPE_MAIN_ANCHOR: LayoutBox = { x: 145, y: 39, width: 123, height: 118 };
export const ESCAPE_SECOND_ANCHOR: LayoutBox = { x: 224, y: 64, width: 84, height: 81 };

// 城防／无城防／守卫及左右防御固定槽统一见 defence-layout.ts。
// 屏障已归入右侧全局攻击能力，不再保留顶部 DEFENCE_ANCHORS 遗留锚点。

/** 上方抗性组合：01 双抗、65 三抗（允许层叠，按数据顺序） */
export const RESIST_ANCHORS: Record<number, LayoutBox[]> = {
  1: [{ x: 248, y: 64, width: 82, height: 75 }],
  2: [
    { x: 248, y: 64, width: 82, height: 75 },
    { x: 277, y: 79, width: 91, height: 87 },
  ],
  3: [
    { x: 268, y: 54, width: 77, height: 73 },
    { x: 251, y: 84, width: 69, height: 63 },
    { x: 291, y: 87, width: 63, height: 62 },
  ],
};
