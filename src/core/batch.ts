/** 批量导出：逐条渲染 → 正面 + 背面 → ZIP + manifest。 */

import { buildManifest, type ExportItem, type ExportManifest } from './export';
import { backDataUrl, buildFrontBackZip, type FrontBackItem } from './export-pair';
import { drawEnemyBackCanvas, enemyBackAsset } from './enemy-back';
import { domCanvasFactory, renderPunch, renderBleedPage, type CanvasFactory } from './render-canvas';
import type { AssetStore } from './renderer';
import { punchSizePx, type PunchMode } from './punch';
import { CIRCLE_TEMPLATE } from './template-bleed';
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

/** 导出画布尺寸：裁切为正方形，出血用 Circle Tiles 模板页 */
export function exportCanvasSize(
  mode: PunchMode,
  dpi: number,
): { width: number; height: number } {
  if (mode === 'bleed') return { width: CIRCLE_TEMPLATE.width, height: CIRCLE_TEMPLATE.height };
  const size = punchSizePx('cut', dpi);
  return { width: size, height: size };
}

export async function buildBatch(
  records: EnemyRecord[],
  assets: AssetStore,
  options: BatchOptions,
  createCanvas: CanvasFactory = domCanvasFactory,
): Promise<BatchResult> {
  const skipped: ExportManifest['skipped'] = [];
  const planned: { record: EnemyRecord; size: { width: number; height: number } }[] = [];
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
    planned.push({ record, size: exportCanvasSize(options.mode, options.dpi) });
  }

  const items: ExportItem[] = [];
  const pairs: FrontBackItem[] = [];
  for (const { record, size } of planned) {
    try {
      const result = options.mode === 'bleed'
        ? renderBleedPage(record, assets, createCanvas)
        : renderPunch(record, assets, options, createCanvas);
      const { dataUrl, warnings } = result;
      if (!dataUrl) throw new Error('渲染结果为空');
      const backPath = enemyBackAsset(record.color, !!record.rewards?.spiderWebs);
      const back = assets.get(backPath) as unknown as { width: number; height: number } | undefined;
      const backData = back
        ? backDataUrl(drawEnemyBackCanvas(createCanvas, record, options.mode, options.dpi, back as never, size))
        : dataUrl;
      pairs.push({
        key: record.id,
        number: record.number,
        title: record.name,
        frontDataUrl: dataUrl,
        backDataUrl: backData,
        copies: record.quantity ?? 1,
      });
      items.push({
        id: record.id,
        number: record.number,
        name: record.name,
        path: '',
        warnings,
        layoutMode: record.layoutMode ?? 'auto',
      });
    } catch (e) {
      skipped.push({ id: record.id, number: record.number, name: record.name, reason: (e as Error).message });
    }
  }

  const manifest = buildManifest(options, items, skipped);
  const zip = await buildFrontBackZip(pairs, manifest as unknown as Record<string, unknown>);
  const byKey = new Map<string, (typeof zip.files)[number]>();
  for (const file of zip.files) {
    const key = file.key ?? `${file.number}:${file.index}`;
    if (!byKey.has(key)) byKey.set(key, file);
  }
  for (const item of items) {
    const file = byKey.get(item.id) ?? zip.files.find((f) => f.number === item.number);
    if (file) item.path = file.frontPath;
  }
  return { data: zip.data, manifest, items };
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
