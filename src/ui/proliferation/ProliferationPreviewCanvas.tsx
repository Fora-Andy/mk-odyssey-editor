import { useEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from 'react';
import type { ImageAssetStore } from '../../core/assets';
import { renderProliferationBack, renderProliferationCard } from '../../core/proliferation/renderer';
import { PROLIFERATION_SIZE } from '../../core/proliferation/template';
import type { ProliferationRecord } from '../../core/proliferation/types';
import type { Lang } from '../i18n';

interface Props {
  draft: ProliferationRecord;
  store: ImageAssetStore;
  ready: boolean;
  assetNonce: number;
  lang: Lang;
  update: (mutate: (record: ProliferationRecord) => void) => void;
}

/** 增生卡预览：正面实时绘制，背面显示通用背面并叠加惩罚标志；正背面同时可见。 */
export default function ProliferationPreviewCanvas({ draft, store, ready, assetNonce, lang, update }: Props) {
  const previewRef = useRef<HTMLCanvasElement>(null);
  const backRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    if (!ready || !previewRef.current) return;
    const createDomCanvas = (w: number, h: number) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    };

    const canvas = previewRef.current;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const { canvas: design } = renderProliferationCard(draft, store, createDomCanvas);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(design, 0, 0);
    }

    const backCanvas = backRef.current;
    const backCtx = backCanvas?.getContext('2d');
    if (backCanvas && backCtx) {
      const { canvas: backDesign } = renderProliferationBack(draft, store, createDomCanvas);
      backCtx.clearRect(0, 0, backCanvas.width, backCanvas.height);
      backCtx.drawImage(backDesign, 0, 0);
    }
  }, [draft, ready, store, assetNonce]);

  const toDesign = (clientX: number, clientY: number) => {
    const canvas = previewRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * PROLIFERATION_SIZE.width,
      y: ((clientY - rect.top) / rect.height) * PROLIFERATION_SIZE.height,
    };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!draft.art) return;
    const p = toDesign(event.clientX, event.clientY);
    dragRef.current = {
      sx: p.x,
      sy: p.y,
      ox: draft.art.offsetX ?? 0,
      oy: draft.art.offsetY ?? 0,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const p = toDesign(event.clientX, event.clientY);
    update((record) => {
      if (!record.art) return;
      record.art.offsetX = Math.round(drag.ox + p.x - drag.sx);
      record.art.offsetY = Math.round(drag.oy + p.y - drag.sy);
    });
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const onWheel = (event: ReactWheelEvent<HTMLCanvasElement>) => {
    if (!draft.art) return;
    const factor = event.deltaY > 0 ? 0.94 : 1.06;
    update((record) => {
      if (!record.art) return;
      record.art.scale = Math.min(4, Math.max(0.2, Math.round((record.art.scale ?? 1) * factor * 100) / 100));
    });
  };

  return (
    <div className="card-pair">
      <div className="card-side">
        <span className="card-side-label">{lang === 'en' ? 'Front' : '正面'}</span>
        <canvas
          ref={previewRef}
          width={PROLIFERATION_SIZE.width}
          height={PROLIFERATION_SIZE.height}
          className={`preview action-preview ${draft.art ? 'art-drag' : ''}`}
          aria-label={lang === 'en' ? 'Proliferation front preview' : '增生正面预览'}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
        />
      </div>
      <div className="card-side">
        <span className="card-side-label">{lang === 'en' ? 'Back' : '背面'}</span>
        <canvas
          ref={backRef}
          width={PROLIFERATION_SIZE.width}
          height={PROLIFERATION_SIZE.height}
          className="preview action-preview"
          aria-label={lang === 'en' ? 'Proliferation back preview' : '增生背面预览'}
        />
      </div>
    </div>
  );
}
