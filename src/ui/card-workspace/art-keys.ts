import type { CardKind } from '../../core/cards/types';

/** 卡牌插画在 IndexedDB 里的键前缀。 */
export function cardArtPrefix(kind: CardKind): string | undefined {
  if (kind === 'unit') return 'unit-art:';
  if (kind === 'artifact') return 'artifact-art:';
  return undefined;
}
