/**
 * 批量分层 PSD → ZIP。
 *
 * 逐条构造 PSD（失败记录写入 skipped，不中断整批），每条之间让出事件循环，
 * 以便界面更新「正在导出 3/82」并保持可响应。ZIP 内附 manifest.json。
 */

import JSZip from 'jszip';
import { PSD_DPI } from './layers';

export interface PsdZipFile {
  fileName: string;
  bytes: Uint8Array;
}

export interface PsdZipOptions<T> {
  /** 'enemy' / 'action' / 'spell' / ...，写进 manifest */
  kind: string;
  page: { width: number; height: number };
  records: readonly T[];
  build: (record: T) => PsdZipFile;
  describe: (record: T) => { number: string; title: string };
  onProgress?: (done: number, total: number, label: string) => void;
  yieldToUi?: () => Promise<void>;
}

export interface PsdZipResult {
  data: Uint8Array;
  files: { fileName: string; bytes: number }[];
  skipped: { number: string; title: string; reason: string }[];
}

export async function buildPsdZip<T>(options: PsdZipOptions<T>): Promise<PsdZipResult> {
  const zip = new JSZip();
  const files: { fileName: string; bytes: number }[] = [];
  const skipped: { number: string; title: string; reason: string }[] = [];
  const used = new Set<string>();
  const total = options.records.length;

  for (let index = 0; index < total; index++) {
    const record = options.records[index];
    const info = options.describe(record);
    try {
      const built = options.build(record);
      let fileName = built.fileName;
      if (used.has(fileName)) {
        const dot = fileName.toLowerCase().endsWith('.psd') ? fileName.length - 4 : fileName.length;
        let copy = 2;
        while (used.has(`${fileName.slice(0, dot)} (${copy})${fileName.slice(dot)}`)) copy += 1;
        fileName = `${fileName.slice(0, dot)} (${copy})${fileName.slice(dot)}`;
      }
      used.add(fileName);
      zip.file(fileName, built.bytes);
      files.push({ fileName, bytes: built.bytes.length });
    } catch (error) {
      skipped.push({ ...info, reason: (error as Error).message });
    }
    options.onProgress?.(index + 1, total, info.number);
    if (options.yieldToUi) await options.yieldToUi();
  }

  zip.file(
    'manifest.json',
    JSON.stringify(
      {
        version: 1,
        format: 'psd',
        kind: options.kind,
        dpi: PSD_DPI,
        page: options.page,
        count: files.length,
        files: files.map((file) => file.fileName),
        skipped,
      },
      null,
      2,
    ),
  );

  const data = await zip.generateAsync({ type: 'uint8array' });
  return { data, files, skipped };
}
