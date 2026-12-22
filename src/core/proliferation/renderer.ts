/** 增生卡渲染：背景 + 插画 + 牌框 + 怨霊纯红标题；正面奖励/背面惩罚在各自位置叠加。 */

import {
  proliferationTitleFallbackFont,
  proliferationTitleFont,
  titleBoldStroke,
} from '../fonts';
import type { DrawOp, PsdTextSpec } from '../psd/layers';
import type { ProliferationRecord } from './types';
import {
  PROLIFERATION_ART_FADE,
  PROLIFERATION_BACK_ASSET,
  PROLIFERATION_BACKGROUND_ASSET,
  PROLIFERATION_FRAME_ASSET,
  PROLIFERATION_PUNISHMENT_ASSET,
  PROLIFERATION_PUNISHMENT_BOX,
  PROLIFERATION_REWARD_ASSET,
  PROLIFERATION_REWARD_BOX,
  PROLIFERATION_SIZE,
  PROLIFERATION_TITLE,
  PROLIFERATION_TITLE_TEXT,
} from './template';

export interface ProliferationAssetStore {
  get(path: string): unknown;
}

const PAGE_FULL_BOX = { x: 0, y: 0, width: PROLIFERATION_SIZE.width, height: PROLIFERATION_SIZE.height };

/** 与行动卡相同：插画铺满整卡，到标题牌附近向下羽化；此时牌框压在大图上面。 */
function drawFadedArt(
  ctx: CanvasRenderingContext2D,
  record: ProliferationRecord,
  assets: ProliferationAssetStore,
  createCanvas: (w: number, h: number) => any,
  warnings: string[],
): boolean {
  const art = assets.get(record.art?.assetId ?? '') as { width: number; height: number } | undefined;
  if (!art || !art.width || !art.height) {
    if (record.art?.assetId) warnings.push(`缺少插画资产：${record.art.assetId}`);
    return false;
  }

  const layer = createCanvas(PROLIFERATION_SIZE.width, PROLIFERATION_SIZE.height);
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
    lctx.drawImage(
      art as never,
      record.art.x + offsetX,
      record.art.y + offsetY,
      record.art.width * scale,
      record.art.height * scale,
    );
  } else {
    const cover = Math.max(
      PROLIFERATION_SIZE.width / art.width,
      PROLIFERATION_SIZE.height / art.height,
    ) * scale;
    const width = art.width * cover;
    const height = art.height * cover;
    lctx.drawImage(
      art as never,
      (PROLIFERATION_SIZE.width - width) / 2 + offsetX,
      (PROLIFERATION_SIZE.height - height) / 2 + offsetY,
      width,
      height,
    );
  }

  const mask = createCanvas(PROLIFERATION_SIZE.width, PROLIFERATION_SIZE.height);
  const mctx = mask.getContext('2d') as CanvasRenderingContext2D;
  const { start, end } = PROLIFERATION_ART_FADE;
  mctx.fillStyle = '#000';
  mctx.fillRect(0, 0, PROLIFERATION_SIZE.width, start);
  const gradient = mctx.createLinearGradient(0, start, 0, end);
  gradient.addColorStop(0, 'rgba(0,0,0,1)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  mctx.fillStyle = gradient;
  mctx.fillRect(0, start, PROLIFERATION_SIZE.width, end - start);

  lctx.globalCompositeOperation = 'destination-in';
  lctx.drawImage(mask as never, 0, 0);
  lctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(layer, 0, 0);
  return true;
}

/**
 * 怨霊字体会把不少简体专用字形映射成空字形（如「增」「卡」），Canvas 不会自动回退。
 * 逐字检测是否真的画出墨迹；没有墨迹的字改用宋体，避免标题缺字。
 */
const onryouGlyphCache = new Map<string, boolean>();

function hasOnryouGlyph(createCanvas: (w: number, h: number) => any, char: string): boolean {
  if (char.trim() === '') return true;
  const cached = onryouGlyphCache.get(char);
  if (cached !== undefined) return cached;
  const probe = createCanvas(64, 64);
  const ctx = probe.getContext('2d') as CanvasRenderingContext2D;
  ctx.font = '48px "onryou"';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#fff';
  ctx.fillText(char, 4, 52);
  const data = ctx.getImageData(0, 0, 64, 64).data;
  let ink = false;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > 0) {
      ink = true;
      break;
    }
  }
  onryouGlyphCache.set(char, ink);
  return ink;
}

