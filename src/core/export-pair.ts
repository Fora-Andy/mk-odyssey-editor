/**
 * 正反面导出：每张卡 / 每个 token 导出两张图（正面 + 背面），
 * 打包成 ZIP 时分成「正面 / 背面」两个文件夹，编号连续。
 *
 * 背面图来源：
 *  - 部队卡：2026-12-15 起按 tier 使用普通部队（Regular，银色）与精英部队（Elite，金色）专属卡背；
 *  - 奥德赛部队（odysseyUnit）：2026-12-16 起额外带背面，当前先用通用部队卡背景占位
 *    （`ODYSSEY_UNIT_BACK_ASSETS`，普通/精英分别对应），专用背面图后续替换；
 *  - 行动 / 法术 / 神器：作者固定的通用背面 `assets/back/card-back.png`；
 *  - 敌人 token：按颜色 / 蜘蛛网选择背面，见 `enemy-back.ts`。
 */

import JSZip from 'jszip';
import { getFontLang } from './fonts';
import { odysseyUnitBackAsset } from './cards/template';
import type { CardKind, CardTier } from './cards/types';
import { dataUrlBase64, EXPORT_DPI, withJpegDpiDataUrl } from './export-jpeg';

export const CARD_BACK_ASSET = 'back/card-back.png';
/** 部队两档专属卡背（内部 token 仍为 basic / advanced）。 */
export const UNIT_BACK_ASSETS: Record<CardTier, string> = {
  basic: 'back/unit-regular.png',
  advanced: 'back/unit-elite.png',
};

export function unitBackAsset(tier: CardTier): string {
  return UNIT_BACK_ASSETS[tier];
}

/** 卡牌工作室单张正反面导出用：部队按 tier 选专属卡背；奥德赛部队用独立背面子集；其余用通用卡背。 */
export function cardBackAssetFor(kind: CardKind, tier?: CardTier, odysseyUnit = false): string {
  if (kind !== 'unit' || !tier) return CARD_BACK_ASSET;
  return odysseyUnit ? odysseyUnitBackAsset(tier) : unitBackAsset(tier);
}

interface ExportCanvasSize {
  width: number;
  height: number;
}

export interface FrontBackItem {
  /** 可选稳定键（记录 id），用于回填 manifest 路径 */
  key?: string;
  number: string;
  title: string;
  /** 正面 JPEG dataUrl（300 DPI 已写入） */
  frontDataUrl: string;
  /** 背面 JPEG dataUrl（与正面同尺寸） */
  backDataUrl: string;
  /** 份数，默认 1；N 份就是连续导出 N 组正反面 */
  copies?: number;
}

interface FrontBackFile {
  index: number;
  key?: string;
  number: string;
  title: string;
  frontPath: string;
  backPath: string;
}

/** 把背面图按 cover 铺满目标尺寸，生成一张背面画布 */
export function drawBackCanvas(
  createCanvas: (w: number, h: number) => any,
  size: ExportCanvasSize,
  back: CanvasImageSource & { width: number; height: number },
  dpi: number = EXPORT_DPI,
): any {
  const canvas = createCanvas(size.width, size.height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size.width, size.height);
  const cover = Math.max(size.width / back.width, size.height / back.height);
  const width = back.width * cover;
  const height = back.height * cover;
  ctx.drawImage(back, (size.width - width) / 2, (size.height - height) / 2, width, height);
  void dpi;
  return canvas;
}

/** 背面 canvas → 带 300 DPI 的 JPEG dataUrl */
export function backDataUrl(
  canvas: { toDataURL: (type?: string, quality?: number) => string },
  dpi: number = EXPORT_DPI,
): string {
  return withJpegDpiDataUrl(canvas.toDataURL('image/jpeg', 0.95), dpi);
}

function sanitizeFileName(name: string): string {
  return name
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/[\u0000-\u001f]/g, '')
    .replace(/[. ]+$/g, '')
    .trim();
}

/** 正反面导出文件夹名（随界面语言） */
export function frontBackFolders(): { front: string; back: string } {
  return getFontLang() === 'en'
    ? { front: 'Front', back: 'Back' }
    : { front: '正面', back: '背面' };
}

/** 编号统一三位，连续无空缺；标题跟在后面方便肉眼对 */
export function pairFileNames(index: number, title: string): { front: string; back: string } {
  const prefix = String(index).padStart(3, '0');
  const safe = sanitizeFileName(title);
  const folders = frontBackFolders();
  return {
    front: `${folders.front}/${prefix}_${safe}.jpg`,
    back: `${folders.back}/${prefix}_${safe}.jpg`,
  };
}

/** 展开份数：每条记录按 copies 重复，编号连续 */
export function expandItems(items: FrontBackItem[]): { item: FrontBackItem; index: number }[] {
  const out: { item: FrontBackItem; index: number }[] = [];
  let index = 1;
  for (const item of items) {
    const copies = Math.max(1, Math.floor(item.copies ?? 1));
    for (let i = 0; i < copies; i += 1) {
      out.push({ item, index });
      index += 1;
    }
  }
  return out;
}

interface FrontBackZipResult {
  data: Uint8Array;
  files: FrontBackFile[];
  total: number;
}

/** 生成 ZIP：正面/001_xxx.jpg + 背面/001_xxx.jpg，份数展开后编号连续 */
export async function buildFrontBackZip(
  items: FrontBackItem[],
  extraManifest: Record<string, unknown> = {},
): Promise<FrontBackZipResult> {
  const zip = new JSZip();
  const files: FrontBackFile[] = [];
  for (const { item, index } of expandItems(items)) {
    const names = pairFileNames(index, item.title);
    zip.file(names.front, dataUrlBase64(item.frontDataUrl), { base64: true });
    zip.file(names.back, dataUrlBase64(item.backDataUrl), { base64: true });
    files.push({ index, key: item.key, number: item.number, title: item.title, frontPath: names.front, backPath: names.back });
  }
  const manifest = {
    version: 2,
    format: 'jpg',
    dpi: EXPORT_DPI,
    folders: frontBackFolders(),
    total: files.length,
    files,
    ...extraManifest,
  };
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  const data = await zip.generateAsync({ type: 'uint8array' });
  return { data, files, total: files.length };
}
