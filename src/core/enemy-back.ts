/**
 * 敌人背面：按颜色选背面图（绿/棕/红 勾了蜘蛛网时用蜘蛛专用背面），
 * 与正面同一套几何（设计方块 461 @ designOrigin，出血页 1791×1199，剪裁圆半径 186.5）。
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
 *  - bleed：1791×1199，填敌人底色 + 以设计原点画 461 方块 + 按剪裁圆裁切；
 *  - cut：378×378（按 DPI 缩放），与正面 drawPunch 同几何。
 */
export function drawEnemyBackCanvas(
  createCanvas: (w: number, h: number) => any,
  record: { color: string; rewards?: { spiderWebs?: number } },
  mode: PunchMode,
  dpi: number,
  back: CanvasImageSource & { width: number; height: number },
  size?: BackCanvasSize,
): any {
  if (mode === 'bleed') {
    const width = size?.width ?? CIRCLE_TEMPLATE.width;
    const height = size?.height ?? CIRCLE_TEMPLATE.height;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = COLOR_HEX[record.color as keyof typeof COLOR_HEX] ?? COLOR_HEX.green;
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
