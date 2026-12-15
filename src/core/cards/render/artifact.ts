/** 神器卡 draw-ops 与渲染。 */

import { localizePlaceholder } from '../../psd/layer-labels';
import { bodyFont, bodyScale, getFontLang, titleFont, titleScale } from '../../fonts';
import type { DrawOp, PsdTextSpec } from '../../psd/layers';
import { psBodyFont, psCardNumberFont, psTitleFont } from '../../psd/text';
import {
  ARTIFACT_ART_FADE,
  ARTIFACT_LAYOUT,
  ARTIFACT_PSD_ASSET,
  ARTIFACT_PSD_LAYOUT,
  ARTIFACT_TITLE,
  PORTRAIT_SIZE,
  artifactPanelAsset,
  TIMING_ASSET,
} from '../template';
import { drawCenteredText, measureCenteredText } from '../draw';
import { drawTimingStack } from '../../timing';
import type { ArtifactRecord } from '../types';
import {
  drawFrame,
  fieldHighlights,
  paddedBox,
  PAGE_FULL_BOX,
  richInlineIcons,
} from './shared';
import type { CanvasFactory, CardAssetStore, CardRenderResult, CardTextBlock } from './shared';

/** 神器卡：单效果模板整段一块，双效果模板上下两块。 */
export function artifactTextBlock(
  field: 'basicText' | 'powerText',
  effectMode: 'dual' | 'single' = 'dual',
): CardTextBlock {
  const layout = ARTIFACT_PSD_LAYOUT;
  const box = field === 'basicText' || effectMode === 'single' ? (effectMode === 'single' ? layout.single : layout.text1) : layout.text2;
  return {
    cx: box.x + box.width / 2,
    top: box.y,
    maxWidth: box.width,
    maxHeight: box.height,
    fontFamily: bodyFont(),
    startSize: Math.round(26 * bodyScale()),
    minSize: 18,
    weight: '400',
    lineHeightFactor: 1.38,
  };
}

/**
 * 2026-12-15：神器插画。与行动卡同一套做法：铺满全卡、放在正文面板下面，
 * 围绕标题牌中心渐隐；之后由面板/标题/正文盖住。
 */
