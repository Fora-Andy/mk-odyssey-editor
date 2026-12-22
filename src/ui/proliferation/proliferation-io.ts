import { getAllArt } from '../../core/art-db';
import type { ImageAssetStore } from '../../core/assets';
import { cardBatchZipFileName } from '../../core/card-jpg-batch';
import { downloadBlob, downloadText } from '../../core/download';
import { loadProliferationFont } from '../../core/fonts';
import {
  applyCardTable,
  exportCardTableCsv,
  parseCardTableText,
  parseCardTableXlsx,
} from '../../core/import/card-table';
import type { CardTableIssue } from '../../core/import/card-table';
import { buildProliferationBatch } from '../../core/proliferation/batch';
import {
  PROLIFERATION_BACK_ASSET,
  PROLIFERATION_BACKGROUND_ASSET,
  PROLIFERATION_FRAME_ASSET,
  PROLIFERATION_PUNISHMENT_ASSET,
  PROLIFERATION_REWARD_ASSET,
} from '../../core/proliferation/template';
import { proliferationRecordSchema } from '../../core/proliferation/schema';
import type { ProliferationRecord } from '../../core/proliferation/types';
import type { Lang } from '../i18n';
import { ART_PREFIX } from './proliferation-records';

export function exportProliferationProject(records: ProliferationRecord[]): void {
  downloadText(JSON.stringify(records, null, 2), 'odyssey-proliferation-project.json', 'application/json');
}

/** 项目 JSON：允许空的数组文件会像其它卡页一样报错，但逐条校验字段，避免坏数据进预览。 */
export function parseProliferationProject(text: string): ProliferationRecord[] {
  const parsed = JSON.parse(text) as unknown;
  if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('empty');
  return parsed.map((value, index) => {
    const result = proliferationRecordSchema.safeParse(value);
    if (!result.success) {
      const issue = result.error.issues[0];
      throw new Error(`第 ${index + 1} 条 ${issue.path.join('.')}: ${issue.message}`);
    }
    return result.data as ProliferationRecord;
  });
}

export function exportProliferationTable(records: ProliferationRecord[], lang: Lang): void {
  const csv = exportCardTableCsv('proliferation', records, lang);
  downloadText(csv, `odyssey-proliferation-table-${lang}.csv`, 'text/csv');
}

export interface ProliferationTableImportResult {
  records: ProliferationRecord[];
  firstTouched?: ProliferationRecord;
  message: string;
  issues: CardTableIssue[];
}

export async function importProliferationTable(
  file: File,
  records: ProliferationRecord[],
  lang: Lang,
): Promise<ProliferationTableImportResult> {
  const parsed = /\.(xlsx|xls)$/i.test(file.name)
    ? await parseCardTableXlsx('proliferation', await file.arrayBuffer())
    : parseCardTableText('proliferation', await file.text());
  const applied = applyCardTable('proliferation', parsed.rows, records);
  const firstTouched = (applied.records as ProliferationRecord[]).find((record) =>
    parsed.rows.some((row) => row.number === String(record.number)),
  );
  return {
    records: applied.records as ProliferationRecord[],
    firstTouched,
    issues: applied.issues,
    message:
      lang === 'en'
        ? `Table imported: ${applied.created} added, ${applied.updated} updated${applied.issues.length ? `, ${applied.issues.length} issue(s)` : ''}`
        : `表格导入完成：新增 ${applied.created}、更新 ${applied.updated}${applied.issues.length ? `，${applied.issues.length} 条问题` : ''}`,
  };
}

/** 批量前把所有颜色、通用背面、奖励/惩罚素材、字体和个人插画读进 store。 */
async function ensureProliferationBatchAssets(
  records: readonly ProliferationRecord[],
  assetStore: ImageAssetStore,
): Promise<void> {
  await Promise.all([
    assetStore.load([
      ...Object.values(PROLIFERATION_BACKGROUND_ASSET),
      ...Object.values(PROLIFERATION_FRAME_ASSET),
      PROLIFERATION_BACK_ASSET,
      ...Object.values(PROLIFERATION_REWARD_ASSET),
      ...Object.values(PROLIFERATION_PUNISHMENT_ASSET),
    ]),
    loadProliferationFont(),
    getAllArt().then(async (entries) => {
      const loads: Promise<boolean>[] = [];
      for (const [id, dataUrl] of Object.entries(entries)) {
        if (id.startsWith(ART_PREFIX)) loads.push(assetStore.loadDataUrl(id, dataUrl));
      }
      for (const record of records) {
        if (record.art?.assetId && record.art.dataUrl) {
          loads.push(assetStore.loadDataUrl(record.art.assetId, record.art.dataUrl));
        }
      }
      await Promise.all(loads);
    }),
  ]);
}

export async function exportProliferationBatchFile({
  records,
  mode,
  assetStore,
  lang,
}: {
  records: ProliferationRecord[];
  mode: 'trim' | 'bleed';
  assetStore: ImageAssetStore;
  lang: Lang;
}): Promise<string> {
  await ensureProliferationBatchAssets(records, assetStore);
  const createCanvas = (w: number, h: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  };
  const result = await buildProliferationBatch(records, assetStore, mode, createCanvas);
  downloadBlob(result.data, cardBatchZipFileName('proliferation', mode, result.manifest.size));
  return lang === 'en'
    ? `Exported ${result.manifest.records.length} cards`
    : `已导出 ${result.manifest.records.length} 张`;
}
