/** 设计画布与颜色口径（施工单 §2.4 / §5.1） */

import type { EnemyColor } from './types';

/** 敌人设计画布为 461 × 461，含出血；预览也用它 */
export const DESIGN_SIZE = 461;

/** 五色底：取自既有 PSD 合成图的四角像素 */
export const COLOR_HEX: Record<EnemyColor, string> = {
  green: '#BFCA64',
  brown: '#C1A575',
  purple: '#72579E',
  gray: '#959998',
  red: '#AB5A4B',
  wreckage: '#5B7F66',
};

export const COLOR_LABEL: Record<EnemyColor, string> = {
  green: '绿',
  brown: '棕',
  purple: '紫',
  gray: '灰',
  red: '红',
  wreckage: '残骸',
};

/** 英文界面导出路径用的颜色名（与界面 COLOR_LABEL 的英文一致）。 */
export const COLOR_LABEL_EN: Record<EnemyColor, string> = {
  green: 'Green',
  brown: 'Brown',
  purple: 'Purple',
  gray: 'Gray',
  red: 'Red',
  wreckage: 'Wreckage',
};
