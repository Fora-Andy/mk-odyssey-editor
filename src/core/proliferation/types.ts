/** 增生卡（作者 DIY 扩展新增卡种）：与行动卡同规格的 822×1122 竖卡，四色牌框。 */

export type ProliferationColorSet = 'green' | 'blue' | 'white' | 'red';

export const PROLIFERATION_COLOR_SETS: ProliferationColorSet[] = ['green', 'blue', 'white', 'red'];

/** 宝箱上方的奖励标志；当前只有声誉+3，后续可在同一枚举里扩充。 */
export const PROLIFERATION_REWARDS = ['reputation+3'] as const;
export type ProliferationReward = (typeof PROLIFERATION_REWARDS)[number];

/** 陷阱上方的惩罚标志；当前只有声誉-3。 */
export const PROLIFERATION_PUNISHMENTS = ['reputation-3'] as const;
export type ProliferationPunishment = (typeof PROLIFERATION_PUNISHMENTS)[number];

export interface ProliferationArt {
  assetId: string;
  dataUrl?: string;
  offsetX?: number;
  offsetY?: number;
  scale?: number;
  /** 作者 PSD 完整插画层：按图层边界 1:1 摆放（缺省时退回铺满裁切） */
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

export interface ProliferationRecord {
  schemaVersion: 1;
  id: string;
  number: string;
  title: string;
  colorSet: ProliferationColorSet;
  /** 打印份数；默认 1 */
  quantity?: number;
  art?: ProliferationArt;
  /** 正面左下宝箱上方的奖励标志；缺省 = 无。 */
  reward?: ProliferationReward;
  /** 背面右下陷阱上方的惩罚标志；缺省 = 无。 */
  punishment?: ProliferationPunishment;
}
