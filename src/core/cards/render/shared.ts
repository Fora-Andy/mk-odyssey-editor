/** 卡牌渲染的共享类型与绘制工具（法术 / 神器 / 部队共用）。 */

import { drawCornerFlourish, shade, strokeRoundRect } from '../draw';
import type { TextHighlight } from '../highlight';
import { INLINE_ICONS } from '../inline-icons';

/**
 * 卡面正文的排版参数（供界面上的「拖选命中测试」复用）。
 * 与渲染器里 `drawCenteredText` 的实参**必须是同一份**，否则选区会和文字错位。
 */
export interface CardTextBlock {
  cx: number;
  top: number;
  maxWidth: number;
  maxHeight: number;
  fontFamily: string;
  startSize: number;
  minSize: number;
  weight: string;
  lineHeightFactor: number;
}

export type CanvasFactory = (width: number, height: number) => any;

export interface CardAssetStore {
  get(path: string): unknown;
}

export interface CardRenderResult {
  canvas: any;
  warnings: string[];
}

const PAGE_FULL_BOX = { x: 0, y: 0, width: 822, height: 1122 };

function paddedBox(box: { x: number; y: number; width: number; height: number }, pad = 16) {
  return { x: box.x - pad, y: box.y - pad, width: box.width + pad * 2, height: box.height + pad * 2 };
}

/**
 * 取某文本字段的高亮区间（行动 / 法术 / 神器的正文都是单块，paragraph 只认 0）。
 * 部队卡的正文是 1–4 段，走 unit-effects 自己那套，不经过这里。
 */
/** 行内图标取图器（行动 / 法术 / 神器共用）；素材沿用敌人图标的现成渲染图。 */
const INLINE_ICON_ASSET = new Map(INLINE_ICONS.map((icon) => [icon.id, icon.asset]));
function richInlineIcons(assets?: CardAssetStore) {
  return (id: string) => {
    const asset = INLINE_ICON_ASSET.get(id);
    if (!asset) return undefined;
    return assets?.get(asset) as { width: number; height: number } | undefined;
  };
}

function fieldHighlights(
  record: { highlights?: TextHighlight[] },
  field: 'basicText' | 'powerText',
): Array<{ start: number; end: number }> {
  return (record.highlights ?? [])
    .filter((highlight) => highlight.field === field && highlight.paragraph === 0)
    .map((highlight) => ({ start: highlight.start, end: highlight.end }));
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  base: string,
): void {
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, shade(base, 0.1));
  gradient.addColorStop(0.55, base);
  gradient.addColorStop(1, shade(base, -0.18));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

function drawNoise(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let i = 0; i < 120; i += 1) {
    const x = (i * 97) % width;
    const y = (i * 53) % height;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.restore();
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  base: string,
  edge: string,
  accent: string,
  radius = 26,
): void {
  drawBackground(ctx, width, height, base);
  drawNoise(ctx, width, height);
  strokeRoundRect(ctx, 10, 10, width - 20, height - 20, radius, edge, 3);
  strokeRoundRect(ctx, 18, 18, width - 36, height - 36, radius - 6, 'rgba(255,255,255,0.18)', 1);
  // 四角装饰
  const corner = 62;
  drawCornerFlourish(ctx, 28, 28, corner, accent);
  drawCornerFlourish(ctx, width - 28, 28, corner, accent, true, false);
  drawCornerFlourish(ctx, 28, height - 28, corner, accent, false, true);
  drawCornerFlourish(ctx, width - 28, height - 28, corner, accent, true, true);
}

export { PAGE_FULL_BOX, drawFrame, fieldHighlights, paddedBox, richInlineIcons };