function drawFadedArtifactArt(
  ctx: CanvasRenderingContext2D,
  record: ArtifactRecord,
  assets: CardAssetStore | undefined,
  createCanvas: CanvasFactory,
  warnings: string[],
): boolean {
  const art = assets?.get(record.art?.assetId ?? '') as { width: number; height: number } | undefined;
  if (!art || !art.width || !art.height) {
    if (record.art?.assetId) warnings.push(`缺少插画资产：${record.art.assetId}`);
    return false;
  }

  const layer = createCanvas(PORTRAIT_SIZE.width, PORTRAIT_SIZE.height);
  const lctx = layer.getContext('2d') as CanvasRenderingContext2D;
  const scale = record.art?.scale ?? 1;
  const offsetX = record.art?.offsetX ?? 0;
  const offsetY = record.art?.offsetY ?? 0;
  if (
    typeof record.art?.x === 'number' &&
    typeof record.art?.y === 'number' &&
    typeof record.art?.width === 'number' &&
    typeof record.art?.height === 'number'
  ) {
    // 作者整幅 PSD 插画层：按图层边界 1:1 摆放（scale / offset 作为相对微调）。
    lctx.drawImage(
      art as never,
      record.art.x + offsetX,
      record.art.y + offsetY,
      record.art.width * scale,
      record.art.height * scale,
    );
  } else {
    const cover = Math.max(PORTRAIT_SIZE.width / art.width, PORTRAIT_SIZE.height / art.height) * scale;
    const width = art.width * cover;
    const height = art.height * cover;
    lctx.drawImage(
      art as never,
      (PORTRAIT_SIZE.width - width) / 2 + offsetX,
      (PORTRAIT_SIZE.height - height) / 2 + offsetY,
      width,
      height,
    );
  }

  const mask = createCanvas(PORTRAIT_SIZE.width, PORTRAIT_SIZE.height);
  const mctx = mask.getContext('2d') as CanvasRenderingContext2D;
  const { start, end } = ARTIFACT_ART_FADE;
  mctx.fillStyle = '#000';
  mctx.fillRect(0, 0, PORTRAIT_SIZE.width, start);
  const gradient = mctx.createLinearGradient(0, start, 0, end);
  gradient.addColorStop(0, 'rgba(0,0,0,1)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  mctx.fillStyle = gradient;
  mctx.fillRect(0, start, PORTRAIT_SIZE.width, end - start);
  lctx.globalCompositeOperation = 'destination-in';
  lctx.drawImage(mask as never, 0, 0);
  lctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(layer, 0, 0);
  return true;
}

function drawArtifactTimings(
  ctx: CanvasRenderingContext2D,
  record: ArtifactRecord,
  assets: CardAssetStore | undefined,
  warnings: string[],
): void {
  drawTimingStack(ctx, record.timings, ARTIFACT_LAYOUT.icons, assets ?? { get: () => undefined }, warnings);
}

/** 神器卡的共享 draw-ops：牌框 / 插画 / 时机 / 标题 / 正文 / 编号。 */
export function artifactCardOps(
  record: ArtifactRecord,
  createCanvas: CanvasFactory,
  assets?: CardAssetStore,
): { ops: DrawOp[]; warnings: string[] } {
  const warnings: string[] = [];
  const ops: DrawOp[] = [];
  const get = (path: string) => assets?.get(path) as { width: number; height: number } | undefined;
  // 2026-12-13：改用作者 `卡牌模板.psd`「神器」组导出的木纹底 + 两种文本框。
  const mode: 'dual' | 'single' = record.effectMode === 'single' ? 'single' : 'dual';
  const layout = ARTIFACT_PSD_LAYOUT;
  const artImage = record.art?.assetId ? get(record.art.assetId) : undefined;
  const hasArt = Boolean(record.art?.assetId && artImage);
  if (record.art?.assetId && !artImage) warnings.push(`缺少插画资产：${record.art.assetId}`);
  // 插画夹在木纹与正文面板之间；三者的 PSD 根组必须连续，沿用行动卡的「牌框与插画」。
  const frameGroup = hasArt ? '牌框与插画' : '牌框';

  const wood = get(ARTIFACT_PSD_ASSET.wood);
  if (wood) {
    ops.push({
      key: 'frame',
      name: '底纹（PSD）',
      group: frameGroup,
      required: true,
      box: PAGE_FULL_BOX,
      draw: (ctx) => {
        ctx.drawImage(wood as never, 0, 0);
      },
    });
  } else {
    warnings.push(`缺少神器底纹素材：${ARTIFACT_PSD_ASSET.wood}`);
    ops.push({
      key: 'frame',
      name: '牌框',
      group: frameGroup,
      required: true,
      box: PAGE_FULL_BOX,
      draw: (ctx) => drawFrame(ctx, 822, 1122, '#251f19', '#b08b4e', '#e2c983'),
    });
  }

  if (hasArt) {
    ops.push({
      key: 'art',
      name: '插画',
      group: frameGroup,
      box: PAGE_FULL_BOX,
      draw: (ctx) => {
        drawFadedArtifactArt(ctx, record, assets, createCanvas, warnings);
      },
    });
  }

  const panelPath = artifactPanelAsset(mode);
  const panelImage = get(panelPath);
  if (panelImage) {
    ops.push({
      key: 'panel',
      name: mode === 'single' ? '文本框（单效果）' : '文本框（双效果）',
      group: frameGroup,
      required: true,
      box: PAGE_FULL_BOX,
      draw: (ctx) => {
        ctx.drawImage(panelImage as never, 0, 0);
      },
    });
  } else {
    warnings.push(`缺少神器面板素材：${panelPath}`);
  }

  for (const timing of record.timings) {
    if (!assets?.get(TIMING_ASSET[timing])) warnings.push(`缺少时机素材：${TIMING_ASSET[timing]}`);
  }
  if (record.timings.length > 0) {
    ops.push({
      key: 'timings',
      name: '时机',
      group: '时机',
      box: { x: ARTIFACT_LAYOUT.icons.x - 12, y: ARTIFACT_LAYOUT.icons.y - 12, width: 130, height: 560 },
      draw: (ctx) => drawArtifactTimings(ctx, record, assets, []),
    });
  }

  const measureCtx = createCanvas(8, 8).getContext('2d') as CanvasRenderingContext2D;
  // 标题：字号与行动卡 / 法术卡统一（42），只按标题牌宽度缩字，不受高度挤压
  const titleFamily = titleFont();
  const titleWeight = getFontLang() === 'zh' ? '400' : '700';
  const titlePlateCenterX = layout.title.x + layout.title.width / 2;
  const titlePlateCenterY = layout.title.y + layout.title.height / 2;
  let titleSize = Math.round(ARTIFACT_TITLE.size * titleScale());
  for (; titleSize > ARTIFACT_TITLE.minSize; titleSize -= 1) {
    measureCtx.font = `${titleWeight} ${titleSize}px ${titleFamily}`;
    if (measureCtx.measureText(record.title).width <= ARTIFACT_TITLE.maxWidth) break;
  }
  const artifactTitleText: PsdTextSpec = {
    content: record.title,
    fontName: psTitleFont(),
    fontSize: titleSize,
    lineHeight: Math.round(titleSize * 1.2),
    color: '#2b2118',
    align: 'center',
    anchorX: titlePlateCenterX,
    anchorY: titlePlateCenterY + titleSize * 0.36,
    fauxBold: getFontLang() === 'zh',
  };
  const basicText = record.basicText.trim() || localizePlaceholder('基础效果（占位）');
  const powerText = record.powerText.trim() || localizePlaceholder('强化效果（占位）');
  // 单效果模板只有一整段正文，用 single 区；双效果用上/下两段
  const text1Box = mode === 'single' ? layout.single : layout.text1;
  const text2Box = layout.text2;
  const text1Layout = measureCenteredText(
    measureCtx,
    basicText,
    text1Box.width,
    text1Box.height,
    bodyFont(),
    Math.round(26 * bodyScale()),
    18,
    '400',
  );
  const text2Layout = measureCenteredText(
    measureCtx,
    powerText,
    text2Box.width,
    text2Box.height,
    bodyFont(),
    Math.round(26 * bodyScale()),
    18,
    '400',
  );
  const artifactText1: PsdTextSpec = {
    content: text1Layout.lines.join('\n'),
    fontName: psBodyFont(),
    fontSize: text1Layout.size,
    lineHeight: text1Layout.lineHeight,
    color: record.basicText.trim() ? '#2a2119' : 'rgba(70,52,30,0.45)',
    align: 'center',
    anchorX: text1Box.x + text1Box.width / 2,
    anchorY: text1Box.y + text1Layout.top + text1Layout.lineHeight / 2 + text1Layout.size * 0.36,
  };
  const artifactText2: PsdTextSpec = {
    content: text2Layout.lines.join('\n'),
    fontName: psBodyFont(),
    fontSize: text2Layout.size,
    lineHeight: text2Layout.lineHeight,
    color: record.powerText.trim() ? '#2a2119' : 'rgba(70,52,30,0.45)',
    align: 'center',
    anchorX: text2Box.x + text2Box.width / 2,
    anchorY: text2Box.y + text2Layout.top + text2Layout.lineHeight / 2 + text2Layout.size * 0.36,
  };

  // 标题牌已经烘焙在面板里，这里只画文字
  ops.push({
    key: 'title',
    name: '标题',
    group: '标题',
    box: paddedBox(layout.title, 30),
    text: artifactTitleText,
    draw: (ctx) => {
      drawCenteredText(
        ctx,
        record.title,
        titlePlateCenterX,
        titlePlateCenterY - ARTIFACT_TITLE.boxHalfHeight,
        ARTIFACT_TITLE.maxWidth,
        ARTIFACT_TITLE.boxHalfHeight * 2,
        titleFont(),
        '#2b2118',
        titleSize,
        titleSize, // 定死字号，不再自动缩
        titleWeight,
        { boldStrokeFactor: getFontLang() === 'zh' ? 0.05 : undefined },
      );
    },
  });

  // 单效果模板整段一块；双效果模板才画下半段（分隔线本身已烘焙在面板里）
  ops.push({
    key: 'text1',
    name: mode === 'single' ? '效果（单段）' : '基础效果',
    group: '正文',
    box: paddedBox(text1Box, 20),
    text: artifactText1,
    draw: (ctx) => {
      drawCenteredText(
        ctx,
        record.basicText.trim() || localizePlaceholder('基础效果（占位）'),
        text1Box.x + text1Box.width / 2,
        text1Box.y,
        text1Box.width,
        text1Box.height,
        bodyFont(),
        record.basicText.trim() ? '#2a2119' : 'rgba(70,52,30,0.45)',
        Math.round(26 * bodyScale()),
        18,
        '400',
        { highlights: fieldHighlights(record, 'basicText'), icon: richInlineIcons(assets) },
      );
    },
  });
  if (mode === 'dual') {
    ops.push({
      key: 'text2',
      name: '强化效果',
      group: '正文',
      box: paddedBox(text2Box, 20),
      text: artifactText2,
      draw: (ctx) => {
        drawCenteredText(
          ctx,
          record.powerText.trim() || localizePlaceholder('强化效果（占位）'),
          text2Box.x + text2Box.width / 2,
          text2Box.y,
          text2Box.width,
          text2Box.height,
          bodyFont(),
          record.powerText.trim() ? '#2a2119' : 'rgba(70,52,30,0.45)',
          Math.round(26 * bodyScale()),
          18,
          '400',
          { highlights: fieldHighlights(record, 'powerText'), icon: richInlineIcons(assets) },
        );
      },
    });
  }

  ops.push({
    key: 'number',
    name: '编号',
    group: '编号',
    box: { x: layout.number.x - 100, y: layout.number.y - 24, width: 110, height: 48 },
    text: {
      content: record.number,
      fontName: psCardNumberFont(),
      fontSize: 16,
      lineHeight: 21,
      color: 'rgba(240, 226, 190, 0.7)',
      align: 'right',
      anchorX: layout.number.x,
      anchorY: layout.number.y + 16 * 0.36,
    },
    draw: (ctx) => {
      ctx.save();
      ctx.fillStyle = 'rgba(240, 226, 190, 0.7)';
      ctx.font = '600 16px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(record.number, layout.number.x, layout.number.y);
      ctx.restore();
    },
  });

  return { ops, warnings };
}

/** 神器卡：竖版 822×1122，全幅插画 + 标题 + 两段效果。 */
export function renderArtifactCard(
  record: ArtifactRecord,
  createCanvas: CanvasFactory,
  assets?: CardAssetStore,
): CardRenderResult {
  const { ops, warnings } = artifactCardOps(record, createCanvas, assets);
  const canvas = createCanvas(822, 1122);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 822, 1122);
  for (const op of ops) op.draw(ctx);
  return { canvas, warnings };
}
