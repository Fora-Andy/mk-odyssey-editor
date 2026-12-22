import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { WheelEvent as ReactWheelEvent } from 'react';
import type { ImageAssetStore } from '../../core/assets';
import { computeCenteredLayout, computeRichCenteredLayout } from '../../core/cards/draw';
import {
  HIGHLIGHT_STYLE,
  highlightRectsCentered,
  hitTestCentered,
  selectionRange,
} from '../../core/cards/highlight';
import type { TextHighlight } from '../../core/cards/highlight';
import {
  hasInlineIconToken,
  hitTestRichTextCentered,
  richTextLineBoxes,
  richTextRects,
  richTextRectsCentered,
} from '../../core/cards/inline-icons';
import { drawPreviewGuides } from '../../core/preview-guides';
import { artifactTextBlock, spellTextBlock } from '../../core/cards/renderer';
import {
  ARTIFACT_ART_FADE,
  UNIT_ART_FADE,
  UNIT_EFFECT_DIVIDER,
  UNIT_PSD_ASSET,
  UNIT_PSD_LAYOUT,
  unitEffectTextColumn,
} from '../../core/cards/template';
import { layoutUnitEffects, unitEffectEntries } from '../../core/cards/unit-effects';
import type { ArtifactRecord, CardKind, UnitRecord } from '../../core/cards/types';
import { bodyFont, bodyScale } from '../../core/fonts';
import type { Lang } from '../i18n';
import type { CardWorkspaceConfig } from './config';
import { cardTextFieldValue, createCanvas, type AnyCard, type CardTextField } from './model';

interface UseCardPreviewArgs {
  kind: CardKind;
  lang: Lang;
  draft: AnyCard;
  config: CardWorkspaceConfig;
  assetStore: ImageAssetStore;
  assetsReady: boolean;
  cardArtNonce: number;
  showGuides: boolean;
  update: (mutate: (record: AnyCard) => void) => void;
  setWarnings: (warnings: string[]) => void;
}

/**
 * 预览画布渲染 + 拖选/高亮/插画拖动/滚轮缩放交互。
 * 拖选命中的排版参数与渲染器共用（cardTextBlock / unitBodyLayout）。
 */
