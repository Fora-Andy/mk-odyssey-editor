/** 导出命名、路径与 manifest（施工单 §7.4）。 */

import { getFontLang } from './fonts';
import { COLOR_LABEL, COLOR_LABEL_EN } from './design';
import { CUT_MM, BLEED_MM, punchSizePx, DEFAULT_DPI, type PunchMode } from './punch';
import { CIRCLE_TEMPLATE } from './template-bleed';
import type { EnemyRecord } from './types';

/** 清理 Windows 非法字符；不静默覆盖（调用方另行查重） */
export function sanitizeFileName(name: string): string {
  return name
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/[\u0000-\u001f]/g, '')
    .replace(/[. ]+$/g, '')
    .trim();
}

interface ExportNaming {
  mode: PunchMode;
  dpi: number;
}

/** 实际导出画布尺寸：裁切 378×378，出血使用 1791×1199 的 Circle Tiles 模板页。 */
function exportPixelSize(
  mode: PunchMode,
  dpi: number = DEFAULT_DPI,
): { width: number; height: number } {
  if (mode === 'bleed') return { width: CIRCLE_TEMPLATE.width, height: CIRCLE_TEMPLATE.height };
  const size = punchSizePx('cut', dpi);
  return { width: size, height: size };
}

/** ZIP 内相对路径：敌人/<颜色>/<编号>_<名称>_<mode>_<px>.png */
export function exportRelPath(record: EnemyRecord, naming: ExportNaming): string {
  const { width, height } = exportPixelSize(naming.mode, naming.dpi);
  const suffix = naming.mode === 'bleed' ? `${width}x${height}` : String(width);
  const file = sanitizeFileName(`${record.number}_${record.name}_${naming.mode}_${suffix}`);
  const english = getFontLang() === 'en';
  const folder = english ? 'Enemies' : '敌人';
  const color = english ? (COLOR_LABEL_EN[record.color] ?? record.color) : (COLOR_LABEL[record.color] ?? record.color);
  return `${folder}/${color}/${file}.png`;
}

export interface ExportItem {
  id: string;
  number: string;
  name: string;
  path: string;
  warnings: string[];
  layoutMode?: 'auto' | 'manual';
}

export interface ExportManifest {
  generator: string;
  manifestVersion: number;
  generatedAt: string;
  template: { id: string; version: number; width: number; height: number; dpi: number };
  punch: {
    mode: PunchMode;
    dpi: number;
    size: number;
    width: number;
    height: number;
    cutMm: number;
    bleedMm: number;
  };
  records: ExportItem[];
  skipped: { id: string; number: string; name: string; reason: string }[];
  total: number;
}

export function buildManifest(
  naming: ExportNaming,
  items: ExportItem[],
  skipped: ExportManifest['skipped'] = [],
  generatedAt: string = new Date().toISOString(),
): ExportManifest {
  const { width, height } = exportPixelSize(naming.mode, naming.dpi);
  return {
    generator: 'mk-odyssey-card-generator',
    manifestVersion: 1,
    generatedAt,
    template: {
      id: CIRCLE_TEMPLATE.id,
      version: CIRCLE_TEMPLATE.version,
      width: CIRCLE_TEMPLATE.width,
      height: CIRCLE_TEMPLATE.height,
      dpi: CIRCLE_TEMPLATE.dpi,
    },
    punch: {
      mode: naming.mode,
      dpi: naming.dpi,
      size: width,
      width,
      height,
      cutMm: CUT_MM,
      bleedMm: BLEED_MM,
    },
    records: items,
    skipped,
    total: items.length,
  };
}

/** 同一批导出内是否重名（用于阻止静默覆盖） */
export function findPathCollisions(items: { path: string }[]): string[] {
  const seen = new Map<string, number>();
  for (const item of items) seen.set(item.path, (seen.get(item.path) ?? 0) + 1);
  return [...seen.entries()].filter(([, n]) => n > 1).map(([p]) => p);
}

