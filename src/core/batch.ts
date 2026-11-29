/** 批量导出：逐条渲染 → 冲压 → ZIP + manifest。 */

import JSZip from 'jszip';
import { buildManifest, exportRelPath, findPathCollisions, type ExportItem, type ExportManifest } from './export';
import { domCanvasFactory, renderPunch, renderBleedPage, type CanvasFactory } from './render-canvas';
import type { AssetStore } from './renderer';
import type { PunchMode } from './punch';
import type { EnemyRecord } from './types';
import { buildEnemyViewModel } from '../types/enemy/adapter';

export interface BatchOptions {
  mode: PunchMode;
  dpi: number;
}

export interface BatchResult {
  data: Uint8Array;
  manifest: ExportManifest;
  items: ExportItem[];
}

export async function buildBatch(
  records: EnemyRecord[],
  assets: AssetStore,
  options: BatchOptions,
  createCanvas: CanvasFactory = domCanvasFactory,
): Promise<BatchResult> {
  const skipped: ExportManifest['skipped'] = [];
  const planned: { record: EnemyRecord; path: string }[] = [];
  for (const record of records) {
    if (record.output?.enabled === false) continue;
    const issues = buildEnemyViewModel(record).vm.layoutIssues ?? [];
    if (issues.length > 0 && record.layoutMode !== 'manual') {
      skipped.push({
        id: record.id,
        number: record.number,
        name: record.name,
        reason: `未标定布局：${issues.map((i) => i.reason).join('；')}`,
      });
      continue;
    }
    planned.push({ record, path: exportRelPath(record, options) });
  }

  const collisions = findPathCollisions(planned);
  if (collisions.length) {
    throw new Error(`导出文件名冲突：${collisions.join('；')}`);
  }

  const zip = new JSZip();
  const items: ExportItem[] = [];

  for (const { record, path } of planned) {
    try {
      const result = options.mode === 'bleed'
        ? renderBleedPage(record, assets, createCanvas)
        : renderPunch(record, assets, options, createCanvas);
      const { dataUrl, warnings } = result;
      if (!dataUrl) throw new Error('渲染结果为空');
      zip.file(path, dataUrl.slice(dataUrl.indexOf(',') + 1), { base64: true });
      items.push({
        id: record.id,
        number: record.number,
        name: record.name,
        path,
        warnings,
        layoutMode: record.layoutMode ?? 'auto',
      });
    } catch (e) {
      skipped.push({ id: record.id, number: record.number, name: record.name, reason: (e as Error).message });
    }
  }

  const manifest = buildManifest(options, items, skipped);
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  const data = await zip.generateAsync({ type: 'uint8array' });
  return { data, manifest, items };
}

export function downloadText(text: string, fileName: string, type = 'application/json'): void {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadBlob(data: Uint8Array, fileName: string, type = 'application/zip'): void {
  const bytes = new Uint8Array(data);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

