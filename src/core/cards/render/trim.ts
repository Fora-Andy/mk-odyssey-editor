/** 卡牌统一裁切导出（法术 / 神器 / 部队）。 */

import { canvasToJpegDataUrl } from '../../export-jpeg';
import { SPELL_TRIM } from '../template';
import type { ArtifactRecord, CardKind, SpellRecord, UnitRecord } from '../types';
import type { CanvasFactory, CardAssetStore, CardRenderResult } from './shared';
import { renderArtifactCard } from './artifact';
import { renderSpellCard } from './spell';
import { renderUnitCard } from './unit';

export function renderCardTrim(
  kind: CardKind,
  record: SpellRecord | ArtifactRecord | UnitRecord,
  createCanvas: CanvasFactory,
  assets?: CardAssetStore,
): { canvas: any; dataUrl: string; size: number; warnings: string[] } {
  let rendered: CardRenderResult;
  let trim: { x: number; y: number; width: number; height: number };
  if (kind === 'spell') {
    rendered = renderSpellCard(record as SpellRecord, createCanvas, assets);
    trim = SPELL_TRIM;
  } else if (kind === 'artifact') {
    rendered = renderArtifactCard(record as ArtifactRecord, createCanvas, assets);
    trim = { x: 36, y: 36, width: 750, height: 1050 };
  } else {
    rendered = renderUnitCard(record as UnitRecord, createCanvas, assets);
    trim = { x: 36, y: 36, width: 750, height: 1050 };
  }
  const canvas = createCanvas(trim.width, trim.height);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.drawImage(rendered.canvas, -trim.x, -trim.y);
  return {
    canvas,
    dataUrl: canvasToJpegDataUrl(canvas),
    size: trim.width,
    warnings: rendered.warnings,
  };
}
