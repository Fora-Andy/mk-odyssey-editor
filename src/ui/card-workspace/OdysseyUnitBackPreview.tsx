import { useEffect, useRef } from 'react';
import type { ImageAssetStore } from '../../core/assets';
import { renderOdysseyUnitBack } from '../../core/cards/renderer';
import type { UnitRecord } from '../../core/cards/types';
import type { Lang } from '../i18n';

interface Props {
  unit: UnitRecord;
  assetStore: ImageAssetStore;
  assetsReady: boolean;
  width: number;
  height: number;
  lang: Lang;
}

/** 奥德赛部队背面预览：当前显示通用部队卡背景占位，后续替换为专用背面与信息。 */
export default function OdysseyUnitBackPreview({ unit, assetStore, assetsReady, width, height, lang }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!assetsReady || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const { canvas } = renderOdysseyUnitBack(
      unit,
      (w, h) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
      },
      assetStore,
    );
    ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    ctx.drawImage(canvas, 0, 0);
  }, [unit, assetStore, assetsReady]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className="preview"
      aria-label={lang === 'en' ? 'Odyssey unit back preview' : '奥德赛部队背面预览'}
    />
  );
}
