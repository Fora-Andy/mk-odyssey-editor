/** 法术 / 神器 / 部队卡的批量 JPG 导出：只负责本卡种的正反面绘制，打包走 card-jpg-batch。 */

import { buildCardJpgBatch, type CardJpgBatchManifest, type CardJpgBatchMode } from '../card-jpg-batch';
import { CARD_BACK_ASSET, cardBackAssetFor, drawBackCanvas } from '../export-pair';
import type { ArtifactRecord, CardKind, SpellRecord, UnitRecord } from './types';
import type { CanvasFactory, CardAssetStore, CardRenderResult } from './render/shared';
import { renderArtifactCard } from './render/artifact';
import { renderSpellCard } from './render/spell';
import { renderUnitCard } from './render/unit';
import { renderCardTrim } from './render/trim';

type CardRecord = SpellRecord | ArtifactRecord | UnitRecord;

function renderCard(kind: CardKind, record: CardRecord, createCanvas: CanvasFactory, assets?: CardAssetStore): CardRenderResult {
  if (kind === 'spell') return renderSpellCard(record as SpellRecord, createCanvas, assets);
  if (kind === 'artifact') return renderArtifactCard(record as ArtifactRecord, createCanvas, assets);
  return renderUnitCard(record as UnitRecord, createCanvas, assets);
}

export async function buildCardBatch(
  kind: CardKind,
  records: readonly CardRecord[],
  assets: CardAssetStore,
  mode: CardJpgBatchMode,
  createCanvas: CanvasFactory,
): Promise<{ data: Uint8Array; manifest: CardJpgBatchManifest }> {
  return buildCardJpgBatch(kind, records, mode, (record) => {
    const front =
      mode === 'trim'
        ? renderCardTrim(kind, record, createCanvas, assets).canvas
        : renderCard(kind, record, createCanvas, assets).canvas;
    const unit = kind === 'unit' ? (record as UnitRecord) : undefined;
    const backPath = cardBackAssetFor(kind, unit?.tier, unit?.odysseyUnit === true);
    const back = (assets.get(backPath) ??
      (backPath !== CARD_BACK_ASSET ? assets.get(CARD_BACK_ASSET) : undefined)) as
      | { width: number; height: number }
      | undefined;
    const backCanvas = back
      ? drawBackCanvas(
          createCanvas,
          { width: front.width, height: front.height },
          back as never,
        )
      : front;
    return { front, back: backCanvas };
  });
}