function titleRuns(createCanvas: (w: number, h: number) => any, title: string): Array<{ text: string; font: string }> {
  const mainFont = proliferationTitleFont();
  const fallbackFont = proliferationTitleFallbackFont();
  const runs: Array<{ text: string; font: string }> = [];
  for (const char of Array.from(title)) {
    const font = hasOnryouGlyph(createCanvas, char) ? mainFont : fallbackFont;
    const last = runs[runs.length - 1];
    if (last && last.font === font) last.text += char;
    else runs.push({ text: char, font });
  }
  return runs;
}

function titleWidth(
  measureCtx: CanvasRenderingContext2D,
  runs: Array<{ text: string; font: string }>,
  size: number,
): number {
  let width = 0;
  for (const run of runs) {
    measureCtx.font = `${size}px ${run.font}`;
    width += measureCtx.measureText(run.text).width;
  }
  return width;
}

/** 与行动卡的 draw-ops 同一套结构，后续可接 PSD / 批量导出。 */
export function proliferationCardOps(
  record: ProliferationRecord,
  assets: ProliferationAssetStore,
  createCanvas: (w: number, h: number) => any,
): { ops: DrawOp[]; warnings: string[] } {
  const warnings: string[] = [];
  const ops: DrawOp[] = [];

  // 作者提供的同色背景（822×1122，整张不透明），直接铺满牌面。
  const backgroundPath = PROLIFERATION_BACKGROUND_ASSET[record.colorSet];
  const background = assets.get(backgroundPath);
  if (background) {
    ops.push({
      key: 'background',
      name: '背景',
      group: '牌框与插画',
      required: true,
      box: PAGE_FULL_BOX,
      draw: (ctx) => {
        ctx.drawImage(background as never, 0, 0, PROLIFERATION_SIZE.width, PROLIFERATION_SIZE.height);
      },
    });
  } else {
    warnings.push(`缺少背景资产：${backgroundPath}`);
    ops.push({
      key: 'background',
      name: '背景',
      group: '牌框与插画',
      required: true,
      box: PAGE_FULL_BOX,
      draw: (ctx) => {
        ctx.fillStyle = '#2b2b2b';
        ctx.fillRect(0, 0, PROLIFERATION_SIZE.width, PROLIFERATION_SIZE.height);
      },
    });
  }

  if (record.art?.assetId && assets.get(record.art.assetId)) {
    ops.push({
      key: 'art',
      name: '插画',
      group: '牌框与插画',
      box: PAGE_FULL_BOX,
      draw: (ctx) => {
        const artWarnings: string[] = [];
        drawFadedArt(ctx, record, assets, createCanvas, artWarnings);
      },
    });
  } else if (record.art?.assetId) {
    warnings.push(`缺少插画资产：${record.art.assetId}`);
  }

  const framePath = PROLIFERATION_FRAME_ASSET[record.colorSet];
  const frame = assets.get(framePath);
  if (frame) {
    ops.push({
      key: 'frame',
      name: '牌框',
      group: '牌框与插画',
      required: true,
      box: PAGE_FULL_BOX,
      draw: (ctx) => {
        ctx.drawImage(frame as never, 0, 0, PROLIFERATION_SIZE.width, PROLIFERATION_SIZE.height);
      },
    });
  } else {
    warnings.push(`缺少增生牌框：${framePath}`);
  }

  const measureCtx = createCanvas(8, 8).getContext('2d') as CanvasRenderingContext2D;
  const runs = titleRuns(createCanvas, record.title);
  let titleSize = PROLIFERATION_TITLE_TEXT.size;
  for (; titleSize > PROLIFERATION_TITLE_TEXT.minSize; titleSize -= 1) {
    if (titleWidth(measureCtx, runs, titleSize) <= PROLIFERATION_TITLE_TEXT.maxWidth) break;
  }
  const titleText: PsdTextSpec = {
    content: record.title,
    fontName: 'onryou',
    fontSize: titleSize,
    lineHeight: Math.round(titleSize * 1.2),
    color: PROLIFERATION_TITLE_TEXT.color,
    align: 'center',
    anchorX: PROLIFERATION_TITLE.x,
    anchorY: PROLIFERATION_TITLE.y + titleSize * 0.36,
    fauxBold: true,
  };
  ops.push({
    key: 'title',
    name: '标题',
    group: '文字',
    box: {
      x: PROLIFERATION_TITLE.x - 300,
      y: PROLIFERATION_TITLE.y - 60,
      width: 600,
      height: 120,
    },
    text: titleText,
    draw: (ctx) => {
      ctx.save();
      ctx.fillStyle = PROLIFERATION_TITLE_TEXT.color;
      ctx.strokeStyle = PROLIFERATION_TITLE_TEXT.color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const total = titleWidth(ctx, runs, titleSize);
      let x = PROLIFERATION_TITLE.x - total / 2;
      const bold = titleBoldStroke(titleSize, 'zh');
      for (const run of runs) {
        ctx.font = `${titleSize}px ${run.font}`;
        ctx.fillText(run.text, x, PROLIFERATION_TITLE.y);
        if (bold > 0) {
          ctx.lineWidth = bold;
          ctx.lineJoin = 'round';
          ctx.strokeText(run.text, x, PROLIFERATION_TITLE.y);
        }
        x += ctx.measureText(run.text).width;
      }
      ctx.restore();
    },
  });

  // 正面左下宝箱上方的奖励标志（当前只有声誉+3）。
  if (record.reward) {
    const rewardPath = PROLIFERATION_REWARD_ASSET[record.reward];
    const reward = rewardPath ? assets.get(rewardPath) : undefined;
    if (reward) {
      const box = PROLIFERATION_REWARD_BOX;
      ops.push({
        key: 'reward',
        name: '奖励',
        group: '奖励与惩罚',
        box: { x: box.x - 6, y: box.y - 6, width: box.width + 12, height: box.height + 12 },
        draw: (ctx) => {
          ctx.drawImage(reward as never, box.x, box.y, box.width, box.height);
        },
      });
    } else {
      warnings.push(`缺少奖励图标：${rewardPath ?? record.reward}`);
    }
  }

  return { ops, warnings };
}

