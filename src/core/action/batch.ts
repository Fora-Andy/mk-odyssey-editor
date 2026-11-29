/** 行动卡批量导出：成品/出血 ZIP + manifest。 */

import JSZip from 'jszip';
import { renderActionExport } from './renderer';
import type { ActionAssetStore } from './renderer';
import type { ActionRecord } from './types';
import { sanitizeFileName } from '../export';

export interface ActionBatchManifest {
  version: 1;
  mode: 'trim' | 'bleed';
  size: number;
  records: { number: string; title: string; path: string }[];
  skipped: { number: string; reason: string }[];
}

export async function buildActionBatch(
  records: ActionRecord[],
  assets: ActionAssetStore,
  mode: 'trim' | 'bleed',
  createCanvas: (w: number, h: number) => any,
): Promise<{ data: Uint8Array; manifest: ActionBatchManifest }> {
  const zip = new JSZip();
  const manifest: ActionBatchManifest = { version: 1, mode, size: 0, records: [], skipped: [] };

  for (const record of records) {
    try {
      const result = renderActionExport(record, assets, mode, createCanvas);
      manifest.size = result.size;
      const path = `行动卡/${record.colorSet}/${sanitizeFileName(record.number)}_${sanitizeFileName(
        record.title,
      )}_${mode}_${result.size}.png`;
      zip.file(path, result.dataUrl.split(',')[1], { base64: true });
      manifest.records.push({ number: record.number, title: record.title, path });
    } catch (e) {
      manifest.skipped.push({ number: record.number, reason: (e as Error).message });
    }
  }

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  const data = await zip.generateAsync({ type: 'uint8array' });
  return { data, manifest };
}
