import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from 'react';
import type { ImageAssetStore } from '../../core/assets';
import { bodyFont } from '../../core/fonts';
import { measureActionBodyText, renderActionCard } from '../../core/action/renderer';
import { HIGHLIGHT_STYLE, highlightRectsCentered, hitTestCentered } from '../../core/cards/highlight';
import { hitTestRichTextCentered, richTextRectsCentered } from '../../core/cards/inline-icons';
import { drawPreviewGuides } from '../../core/preview-guides';
import {
  ACTION_ART_FADE,
  ACTION_ART_FADE_CENTER,
  ACTION_SIZE,
  ACTION_TRIM,
} from '../../core/action/template';
import type { ActionRecord } from '../../core/action/types';
import type { Lang } from '../i18n';

interface Props {
  draft: ActionRecord;
  store: ImageAssetStore;
  ready: boolean;
  assetNonce: number;
  showGuides: boolean;
  lang: Lang;
  update: (mutate: (r: ActionRecord) => void) => void;
}

/** 行动卡预览画布：实时绘制、参考线、拖选瘴气框、拖拽/滚轮编辑插画。 */
export default function ActionPreviewCanvas({
  draft,
  store,
  ready,
  assetNonce,
  showGuides,
  lang,
  update,
}: Props) {
  const previewRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  // 2026-12-13 卡面拖选生成瘴气框（行动卡）：与渲染器共用 measureActionBodyText 的断行
  const [dragSel, setDragSel] = useState<{ field: 'basicText' | 'powerText'; start: number; end: number } | null>(null);
  const actionDragRef = useRef<{ field: 'basicText' | 'powerText'; anchor: number; focus: number } | null>(null);

  useEffect(() => {
    if (!ready || !previewRef.current) return;
    const canvas = previewRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { canvas: design } = renderActionCard(draft, store, (w, h) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    });
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(design, 0, 0);
    // 2026-12-13 卡面拖选时的临时选区（松开后写成瘴气符文框）
    if (dragSel) {
      const info = measureActionBodyText(
        dragSel.field,
        (dragSel.field === 'basicText' ? draft.basicText : draft.powerText) ?? '',
        ctx as unknown as CanvasRenderingContext2D,
      );
      if (info) {
        const rects = info.hasInlineIcons
          ? richTextRectsCentered(info.rich.layout, dragSel.start, dragSel.end, {
              centerX: info.cx,
              top: info.blockTop,
              lineHeight: info.lineHeight,
              lineBoxes: info.rich.lineBoxes,
              fontSize: info.size,
              padX: HIGHLIGHT_STYLE.padX,
            })
          : (() => {
              (ctx as unknown as CanvasRenderingContext2D).font = `${info.size}px ${bodyFont()}`;
              return highlightRectsCentered(info.lines, dragSel.start, dragSel.end, {
                centerX: info.cx,
                blockTop: info.blockTop,
                lineHeight: info.lineHeight,
                fontSize: info.size,
                measure: (value) => ctx.measureText(value).width,
              });
            })();
        ctx.save();
        ctx.fillStyle = 'rgba(72, 128, 216, 0.30)';
        for (const rect of rects) ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
        ctx.restore();
      }
    }
    if (showGuides) {
      drawPreviewGuides(ctx, {
        size: ACTION_SIZE,
        trim: ACTION_TRIM,
        fade: { ...ACTION_ART_FADE, center: ACTION_ART_FADE_CENTER },
      });
    }
  }, [dragSel, draft, ready, showGuides, store, assetNonce, lang]);

  const actionHitTest = (x: number, y: number) => {
    const ctx = previewRef.current?.getContext('2d');
    if (!ctx) return null;
    for (const field of ['basicText', 'powerText'] as const) {
      const text = (field === 'basicText' ? draft.basicText : draft.powerText) ?? '';
      const info = measureActionBodyText(field, text, ctx as unknown as CanvasRenderingContext2D);
      if (!info) continue;
      if (info.hasInlineIcons) {
        const index = hitTestRichTextCentered(info.rich.layout, info.rich.lineBoxes, x, y, {
          centerX: info.cx,
          top: info.blockTop,
        });
        if (index !== null) return { field, index };
        continue;
      }
      (ctx as unknown as CanvasRenderingContext2D).font = `${info.size}px ${bodyFont()}`;
      const index = hitTestCentered(info.lines, x, y, {
        centerX: info.cx,
        blockTop: info.blockTop,
        lineHeight: info.lineHeight,
        measure: (value) => ctx.measureText(value).width,
      });
      if (index !== null) return { field, index };
    }
    return null;
  };
  const actionPoint = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };
  const onActionPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return;
    const { x, y } = actionPoint(event);
    const hit = actionHitTest(x, y);
    if (!hit) return;
    actionDragRef.current = { field: hit.field, anchor: hit.index, focus: hit.index };
    setDragSel(null);
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };
  const onActionPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = actionDragRef.current;
    if (!drag) return;
    const { x, y } = actionPoint(event);
    const hit = actionHitTest(x, y);
    if (!hit || hit.field !== drag.field) return;
    drag.focus = hit.index;
    setDragSel({ field: drag.field, start: Math.min(drag.anchor, hit.index), end: Math.max(drag.anchor, hit.index) });
  };
  const onActionPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = actionDragRef.current;
    actionDragRef.current = null;
    if (!drag) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const start = Math.min(drag.anchor, drag.focus);
    const end = Math.max(drag.anchor, drag.focus);
    setDragSel(null);
    if (end > start) {
      update((r) => {
        r.highlights = [...(r.highlights ?? []), { field: drag.field, paragraph: 0, start, end }];
      });
    }
  };

  const toDesign = (clientX: number, clientY: number) => {
    const canvas = previewRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * ACTION_SIZE.width,
      y: ((clientY - rect.top) / rect.height) * ACTION_SIZE.height,
    };
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!draft.art) return;
    const p = toDesign(e.clientX, e.clientY);
    dragRef.current = { sx: p.x, sy: p.y, ox: draft.art.offsetX ?? 0, oy: draft.art.offsetY ?? 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const p = toDesign(e.clientX, e.clientY);
    update((r) => {
      if (!r.art) return;
      r.art.offsetX = Math.round(d.ox + p.x - d.sx);
      r.art.offsetY = Math.round(d.oy + p.y - d.sy);
    });
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const onWheel = (e: ReactWheelEvent<HTMLCanvasElement>) => {
    if (!draft.art) return;
    const factor = e.deltaY > 0 ? 0.94 : 1.06;
    update((r) => {
      if (!r.art) return;
      r.art.scale = Math.min(4, Math.max(0.2, Math.round((r.art.scale ?? 1) * factor * 100) / 100));
    });
  };

  return (
    <canvas
      ref={previewRef}
      width={ACTION_SIZE.width}
      height={ACTION_SIZE.height}
      className={`preview action-preview ${draft.art ? 'art-drag' : ''}`}
      onPointerDown={(event) => {
        onActionPointerDown(event);
        if (actionDragRef.current) return;
        onPointerDown(event);
      }}
      onPointerMove={(event) => {
        if (actionDragRef.current) {
          onActionPointerMove(event);
          return;
        }
        onPointerMove(event);
      }}
      onPointerUp={(event) => {
        if (actionDragRef.current) {
          onActionPointerUp(event);
          return;
        }
        onPointerUp(event);
      }}
      onPointerCancel={(event) => {
        if (actionDragRef.current) {
          onActionPointerUp(event);
          return;
        }
        onPointerUp(event);
      }}
      onWheel={onWheel}
    />
  );
}
