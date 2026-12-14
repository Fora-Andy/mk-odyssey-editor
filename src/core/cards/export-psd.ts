/**
 * 卡牌（行动 / 法术 / 神器 / 部队）分层 PSD（822×1122 出血页）。
 *
 * 作者 2026-12-06 要求：把召唤板块的分层 PSD 方案用到全部卡牌。
 *  - 文档 = 现有 JPG「出血」822×1122；
 *  - 牌框 / 插画 / 文本框 / 时机 / 角标 / 标题 / 两段效果 / 卡面图标等各为独立图层；
 *  - `00 模板原图`（作者 `卡牌模板.psd` 最上层 `Layer 1` 的裁切线/安全线）置顶、正片叠底。
 */

import type { BuiltPsd, PsdWriterModule } from '../psd/layers';
import { buildPsdFromOps, psdFileName, writePsdBytes } from '../psd/layers';
import { localizeLayerLabel } from '../psd/layer-labels';
import type { ActionRecord } from '../action/types';
import type { ArtifactRecord, CardKind, SpellRecord, UnitRecord } from './types';
import type { ActionAssetStore } from '../action/renderer';
import { actionCardOps, renderActionCard } from '../action/renderer';
import type { CardAssetStore } from './renderer';
import {
  artifactCardOps,
  renderArtifactCard,
  renderSpellCard,
  renderUnitCard,
  spellCardOps,
  unitCardOps,
} from './renderer';

export const CARD_PSD_PAGE = { width: 822, height: 1122 } as const;
export const CARD_TEMPLATE_PAGE_ASSET = 'cards/template-page.png';
export const CARD_TEMPLATE_LAYER_NAME = '00 模板原图';

type CreateCanvas = (w: number, h: number) => any;

export interface CardPsdBuild extends BuiltPsd {
  warnings: string[];
}

function templateLayer(assets: CardAssetStore | ActionAssetStore) {
  const template = assets.get(CARD_TEMPLATE_PAGE_ASSET) as { width: number; height: number } | undefined;
  if (!template) throw new Error(`PSD 导出中止：缺少模板原图素材（${CARD_TEMPLATE_PAGE_ASSET}）`);
  return { name: localizeLayerLabel(CARD_TEMPLATE_LAYER_NAME), image: template, blendMode: 'multiply' as const };
}

function assertNoWarnings(kind: string, warnings: string[]): void {
  if (warnings.length > 0) {
    throw new Error(`PSD 导出中止（${kind}）：${warnings.join('；')}`);
  }
}

export function buildActionPsd(record: ActionRecord, assets: ActionAssetStore, createCanvas: CreateCanvas): CardPsdBuild {
  const { ops, warnings } = actionCardOps(record, assets, createCanvas);
  assertNoWarnings('行动卡', warnings);
  const rendered = renderActionCard(record, assets, createCanvas);
  const built = buildPsdFromOps({
    width: CARD_PSD_PAGE.width,
    height: CARD_PSD_PAGE.height,
    ops,
    template: templateLayer(assets),
    composite: rendered.canvas,
    createCanvas,
  });
  return { ...built, warnings };
}

export function buildSpellPsd(record: SpellRecord, assets: CardAssetStore, createCanvas: CreateCanvas): CardPsdBuild {
  const { ops, warnings } = spellCardOps(record, createCanvas, assets);
  assertNoWarnings('法术卡', warnings);
  const rendered = renderSpellCard(record, createCanvas, assets);
  const built = buildPsdFromOps({
    width: CARD_PSD_PAGE.width,
    height: CARD_PSD_PAGE.height,
    ops,
    template: templateLayer(assets),
    composite: rendered.canvas,
    createCanvas,
  });
  return { ...built, warnings };
}

export function buildArtifactPsd(record: ArtifactRecord, assets: CardAssetStore, createCanvas: CreateCanvas): CardPsdBuild {
  const { ops, warnings } = artifactCardOps(record, createCanvas, assets);
  assertNoWarnings('神器卡', warnings);
  const rendered = renderArtifactCard(record, createCanvas, assets);
  const built = buildPsdFromOps({
    width: CARD_PSD_PAGE.width,
    height: CARD_PSD_PAGE.height,
    ops,
    template: templateLayer(assets),
    composite: rendered.canvas,
    createCanvas,
  });
  return { ...built, warnings };
}

export function buildUnitPsd(record: UnitRecord, assets: CardAssetStore, createCanvas: CreateCanvas): CardPsdBuild {
  const { ops, warnings } = unitCardOps(record, createCanvas, assets);
  assertNoWarnings('部队卡', warnings);
  const rendered = renderUnitCard(record, createCanvas, assets);
  const built = buildPsdFromOps({
    width: CARD_PSD_PAGE.width,
    height: CARD_PSD_PAGE.height,
    ops,
    template: templateLayer(assets),
    composite: rendered.canvas,
    createCanvas,
  });
  return { ...built, warnings };
}

export function buildCardPsd(
  kind: CardKind,
  record: SpellRecord | ArtifactRecord | UnitRecord,
  assets: CardAssetStore,
  createCanvas: CreateCanvas,
): CardPsdBuild {
  if (kind === 'spell') return buildSpellPsd(record as SpellRecord, assets, createCanvas);
  if (kind === 'artifact') return buildArtifactPsd(record as ArtifactRecord, assets, createCanvas);
  return buildUnitPsd(record as UnitRecord, assets, createCanvas);
}

export function writeCardPsd(build: CardPsdBuild, module: PsdWriterModule): Uint8Array {
  return writePsdBytes(build, module);
}

export function cardPsdFileName(number: string, title: string): string {
  return psdFileName(number, title, CARD_PSD_PAGE.width, CARD_PSD_PAGE.height);
}
