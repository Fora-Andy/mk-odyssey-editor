/** 行动卡批量导出：只负责行动卡自己的正反面绘制，打包统一走 card-jpg-batch。 */

import { renderActionExport } from './renderer';
import type { ActionAssetStore } from './renderer';
import type { ActionRecord } from './types';
import { buildCardJpgBatch, type CardJpgBatchMode, type CardJpgBatchManifest } from '../card-jpg-batch';
import { CARD_BACK_ASSET, drawBackCanvas } from '../export-pair';

export async function buildActionBatch(
  records: ActionRecord[],
  assets: ActionAssetStore,
  mode: CardJpgBatchMode,
  createCanvas: (w: number, h: number) => any,
): Promise<{ data: Uint8Array; manifest: CardJpgBatchManifest }> {
  const back = assets.get(CARD_BACK_ASSET) as unknown as { width: number; height: number } | undefined;
  return buildCardJpgBatch('action', records, mode, (record) => {
    const result = renderActionExport(record, assets, mode, createCanvas);
    const size = { width: result.canvas.width, height: result.canvas.height };
    const backCanvas = back ? drawBackCanvas(createCanvas, size, back as never) : result.canvas;
    return { front: result.canvas, back: backCanvas };
  });
}
