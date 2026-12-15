import type { ActionRecord } from '../../core/action/types';
import {
  ACTION_FRAME_BACK_ASSET,
  ACTION_FRAME_PANEL_ASSET,
  ACTION_ICON_ASSETS,
  ADVANCED_ACTION_PANEL_ASSET,
  actionRankAsset,
} from '../../core/action/template';
import { INLINE_ICONS } from '../../core/cards/inline-icons';
import { TIMING_ASSET } from '../../core/cards/template';
import { CARD_BACK_ASSET } from '../../core/export-pair';
import { CARD_TEMPLATE_PAGE_ASSET } from '../../core/cards/export-psd';

/**
 * 行动卡工作区进入/切换记录时要预载的素材。
 * 行内图标必须在这里，否则富文本正文会保留空白宽度、不画图片。
 */
export function actionPreviewAssetPaths(record: ActionRecord, badgeAssetKey: string): string[] {
  const assets = [
    ACTION_FRAME_BACK_ASSET[record.colorSet],
    (record.tier ?? 'basic') === 'advanced'
      ? ADVANCED_ACTION_PANEL_ASSET[record.colorSet]
      : ACTION_FRAME_PANEL_ASSET[record.colorSet],
    ...Object.values(TIMING_ASSET),
    ...ACTION_ICON_ASSETS,
    ...INLINE_ICONS.map((icon) => icon.asset),
    CARD_TEMPLATE_PAGE_ASSET,
  ];
  if (badgeAssetKey) assets.push(badgeAssetKey);
  if ((record.tier ?? 'basic') === 'advanced') {
    const rankAsset = actionRankAsset(record.rank ?? 'none');
    if (rankAsset) assets.push(rankAsset);
  }
  assets.push(CARD_BACK_ASSET);
  return assets;
}
