/**
 * 敌人背面：按颜色选背面图（绿/棕/红 勾了蜘蛛网时用蜘蛛专用背面），
 * 与正面同一套几何（设计方块 461 @ designOrigin，出血页 1791×1199，剪裁圆半径 186.5）。
 *
 * 2026-12-07：作者新版背面是**整页 1791×1199**（按标准模板位置、不裁剪、不移动），
 * 直接铺到出血页 / 从整页裁内圈黑线圆；旧版蜘蛛背面（brown-spider / red-spider）
 * 仍是 461 设计方块，这里按素材宽度兼容两种尺寸。
 */

import { CIRCLE_CUT_CLIP_RADIUS, CIRCLE_TEMPLATE } from './template-bleed';
import { COLOR_HEX, DESIGN_SIZE } from './design';
import { designScaleFor, punchSizePx, type PunchMode } from './punch';

export type SpiderBackColor = 'red' | 'brown' | 'green';

/** 只有这三种颜色允许勾「蜘蛛网」 */
export const SPIDER_COLORS: SpiderBackColor[] = ['red', 'brown', 'green'];

export function isSpiderBackColor(color: string): color is SpiderBackColor {
  return (SPIDER_COLORS as string[]).includes(color);
}

/** 背面素材路径（public/assets 下） */
export function enemyBackAsset(color: string, spiderWeb: boolean): string {
  if (spiderWeb && isSpiderBackColor(color)) return `back/enemy/${color}-spider.png`;
  return `back/enemy/${color}.png`;
}

export interface BackCanvasSize {
  width: number;
  height: number;
}

/**
 * 把背面画到导出的画布上：
 *  - 新版整页背景（宽 > 2×设计方块）：出血页原样铺整页背景（底下垫敌人底色），
 *    裁切页从整页按内圈黑线（圆心 895,551，半径 186.5）裁圆；
 *  - 旧版 461 设计方块：沿用旧逻辑（出血页填色 + 在设计原点画方块；裁切页把方块缩到裁切圆）；
 *  - 两种素材宽度不同，自动识别。
 */
export function drawEnemyBackCanvas(
  createCanvas: (w: number, h: number) => any,
  record: { color: string; rewards?: { spiderWebs?: number } },
  mode: PunchMode,
  dpi: number,
  back: CanvasImageSource & { width: number; height: number },
  size?: BackCanvasSize,
): any {
  const fullPage = (back.width ?? 0) > DESIGN_SIZE * 2;
  const color = COLOR_HEX[record.color as keyof typeof COLOR_HEX] ?? COLOR_HEX.green;

  if (mode === 'bleed') {
    const width = size?.width ?? CIRCLE_TEMPLATE.width;
    const height = size?.height ?? CIRCLE_TEMPLATE.height;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    if (fullPage) {
      // 2026-12-07 新版：整页背景原样铺（不裁剪、不移动），底色兜住透明边
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(back as never, 0, 0, width, height);
      return canvas;
    }
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.beginPath();
    ctx.arc(CIRCLE_TEMPLATE.center.x, CIRCLE_TEMPLATE.center.y, CIRCLE_CUT_CLIP_RADIUS, 0, Math.PI * 2);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      back as never,
      CIRCLE_TEMPLATE.designOrigin.x,
      CIRCLE_TEMPLATE.designOrigin.y,
      DESIGN_SIZE,
      DESIGN_SIZE,
    );
    ctx.restore();
    return canvas;
  }

  const cutSize = size?.width ?? punchSizePx('cut', dpi);
  const canvas = createCanvas(cutSize, cutSize);
  const ctx = canvas.getContext('2d');
  if (fullPage) {
    // 2026-12-07 新版：从整页背景里裁内圈黑线圆（与正面 drawPunch 同圆心半径）
    const radius = CIRCLE_CUT_CLIP_RADIUS;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cutSize / 2, cutSize / 2, cutSize / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      back as never,
      CIRCLE_TEMPLATE.center.x - radius,
      CIRCLE_TEMPLATE.center.y - radius,
      radius * 2,
      radius * 2,
      0,
      0,
      cutSize,
      cutSize,
    );
    ctx.restore();
    return canvas;
  }

  const scale = designScaleFor(dpi);
  const drawSize = DESIGN_SIZE * scale;
  const offset = (cutSize - drawSize) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cutSize / 2, cutSize / 2, cutSize / 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(back as never, offset, offset, drawSize, drawSize);
  ctx.restore();
  return canvas;
}
