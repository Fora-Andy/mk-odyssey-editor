/** 增生卡模板：822×1122，四色牌框 + 四色背景 + 通用背面。 */

import type {
  ProliferationColorSet,
  ProliferationPunishment,
  ProliferationReward,
} from './types';

export const PROLIFERATION_SIZE = { width: 822, height: 1122 };

/** 标注牌面尺寸与行动卡一致，方便后续沿用同一套裁切/出血流程。 */
export const PROLIFERATION_TRIM = { x: 36, y: 36, width: 750, height: 1050 };

/** 作者提供的四个增生牌框（822×1122，仅下半部有内容，上部透明）。 */
export const PROLIFERATION_FRAME_ASSET: Record<ProliferationColorSet, string> = {
  green: 'proliferation/frames/green.png',
  blue: 'proliferation/frames/blue.png',
  white: 'proliferation/frames/white.png',
  red: 'proliferation/frames/red.png',
};

/** 作者提供的四张增生背景（822×1122，整张不透明）。 */
export const PROLIFERATION_BACKGROUND_ASSET: Record<ProliferationColorSet, string> = {
  green: 'proliferation/backgrounds/green.png',
  blue: 'proliferation/backgrounds/blue.png',
  white: 'proliferation/backgrounds/white.png',
  red: 'proliferation/backgrounds/red.png',
};

/** 增生卡的通用背面（822×1122，与正面同时显示）。 */
export const PROLIFERATION_BACK_ASSET = 'proliferation/back.png';

/** 奖励图标：复用敌人素材里的声誉图标；位置/尺寸按 `增生.psd` 的「声誉+3」智能对象。 */
export const PROLIFERATION_REWARD_ASSET: Record<ProliferationReward, string> = {
  'reputation+3': 'enemy/icons/reputation_plus3.png',
};
export const PROLIFERATION_REWARD_LABEL: Record<ProliferationReward, { zh: string; en: string }> = {
  'reputation+3': { zh: '声誉+3', en: 'Reputation +3' },
};
/** 正面左下角宝箱上方。 */
export const PROLIFERATION_REWARD_BOX = { x: 124, y: 904, width: 55, height: 57 };

/** 惩罚图标：复用敌人素材里的声誉图标；位置/尺寸按 `增生.psd` 背面的 Thumbs - down 层。 */
export const PROLIFERATION_PUNISHMENT_ASSET: Record<ProliferationPunishment, string> = {
  'reputation-3': 'enemy/icons/reputation_minus3.png',
};
export const PROLIFERATION_PUNISHMENT_LABEL: Record<ProliferationPunishment, { zh: string; en: string }> = {
  'reputation-3': { zh: '声誉-3', en: 'Reputation -3' },
};
/** 背面右下角陷阱上方。 */
export const PROLIFERATION_PUNISHMENT_BOX = { x: 634, y: 897, width: 75, height: 82 };

/** 标题牌中心按 `增生.psd` 的文本层实测：x=411.3，y=621.5。 */
export const PROLIFERATION_TITLE = { x: 411.3, y: 621.5 };

/** 标题使用作者指定的「怨霊」字体，纯红色；字号按 PSD 41.67px。 */
export const PROLIFERATION_TITLE_TEXT = {
  fontFamily: 'onryou',
  size: 42,
  minSize: 26,
  maxWidth: 420,
  color: '#ff0000',
};

/** 插画在标题牌附近羽化，中线和标题中心一致；上下各 26px 与行动卡同规则。 */
export const PROLIFERATION_ART_FADE_CENTER = PROLIFERATION_TITLE.y;
export const PROLIFERATION_ART_FADE = { start: 595, end: 648 };

export const PROLIFERATION_COLOR_LABEL: Record<ProliferationColorSet, { zh: string; en: string }> = {
  green: { zh: '绿', en: 'Green' },
  blue: { zh: '蓝', en: 'Blue' },
  white: { zh: '白', en: 'White' },
  red: { zh: '红', en: 'Red' },
};