export function renderProliferationCard(
  record: ProliferationRecord,
  assets: ProliferationAssetStore,
  createCanvas: (w: number, h: number) => any,
): { canvas: any; warnings: string[] } {
  const warnings: string[] = [];
  const canvas = createCanvas(PROLIFERATION_SIZE.width, PROLIFERATION_SIZE.height);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, PROLIFERATION_SIZE.width, PROLIFERATION_SIZE.height);
  const { ops, warnings: opWarnings } = proliferationCardOps(record, assets, createCanvas);
  warnings.push(...opWarnings);
  for (const op of ops) op.draw(ctx);
  return { canvas, warnings };
}

/** 通用背面：所有增生卡共用；背面右下陷阱上方可叠加惩罚标志。 */
export function renderProliferationBack(
  record: ProliferationRecord,
  assets: ProliferationAssetStore,
  createCanvas: (w: number, h: number) => any,
): { canvas: any; warnings: string[] } {
  const warnings: string[] = [];
  const canvas = createCanvas(PROLIFERATION_SIZE.width, PROLIFERATION_SIZE.height);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, PROLIFERATION_SIZE.width, PROLIFERATION_SIZE.height);
  const back = assets.get(PROLIFERATION_BACK_ASSET);
  if (back) {
    ctx.drawImage(back as never, 0, 0, PROLIFERATION_SIZE.width, PROLIFERATION_SIZE.height);
  } else {
    warnings.push(`缺少增生通用背面：${PROLIFERATION_BACK_ASSET}`);
    ctx.fillStyle = '#1b1b1b';
    ctx.fillRect(0, 0, PROLIFERATION_SIZE.width, PROLIFERATION_SIZE.height);
  }

  if (record.punishment) {
    const punishmentPath = PROLIFERATION_PUNISHMENT_ASSET[record.punishment];
    const punishment = punishmentPath ? assets.get(punishmentPath) : undefined;
    if (punishment) {
      const box = PROLIFERATION_PUNISHMENT_BOX;
      ctx.drawImage(punishment as never, box.x, box.y, box.width, box.height);
    } else {
      warnings.push(`缺少惩罚图标：${punishmentPath ?? record.punishment}`);
    }
  }
  return { canvas, warnings };
}
