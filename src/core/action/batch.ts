/** 行动卡批量导出：正面 + 背面，JPG 300 DPI，份数连续编号。 */

import { renderActionExport } from './renderer';
import type { ActionAssetStore } from './renderer';
import type { ActionRecord } from './types';
import { CARD_BACK_ASSET, backDataUrl, buildFrontBackZip, drawBackCanvas, frontBackFolders, type FrontBackItem } from '../export-pair';

interface ActionBatchManifest {
  version: 2;
  mode: 'trim' | 'bleed';
  size: number;
  format: 'jpg';
  dpi: number;
  folders: { front: string; back: string };
  records: { number: string; title: string; index: number; frontPath: string; backPath: string }[];
  skipped: { number: string; reason: string }[];
}

export async function buildActionBatch(
  records: ActionRecord[],
  assets: ActionAssetStore,
  mode: 'trim' | 'bleed',
  createCanvas: (w: number, h: number) => any,
): Promise<{ data: Uint8Array; manifest: ActionBatchManifest }> {
  const manifest: ActionBatchManifest = {
    version: 2,
    mode,
    size: 0,
    format: 'jpg',
    dpi: 300,
    folders: frontBackFolders(),
    records: [],
    skipped: [],
  };
  const pairs: FrontBackItem[] = [];
  const back = assets.get(CARD_BACK_ASSET) as unknown as { width: number; height: number } | undefined;

  for (const record of records) {
    try {
      const result = renderActionExport(record, assets, mode, createCanvas);
      manifest.size = result.size;
      // 成品 750×1050、出血 822×1122，与正面尺寸一致
      const size = mode === 'trim' ? { width: 750, height: 1050 } : { width: 822, height: 1122 };
      const backData = back ? backDataUrl(drawBackCanvas(createCanvas, size, back as never)) : result.dataUrl;
      pairs.push({
        number: record.number,
        title: record.title,
        frontDataUrl: result.dataUrl,
        backDataUrl: backData,
        copies: record.quantity ?? 1,
      });
    } catch (e) {
      manifest.skipped.push({ number: record.number, reason: (e as Error).message });
    }
  }

  const zip = await buildFrontBackZip(pairs);
  for (const file of zip.files) {
    manifest.records.push({
      number: file.number,
      title: file.title,
      index: file.index,
      frontPath: file.frontPath,
      backPath: file.backPath,
    });
  }
  return { data: zip.data, manifest };
}
