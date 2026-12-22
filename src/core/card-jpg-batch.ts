/**
 * 卡牌批量 JPG 导出（行动 / 法术 / 神器 / 部队 / 增生共用）。
 *
 * 各卡种只负责把自己的「正面 822×1122（或成品 750×1050）」和背面画出来；
 * 份数展开、JPG 300 DPI、正反面编号、manifest 都走这里，避免各页面各写一套。
 */

import { canvasToJpegDataUrl, EXPORT_DPI } from './export-jpeg';
import { buildFrontBackZip, frontBackFolders, type FrontBackItem } from './export-pair';

export type CardJpgBatchMode = 'trim' | 'bleed';

export interface CardJpgBatchRecord {
  number: string;
  title: string;
  quantity?: number;
}

export interface CardJpgBatchManifest {
  version: 2;
  kind: string;
  mode: CardJpgBatchMode;
  size: number;
  format: 'jpg';
  dpi: number;
  folders: { front: string; back: string };
  records: { number: string; title: string; index: number; frontPath: string; backPath: string }[];
  skipped: { number: string; reason: string }[];
}

export interface CardJpgBatchCanvasPair {
  /** 正面 canvas；宽高决定成品/出血尺寸。 */
  front: any;
  /** 与正面同尺寸的背面 canvas。 */
  back: any;
}

const BATCH_ZIP_KIND: Record<string, string> = {
  action: 'actions',
  spell: 'spells',
  artifact: 'artifacts',
  unit: 'units',
  proliferation: 'proliferations',
};

/** 卡牌批量 ZIP 的统一文件名（行动卡保持原有 actions 命名）。 */
export function cardBatchZipFileName(kind: string, mode: CardJpgBatchMode, size: number): string {
  const key = BATCH_ZIP_KIND[kind] ?? `${kind}s`;
  return `odyssey-${key}_${mode}_${size}px.zip`;
}

/**
 * 批量渲染并打包正反面 JPG。
 * - `render` 抛错时该记录进 `skipped`，不影响其它卡；
 * - 份数用记录自己的 `quantity`，在 buildFrontBackZip 中展开并连续编号；
 * - 文件名统一为 `正面/001.jpg`、`背面/001.jpg`（由 buildFrontBackZip 负责）。
 */
export async function buildCardJpgBatch<T extends CardJpgBatchRecord>(
  kind: string,
  records: readonly T[],
  mode: CardJpgBatchMode,
  render: (record: T) => CardJpgBatchCanvasPair,
): Promise<{ data: Uint8Array; manifest: CardJpgBatchManifest }> {
  const manifest: CardJpgBatchManifest = {
    version: 2,
    kind,
    mode,
    size: mode === 'trim' ? 750 : 822,
    format: 'jpg',
    dpi: EXPORT_DPI,
    folders: frontBackFolders(),
    records: [],
    skipped: [],
  };
  const pairs: FrontBackItem[] = [];

  for (const record of records) {
    try {
      const rendered = render(record);
      const width = Number(rendered.front?.width);
      if (width > 0) manifest.size = width;
      pairs.push({
        number: record.number,
        title: record.title ?? '',
        frontDataUrl: canvasToJpegDataUrl(rendered.front),
        backDataUrl: canvasToJpegDataUrl(rendered.back),
        copies: record.quantity ?? 1,
      });
    } catch (error) {
      manifest.skipped.push({ number: record.number, reason: (error as Error).message });
    }
  }

  const zip = await buildFrontBackZip(pairs, {
    kind,
    mode,
    size: manifest.size,
    skipped: manifest.skipped,
  });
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
