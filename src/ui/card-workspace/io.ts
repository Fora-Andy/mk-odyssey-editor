import type { ImageAssetStore } from '../../core/assets';
import { getAllArt } from '../../core/art-db';
import { buildCardBatch } from '../../core/cards/batch';
import { buildCardPsd, CARD_PSD_PAGE, cardPsdFileName, writeCardPsd } from '../../core/cards/export-psd';
import { renderCardTrim } from '../../core/cards/renderer';
import type { CardKind, UnitRecord } from '../../core/cards/types';
import { cardBatchZipFileName } from '../../core/card-jpg-batch';
import { downloadBlob, downloadText } from '../../core/download';
import { canvasToJpegDataUrl } from '../../core/export-jpeg';
import { CARD_BACK_ASSET, backDataUrl, buildFrontBackZip, cardBackAssetFor, drawBackCanvas } from '../../core/export-pair';
import { loadWebFonts } from '../../core/fonts';
import {
  applyCardTable,
  exportCardTableCsv,
  parseCardTableText,
  parseCardTableXlsx,
} from '../../core/import/card-table';
import type { CardTableIssue } from '../../core/import/card-table';
import { buildPsdZip } from '../../core/psd/batch';
import { PSD_MIME } from '../../core/psd/layers';
import type { Lang } from '../i18n';
import { cardArtPrefix } from './art-keys';
import { previewAssetPaths, type CardWorkspaceConfig } from './config';
import { createCanvas, normalizeRecord, type AnyCard } from './model';

export async function exportCardImage({
  kind,
  draft,
  mode,
  assetStore,
  lang,
  renderBleed,
}: {
  kind: CardKind;
  draft: AnyCard;
  mode: 'trim' | 'bleed';
  assetStore: ImageAssetStore;
  lang: Lang;
  renderBleed: CardWorkspaceConfig['render'];
}): Promise<string> {
  const face =
    mode === 'trim'
      ? renderCardTrim(kind, draft, createCanvas, assetStore)
      : renderBleed(draft, createCanvas);
  const canvas = (face as { canvas: any }).canvas;
  const size = { width: canvas.width, height: canvas.height };
  const frontData = canvasToJpegDataUrl(canvas);
  const unitDraft = kind === 'unit' ? (draft as UnitRecord) : undefined;
  const backPath = cardBackAssetFor(kind, unitDraft?.tier, unitDraft?.odysseyUnit === true);
  const back = (
    assetStore.get(backPath) ??
    (backPath !== CARD_BACK_ASSET ? assetStore.get(CARD_BACK_ASSET) : undefined)
  ) as unknown as { width: number; height: number } | undefined;
  const backData = back ? backDataUrl(drawBackCanvas(createCanvas, size, back as never)) : frontData;
  const zip = await buildFrontBackZip([
    {
      number: draft.number,
      title: draft.title,
      frontDataUrl: frontData,
      backDataUrl: backData,
      copies: (draft as { quantity?: number }).quantity ?? 1,
    },
  ]);
  downloadBlob(zip.data, `${draft.number}_${draft.title}_${mode}_jpg.zip`);
  return lang === 'en'
    ? `Exported ${mode} jpg (${size.width}px)`
    : `已导出${mode === 'trim' ? '成品' : '出血'}（${size.width}px，JPG 正反面）`;
}

/**
 * 批量前把该卡种的全部静态素材和 IndexedDB 插画读进 store。
 * 预览只保证当前那张的素材；批量可能跨插画/颜色，必须等全量就绪再渲染。
 */
async function ensureCardBatchAssets(kind: CardKind, assetStore: ImageAssetStore): Promise<void> {
  const prefix = cardArtPrefix(kind);
  await Promise.all([
    assetStore.load(previewAssetPaths(kind)),
    loadWebFonts(),
    prefix
      ? getAllArt().then(async (entries) => {
          await Promise.all(
            Object.entries(entries)
              .filter(([id]) => id.startsWith(prefix))
              .map(([id, dataUrl]) => assetStore.loadDataUrl(id, dataUrl)),
          );
        })
      : Promise.resolve(),
  ]);
}

export async function exportCardBatchFile({
  kind,
  records,
  mode,
  assetStore,
  lang,
}: {
  kind: CardKind;
  records: AnyCard[];
  mode: 'trim' | 'bleed';
  assetStore: ImageAssetStore;
  lang: Lang;
}): Promise<string> {
  await ensureCardBatchAssets(kind, assetStore);
  const result = await buildCardBatch(kind, records, assetStore, mode, createCanvas);
  downloadBlob(result.data, cardBatchZipFileName(kind, mode, result.manifest.size));
  return lang === 'en'
    ? `Exported ${result.manifest.records.length} cards`
    : `已导出 ${result.manifest.records.length} 张`;
}