export function useCardPreview({
  kind,
  lang,
  draft,
  config,
  assetStore,
  assetsReady,
  cardArtNonce,
  showGuides,
  update,
  setWarnings,
}: UseCardPreviewArgs) {
  // 2026-12-06 瘴气符文：预览图拖选文本 → 段内字符区间高亮（按段记录，换行自动拆框）
  const [selection, setSelection] = useState<{ paragraph: number; start: number; end: number } | null>(null);
  // 2026-12-13 法术/神器的卡面拖选（提交后变成瘴气符文框）
  const [cardSelection, setCardSelection] = useState<{ field: CardTextField; start: number; end: number } | null>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ paragraph: number; anchor: number; focus: number } | null>(null);
  const cardDragRef = useRef<{ field: CardTextField; anchor: number; focus: number } | null>(null);
  const cardArtDragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const measureCtx = useMemo(() => {
    if (typeof document === 'undefined') return null;
    return document.createElement('canvas').getContext('2d');
  }, []);

  const unitBodyEntries = () => unitEffectEntries(draft as UnitRecord);
  const measureBodyText = (value: string, fontSize: number) => {
    if (!measureCtx) return value.length * fontSize * 0.92;
    measureCtx.font = `400 ${fontSize}px ${bodyFont()}`;
    return measureCtx.measureText(value).width;
  };
  const unitBodyLayout = () => {
    const entries = unitBodyEntries();
    const columns = entries.map((entry) => unitEffectTextColumn(entry));
    return layoutUnitEffects(
      entries.map((entry) => entry.text),
      {
        width: (index) => columns[index]?.width ?? UNIT_PSD_LAYOUT.text.width,
        left: (index) => columns[index]?.left ?? UNIT_PSD_LAYOUT.text.x,
        top: UNIT_PSD_LAYOUT.text.y,
        maxHeight: UNIT_PSD_LAYOUT.text.height,
        startSize: Math.round(26 * bodyScale()),
        startLineHeight: Math.round(35 * bodyScale()),
        dividerHeight: UNIT_EFFECT_DIVIDER.height,
        measure: measureBodyText,
      },
    );
  };
  const unitSelectionRects = () => {
    if (!selection) return [];
    const layout = unitBodyLayout();
    const effect = layout.effects[selection.paragraph];
    if (!effect) return [];
    return richTextRects(effect.layout, selection.start, selection.end, {
      left: effect.left,
      top: effect.top,
      lineHeight: layout.lineHeight,
      lineBoxes: richTextLineBoxes(effect.layout, layout.lineHeight),
      fontSize: layout.fontSize,
      padX: HIGHLIGHT_STYLE.padX,
    });
  };
  const unitHitTest = (x: number, y: number) => {
    const layout = unitBodyLayout();
    for (let index = 0; index < layout.effects.length; index += 1) {
      const effect = layout.effects[index];
      if (y < effect.top - 4 || y > effect.top + effect.height + 4) continue;
      const lineBoxes = richTextLineBoxes(effect.layout, layout.lineHeight);
      const relY = y - effect.top;
      const found = lineBoxes.findIndex((box) => relY >= box.top && relY < box.top + box.height);
      const lineIndex = found >= 0
        ? found
        : Math.max(0, Math.min(effect.layout.lines.length - 1, relY < 0 ? 0 : effect.layout.lines.length - 1));
      const line = effect.layout.lines[lineIndex];
      let indexAt = line ? line.end : 0;
      if (line) {
        // 行内 item.x 是「行内坐标」，必须先减掉该段落的左边（由 unitEffectTextColumn 随图标动态计算），
        // 否则命中点会整体往右偏一截（2026-12-13 修复的「选区漂移」）。
        const localX = x - effect.left;
        for (const item of line.items) {
          if (localX < item.x + item.width / 2) {
            indexAt = item.start;
            break;
          }
        }
      }
      return { paragraph: index, index: indexAt };
    }
    return null;
  };
  const unitPsdReady =
    kind === 'unit' && Boolean(assetStore.get(UNIT_PSD_ASSET.background[(draft as UnitRecord).tier]));

  // 2026-12-13 卡面拖选生成瘴气框（法术 / 神器）——与渲染器共用同一份排版参数，避免错位
  const cardTextBlock = (field: CardTextField) => {
    if (kind === 'spell') return spellTextBlock(field);
    if (kind === 'artifact') return artifactTextBlock(field, (draft as ArtifactRecord).effectMode ?? 'dual');
    return null;
  };
  const cardTextLayout = (field: CardTextField) => {
    const block = cardTextBlock(field);
    if (!block || !measureCtx) return null;
    const text = cardTextFieldValue(draft, field).trim();
    if (!text) return null;
    if (hasInlineIconToken(text)) {
      const rich = computeRichCenteredLayout(
        measureCtx,
        text,
        block.top,
        block.maxWidth,
        block.maxHeight,
        block.fontFamily,
        block.startSize,
        block.minSize,
        block.weight,
        block.lineHeightFactor,
      );
      return { block, text, hasInlineIcons: true as const, rich };
    }
    const layout = computeCenteredLayout(
      measureCtx,
      text,
      block.top,
      block.maxWidth,
      block.maxHeight,
      block.fontFamily,
      block.startSize,
      block.minSize,
      block.weight,
      block.lineHeightFactor,
    );
    return { block, text, hasInlineIcons: false as const, layout };
  };
  const cardHitTest = (x: number, y: number) => {
    if (kind !== 'spell' && kind !== 'artifact') return null;
    if (!measureCtx) return null;
    const single = kind === 'artifact' && ((draft as ArtifactRecord).effectMode ?? 'dual') === 'single';
    const fields: CardTextField[] = single ? ['basicText'] : ['basicText', 'powerText'];
    for (const field of fields) {
      const info = cardTextLayout(field);
      if (!info) continue;
      const { block } = info;
      if (y < block.top || y > block.top + block.maxHeight) continue;
      if (x < block.cx - block.maxWidth / 2 || x > block.cx + block.maxWidth / 2) continue;
      if (info.hasInlineIcons) {
        const index = hitTestRichTextCentered(info.rich.layout, info.rich.lineBoxes, x, y, {
          centerX: block.cx,
          top: info.rich.blockTop,
        });
        if (index !== null) return { field, index };
        continue;
      }
      measureCtx.font = `${block.weight} ${info.layout.size}px ${block.fontFamily}`;
      const index = hitTestCentered(info.layout.lines, x, y, {
        centerX: block.cx,
        blockTop: info.layout.blockTop,
        lineHeight: info.layout.lineHeight,
        measure: (value) => measureCtx.measureText(value).width,
      });
      if (index !== null) return { field, index };
    }
    return null;
  };

  useEffect(() => {
    if (!previewRef.current) return;
    if (!assetsReady) return;
    const canvas = previewRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rendered = config.render(draft, createCanvas);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(rendered.canvas, 0, 0);
    // 拖选中的临时选区（提交后由渲染器画成瘴气符文框）
    if (kind === 'unit' && selection) {
      const rects = unitSelectionRects();
      ctx.save();
      ctx.fillStyle = 'rgba(72, 128, 216, 0.30)';
      for (const rect of rects) ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
      ctx.restore();
    }
    // 法术 / 神器：卡面拖选时的临时选区
    if ((kind === 'spell' || kind === 'artifact') && cardSelection) {
      const info = cardTextLayout(cardSelection.field);
      if (info && measureCtx) {
        const rects = info.hasInlineIcons
          ? richTextRectsCentered(info.rich.layout, cardSelection.start, cardSelection.end, {
              centerX: info.block.cx,
              top: info.rich.blockTop,
              lineHeight: info.rich.lineHeight,
              lineBoxes: info.rich.lineBoxes,
              fontSize: info.rich.size,
              padX: HIGHLIGHT_STYLE.padX,
            })
          : (() => {
              measureCtx.font = `${info.block.weight} ${info.layout.size}px ${info.block.fontFamily}`;
              return highlightRectsCentered(info.layout.lines, cardSelection.start, cardSelection.end, {
                centerX: info.block.cx,
                blockTop: info.layout.blockTop,
                lineHeight: info.layout.lineHeight,
                fontSize: info.layout.size,
                measure: (value) => measureCtx.measureText(value).width,
              });
            })();
        ctx.save();
        ctx.fillStyle = 'rgba(72, 128, 216, 0.30)';
        for (const rect of rects) ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
        ctx.restore();
      }
    }
    // 参考线：仅在预览显示，不进入任何导出。行动卡原有的参考线样式已抽出共用。
    if (showGuides && kind !== 'spell') {
      drawPreviewGuides(ctx, {
        size: config.size,
        trim: config.trim,
        fade: kind === 'unit' ? UNIT_ART_FADE : kind === 'artifact' ? ARTIFACT_ART_FADE : undefined,
      });
    }
    setWarnings(rendered.warnings);
  }, [config, draft, kind, assetsReady, lang, selection, cardSelection, cardArtNonce, showGuides]);

  const toPreviewDesignPoint = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };
  const onPreviewPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (kind === 'spell' || kind === 'artifact') {
      if (event.button !== 0) return;
      const { x, y } = toPreviewDesignPoint(event);
      const hit = cardHitTest(x, y);
      if (hit) {
        cardDragRef.current = { field: hit.field, anchor: hit.index, focus: hit.index };
        setCardSelection(null);
        event.currentTarget.setPointerCapture(event.pointerId);
        event.preventDefault();
        return;
      }
      // 神器：文字之外按下即拖动整幅插画（行动卡同样先看文字命中，再看插画）。
      if (kind === 'artifact') {
        const art = (draft as ArtifactRecord).art;
        if (art) {
          cardArtDragRef.current = { sx: x, sy: y, ox: art.offsetX ?? 0, oy: art.offsetY ?? 0 };
          event.currentTarget.setPointerCapture(event.pointerId);
        }
      }
      return;
    }
    if (kind !== 'unit' || event.button !== 0) return;
    const unit = draft as UnitRecord;
    if (unit.art && !event.shiftKey) {
      const { x, y } = toPreviewDesignPoint(event);
      cardArtDragRef.current = { sx: x, sy: y, ox: unit.art.offsetX ?? 0, oy: unit.art.offsetY ?? 0 };
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    if (!unitPsdReady || !event.shiftKey) return;
    const { x, y } = toPreviewDesignPoint(event);
    const hit = unitHitTest(x, y);
    if (!hit) return;
    dragRef.current = { paragraph: hit.paragraph, anchor: hit.index, focus: hit.index };
    setSelection(null);
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };
  const onPreviewPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const artDrag = cardArtDragRef.current;
    if (artDrag) {
      const { x, y } = toPreviewDesignPoint(event);
      update((record) => {
        const target = record as UnitRecord | ArtifactRecord;
        if (!target.art) return;
        target.art.offsetX = Math.round(artDrag.ox + x - artDrag.sx);
        target.art.offsetY = Math.round(artDrag.oy + y - artDrag.sy);
      });
      return;
    }
    const cardDrag = cardDragRef.current;
    if (cardDrag) {
      const { x, y } = toPreviewDesignPoint(event);
      const hit = cardHitTest(x, y);
      if (!hit || hit.field !== cardDrag.field) return;
      cardDrag.focus = hit.index;
      const range = selectionRange(cardDrag.anchor, hit.index);
      setCardSelection({ field: cardDrag.field, start: range.start, end: range.end });
      return;
    }
    const drag = dragRef.current;
    if (!drag) return;
    const { x, y } = toPreviewDesignPoint(event);
    const hit = unitHitTest(x, y);
    if (!hit || hit.paragraph !== drag.paragraph) return;
    drag.focus = hit.index;
    const range = selectionRange(drag.anchor, hit.index);
    setSelection({ paragraph: drag.paragraph, start: range.start, end: range.end });
  };
  const onPreviewPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const cardDrag = cardDragRef.current;
    if (cardDrag) {
      cardDragRef.current = null;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      const range = selectionRange(cardDrag.anchor, cardDrag.focus);
      setCardSelection(null);
      if (range.end > range.start) {
        update((record) => {
          const target = record as { highlights?: TextHighlight[] };
          target.highlights = [
            ...(target.highlights ?? []),
            { field: cardDrag.field, paragraph: 0, start: range.start, end: range.end },
          ];
        });
      }
      return;
    }
    if (cardArtDragRef.current) {
      cardArtDragRef.current = null;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      return;
    }
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const range = selectionRange(drag.anchor, drag.focus);
    setSelection(null);
    if (range.end > range.start) {
      update((record) => {
        const unit = record as UnitRecord;
        unit.highlights = [
          ...(unit.highlights ?? []),
          { field: 'bodyText', paragraph: drag.paragraph, start: range.start, end: range.end },
        ];
      });
    }
  };
  const onPreviewWheel = (event: ReactWheelEvent<HTMLCanvasElement>) => {
    if (kind !== 'unit' && kind !== 'artifact') return;
    const target = draft as UnitRecord | ArtifactRecord;
    if (!target.art) return;
    event.preventDefault();
    if (kind === 'artifact') {
      // 与行动卡一致：滚轮缩放的步进与范围保持一致。
      const factor = event.deltaY > 0 ? 0.94 : 1.06;
      update((record) => {
        const art = (record as ArtifactRecord).art;
        if (!art) return;
        art.scale = Math.min(4, Math.max(0.2, Math.round((art.scale ?? 1) * factor * 100) / 100));
      });
      return;
    }
    const factor = event.deltaY < 0 ? 1.05 : 1 / 1.05;
    update((record) => {
      const unit = record as UnitRecord;
      if (!unit.art) return;
      unit.art.scale = Math.min(5, Math.max(0.2, (unit.art.scale ?? 1) * factor));
    });
  };

  return {
    previewRef,
    onPreviewPointerDown,
    onPreviewPointerMove,
    onPreviewPointerUp,
    onPreviewWheel,
  };
}
