import { useEffect, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { getAllArt } from '../../core/art-db';
import type { ImageAssetStore } from '../../core/assets';
import { loadWebFonts } from '../../core/fonts';
import type { CardKind } from '../../core/cards/types';
import { previewAssetPaths } from './config';

/** 进入某类卡牌页时预加载预览素材与网页字体。 */
export function usePreviewAssets(kind: CardKind, assetStore: ImageAssetStore): boolean {
  const [assetsReady, setAssetsReady] = useState(false);

  useEffect(() => {
    let alive = true;
    const assets = previewAssetPaths(kind);
    if (!assets.length) {
      void loadWebFonts().then(() => {
        if (alive) setAssetsReady(true);
      });
      return () => {
        alive = false;
      };
    }
    setAssetsReady(false);
    void Promise.all([assetStore.load(assets), loadWebFonts()]).then(() => {
      if (alive) setAssetsReady(true);
    });
    return () => {
      alive = false;
    };
  }, [kind, assetStore]);

  return assetsReady;
}

/** 部队插画存在 IndexedDB（unit-art:*），进部队页时载入到 assetStore。 */
export function useUnitArtAssets(
  kind: CardKind,
  assetStore: ImageAssetStore,
  setUnitArtNonce: Dispatch<SetStateAction<number>>,
): void {
  useEffect(() => {
    if (kind !== 'unit') return undefined;
    let alive = true;
    void getAllArt().then(async (entries) => {
      const loads: Promise<boolean>[] = [];
      for (const [id, dataUrl] of Object.entries(entries)) {
        if (id.startsWith('unit-art:')) loads.push(assetStore.loadDataUrl(id, dataUrl));
      }
      if (!alive || !loads.length) return;
      await Promise.all(loads);
      if (alive) setUnitArtNonce((n) => n + 1);
    });
    return () => {
      alive = false;
    };
  }, [kind, assetStore, setUnitArtNonce]);
}
