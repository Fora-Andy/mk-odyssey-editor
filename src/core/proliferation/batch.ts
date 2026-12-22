/** 增生卡批量 JPG 导出（正反面）；打包统一走 card-jpg-batch。 */

import { buildCardJpgBatch, type CardJpgBatchManifest, type CardJpgBatchMode } from '../card-jpg-batch';
import {
  renderProliferationBack,
  renderProliferationCard,
  type ProliferationAssetStore,
} from './renderer';
import { PROLIFERATION_TRIM } from './template';
import type { ProliferationRecord } from './types';

function cropTrim(canvas: any, createCanvas: (w: number, h: number) => any): any {
  const trimmed = createCanvas(PROLIFERATION_TRIM.width, PROLIFERATION_TRIM.height);
  const ctx = trimmed.getContext('2d') as CanvasRenderingContext2D;
  ctx.drawImage(canvas, -PROLIFERATION_TRIM.x, -PROLIFERATION_TRIM.y);
  return trimmed;
}

export async function buildProliferationBatch(
  records: readonly ProliferationRecord[],
  assets: ProliferationAssetStore,
  mode: CardJpgBatchMode,
  createCanvas: (w: number, h: number) => any,
): Promise<{ data: Uint8Array; manifest: CardJpgBatchManifest }> {
  return buildCardJpgBatch('proliferation', records, mode, (record) => {
    const front = renderProliferationCard(record, assets, createCanvas).canvas;
    const back = renderProliferationBack(record, assets, createCanvas).canvas;
    if (mode === 'bleed') return { front, back };
    return { front: cropTrim(front, createCanvas), back: cropTrim(back, createCanvas) };
  });
}
