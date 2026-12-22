import type { ActionRecord } from '../../core/action/types';
import {
  ACTION_BADGE_ASSET,
  ACTION_FRAME_ASSET,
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

/**
 * 批量导出会混有不同颜色 / 基础或高级 / 角色或等级角标，必须一次预载所有静态牌框素材。
 * 之前批量只补了行内图标和角标，其他颜色/等级的牌框、文本框没进素材库，导出会掉进绿色兜底。
 */
export function actionBatchAssetPaths(records: ActionRecord[] = []): string[] {
  const recordIcons = records.flatMap((record) => (record.icons ?? []).map((icon) => icon.assetId));
  return [
    ...Object.values(ACTION_FRAME_ASSET),
    ...Object.values(ACTION_FRAME_BACK_ASSET),
    ...Object.values(ACTION_FRAME_PANEL_ASSET),
    ...Object.values(ADVANCED_ACTION_PANEL_ASSET),
    ...Object.values(TIMING_ASSET),
    ...ACTION_ICON_ASSETS,
    ...INLINE_ICONS.map((icon) => icon.asset),
    ...Object.values(ACTION_BADGE_ASSET).flatMap((group) => Object.values(group)),
    ...recordIcons,
    CARD_BACK_ASSET,
  ];
}