export async function exportLayeredPsdFile({
  kind,
  draft,
  assetStore,
  lang,
}: {
  kind: CardKind;
  draft: AnyCard;
  assetStore: ImageAssetStore;
  lang: Lang;
}): Promise<string> {
  const agPsd = await import('ag-psd');
  const build = buildCardPsd(kind, draft, assetStore, createCanvas);
  downloadBlob(writeCardPsd(build, agPsd), cardPsdFileName(draft.number, draft.title), PSD_MIME);
  return lang === 'en'
    ? `Exported layered PSD (${build.entries.length} layers, ${build.entries.filter((entry) => entry.text).length} editable text layers, 822×1122, 300 DPI)`
    : `已导出分层 PSD（${build.entries.length} 个图层，其中 ${build.entries.filter((entry) => entry.text).length} 个可编辑文本层，822×1122，300 DPI）`;
}

export async function exportPsdBatchFile({
  kind,
  records,
  assetStore,
  lang,
  onProgress,
}: {
  kind: CardKind;
  records: AnyCard[];
  assetStore: ImageAssetStore;
  lang: Lang;
  onProgress: (message: string) => void;
}): Promise<string> {
  await ensureCardBatchAssets(kind, assetStore);
  const agPsd = await import('ag-psd');
  const result = await buildPsdZip({
    kind,
    page: CARD_PSD_PAGE,
    records,
    describe: (record) => ({ number: record.number, title: record.title }),
    build: (record) => ({
      fileName: cardPsdFileName(record.number, record.title),
      bytes: writeCardPsd(buildCardPsd(kind, record, assetStore, createCanvas), agPsd),
    }),
    onProgress: (done, total, label) =>
      onProgress(lang === 'en' ? `Layered PSD ${done}/${total} (${label})` : `分层 PSD ${done}/${total}（${label}）`),
    yieldToUi: () => new Promise((resolve) => setTimeout(resolve, 0)),
  });
  downloadBlob(result.data, `odyssey-${kind}_psd_${CARD_PSD_PAGE.width}x${CARD_PSD_PAGE.height}.zip`);
  return lang === 'en'
    ? `Exported ${result.files.length} layered PSDs (${result.skipped.length} skipped)${result.skipped[0] ? `; first reason: ${result.skipped[0].reason}` : ''}`
    : `已导出 ${result.files.length} 个分层 PSD（跳过 ${result.skipped.length} 个）${result.skipped[0] ? `；首个原因：${result.skipped[0].reason}` : ''}`;
}

export function exportProjectFile(kind: CardKind, records: AnyCard[]): void {
  downloadText(
    JSON.stringify(records, null, 2),
    `odyssey-${kind}-project.json`,
    'application/json',
  );
}

// 2026-12-14 表格导入 / 导出（双语表头；中英文取值都能识别）
export function exportTableFile(kind: CardKind, records: AnyCard[], lang: Lang): void {
  const csv = exportCardTableCsv(kind, records, lang);
  downloadText(csv, `odyssey-${kind}-table-${lang}.csv`, 'text/csv');
}

interface ImportTableResult {
  records: AnyCard[];
  firstTouched: AnyCard | undefined;
  message: string;
  issues: CardTableIssue[];
}

export async function importTableFile(
  kind: CardKind,
  file: File,
  records: AnyCard[],
  lang: Lang,
): Promise<ImportTableResult> {
  const parsed = /\.(xlsx|xls)$/i.test(file.name)
    ? await parseCardTableXlsx(kind, await file.arrayBuffer())
    : parseCardTableText(kind, await file.text());
  const applied = applyCardTable(kind, parsed.rows, records);
  const firstTouched = applied.records.find((record) =>
    parsed.rows.some((row) => row.number === String((record as { number: string }).number)),
  ) as AnyCard | undefined;
  const message =
    lang === 'en'
      ? `Table imported: ${applied.created} added, ${applied.updated} updated${applied.issues.length ? `, ${applied.issues.length} issue(s)` : ''}`
      : `表格导入完成：新增 ${applied.created}、更新 ${applied.updated}${applied.issues.length ? `，${applied.issues.length} 条问题` : ''}`;
  return {
    records: applied.records as AnyCard[],
    firstTouched,
    message,
    issues: applied.issues,
  };
}

export async function loadProjectFile(
  kind: CardKind,
  file: File,
  lang: Lang,
): Promise<{ records: AnyCard[]; message: string }> {
  const parsed = JSON.parse(await file.text()) as unknown;
  if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('empty');
  const normalized = (parsed as AnyCard[]).map((record) => normalizeRecord(kind, record));
  return {
    records: normalized,
    message: lang === 'en' ? 'Project loaded' : '项目已载入',
  };
}
