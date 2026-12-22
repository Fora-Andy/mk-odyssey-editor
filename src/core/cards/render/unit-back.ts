/** 奥德赛部队背面：当前先用普通/精英通用部队卡背景占位，专用背面与信息后续接入。 */

import { PORTRAIT_SIZE, odysseyUnitBackAsset } from '../template';
import type { UnitRecord } from '../types';
import type { CardAssetStore, CardRenderResult, CanvasFactory } from './shared';

export function renderOdysseyUnitBack(
  record: UnitRecord,
  createCanvas: CanvasFactory,
  assets?: CardAssetStore,
): CardRenderResult {
  const warnings: string[] = [];
  const { width, height } = PORTRAIT_SIZE;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, width, height);
  const assetPath = odysseyUnitBackAsset(record.tier);
  const image = assets?.get(assetPath);
  if (image) {
    ctx.drawImage(image as never, 0, 0, width, height);
  } else {
    warnings.push(`缺少奥德赛部队背面：${assetPath}`);
    ctx.fillStyle = '#1e1e1e';
    ctx.fillRect(0, 0, width, height);
  }
  return { canvas, warnings };
}
