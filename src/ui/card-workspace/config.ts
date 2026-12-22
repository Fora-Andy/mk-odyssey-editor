import type { ImageAssetStore } from '../../core/assets';
import { CARD_TEMPLATE_PAGE_ASSET } from '../../core/cards/export-psd';
import { INLINE_ICONS } from '../../core/cards/inline-icons';
import { renderArtifactCard, renderSpellCard, renderUnitCard } from '../../core/cards/renderer';
import type { CanvasFactory, CardRenderResult } from '../../core/cards/renderer';
import {
  LEVEL_BADGE_ASSET,
  ODYSSEY_UNIT_BACK_ASSETS,
  PORTRAIT_SIZE,
  PORTRAIT_TRIM,
  SPELL_BACKGROUND_ASSET,
  SPELL_SIZE,
  SPELL_TRIM,
  TIMING_ASSET,
  artifactPsdLayerAssets,
  spellBaseAssets,
  spellNightAssets,
  unitPsdLayerAssets,
} from '../../core/cards/template';
import type { ArtifactRecord, CardKind, SpellRecord, UnitRecord } from '../../core/cards/types';
import { CARD_BACK_ASSET, UNIT_BACK_ASSETS } from '../../core/export-pair';
import type { AnyCard } from './model';

const CARD_KIND_LABEL = {
  spell: { zh: '法术卡', en: 'Spell Cards' },
  artifact: { zh: '神器卡', en: 'Artifact Cards' },
  unit: { zh: '部队卡', en: 'Unit Cards' },
} as const;

export interface CardWorkspaceConfig {
  label: { readonly zh: string; readonly en: string };
  size: { width: number; height: number };
  trim: { x: number; y: number; width: number; height: number };
  render: (record: AnyCard, createCanvas: CanvasFactory) => CardRenderResult;
}

/** 预览需要的素材列表（与原组件按 kind 分支的顺序一致）。 */
export function previewAssetPaths(kind: CardKind): string[] {
  const timingAssets = Object.values(TIMING_ASSET);
  const assets = kind === 'unit'
    ? [
        ...Object.values(LEVEL_BADGE_ASSET),
        ...unitPsdLayerAssets(),
        ...Array.from({ length: 29 }, (_, index) => `enemy/baked/armour/${index + 1}.png`),
        ...INLINE_ICONS.map((icon) => icon.asset),
        CARD_BACK_ASSET,
        UNIT_BACK_ASSETS.basic,
        UNIT_BACK_ASSETS.advanced,
        ...Object.values(ODYSSEY_UNIT_BACK_ASSETS),
        CARD_TEMPLATE_PAGE_ASSET,
      ]
    : kind === 'spell'
      ? [...Object.values(SPELL_BACKGROUND_ASSET), ...spellBaseAssets(), ...spellNightAssets(), ...timingAssets, ...INLINE_ICONS.map((icon) => icon.asset), CARD_BACK_ASSET, CARD_TEMPLATE_PAGE_ASSET]
      : kind === 'artifact'
        ? [...artifactPsdLayerAssets(), ...timingAssets, ...INLINE_ICONS.map((icon) => icon.asset), CARD_BACK_ASSET, CARD_TEMPLATE_PAGE_ASSET]
        : [...timingAssets, ...INLINE_ICONS.map((icon) => icon.asset), CARD_BACK_ASSET, CARD_TEMPLATE_PAGE_ASSET];
  return assets;
}

export function buildCardConfig(kind: CardKind, assetStore: ImageAssetStore): CardWorkspaceConfig {
  if (kind === 'spell') {
    return {
      label: CARD_KIND_LABEL.spell,
      size: SPELL_SIZE,
      trim: SPELL_TRIM,
      render: (record: AnyCard, createCanvas: CanvasFactory) => renderSpellCard(record as SpellRecord, createCanvas, assetStore),
    };
  }
  if (kind === 'artifact') {
    return {
      label: CARD_KIND_LABEL.artifact,
      size: PORTRAIT_SIZE,
      trim: PORTRAIT_TRIM,
      render: (record: AnyCard, createCanvas: CanvasFactory) => renderArtifactCard(record as ArtifactRecord, createCanvas, assetStore),
    };
  }
  return {
    label: CARD_KIND_LABEL.unit,
    size: PORTRAIT_SIZE,
    trim: PORTRAIT_TRIM,
    render: (record: AnyCard, createCanvas: CanvasFactory) => renderUnitCard(record as UnitRecord, createCanvas, assetStore),
  };
}
